# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

"""
AI Service — all AI processing for PixelRec.

Click Detection: pure FFmpeg frame extraction + pixel difference algorithm.
No external ML model required — runs locally for free.

Script Generation: Groq API (llama-3.1-70b-versatile) — free tier.
Fallback: Gemini 2.0 Flash — free tier.

Voiceover: ElevenLabs free tier (10k chars/mo) → fallback to Coqui TTS (local).
"""

import asyncio
import io
import json
import math
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Optional

import httpx
from PIL import Image

GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = "llama-3.1-70b-versatile"

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_URL = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={GEMINI_API_KEY}"

ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "")
ELEVENLABS_URL = "https://api.elevenlabs.io/v1/text-to-speech"

FFMPEG_PATH = os.environ.get("FFMPEG_PATH", "ffmpeg")

# Storage service import (circular import guard)
_storage = None
def get_storage():
    global _storage
    if _storage is None:
        from services.storage_service import StorageService
        _storage = StorageService()
    return _storage


class AIService:

    # ── Click Detection ───────────────────────────────────────────────────────

    async def detect_click_moments(
        self,
        video_path: str,
        sample_fps: int = 2,
    ) -> list[dict]:
        """
        Detects significant visual changes (click moments) using FFmpeg frame extraction
        + pixel difference algorithm. No ML model needed.

        Returns list of: {timestamp_ms, confidence, region: {x, y, w, h}}
        """
        with tempfile.TemporaryDirectory() as tmpdir:
            frames_dir = Path(tmpdir) / "frames"
            frames_dir.mkdir()

            # Extract frames at sample_fps using FFmpeg
            cmd = [
                FFMPEG_PATH, "-y",
                "-i", video_path,
                "-vf", f"fps={sample_fps},scale=320:180",
                "-q:v", "5",
                str(frames_dir / "frame_%05d.jpg"),
            ]
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
            )
            await proc.wait()

            frame_files = sorted(frames_dir.glob("frame_*.jpg"))
            if len(frame_files) < 2:
                return []

            click_moments = []
            ms_per_frame = 1000 / sample_fps

            prev_img = None
            for i, frame_path in enumerate(frame_files):
                try:
                    img = Image.open(frame_path).convert("L")  # grayscale
                except Exception:
                    continue

                if prev_img is not None:
                    # Pixel difference score
                    diff = self._pixel_diff(prev_img, img)
                    # Threshold: frames with >8% pixel change are "moments"
                    if diff > 0.08:
                        confidence = min(diff * 5, 1.0)  # scale to 0-1
                        click_moments.append({
                            "timestamp_ms": int(i * ms_per_frame),
                            "confidence": round(confidence, 3),
                            "x": 0.5,  # center estimate; real impl would use optical flow
                            "y": 0.5,
                        })

                prev_img = img

        # Merge moments that are within 500ms of each other
        return self._merge_nearby_moments(click_moments, gap_ms=500)

    def _pixel_diff(self, img1: Image.Image, img2: Image.Image) -> float:
        """Returns fraction of pixels that changed significantly (>20/255)."""
        import numpy as np
        a = np.array(img1, dtype=float)
        b = np.array(img2, dtype=float)
        diff = np.abs(a - b)
        changed = np.sum(diff > 20)
        return changed / diff.size

    def _merge_nearby_moments(self, moments: list[dict], gap_ms: int) -> list[dict]:
        if not moments:
            return []
        merged = [moments[0]]
        for m in moments[1:]:
            if m["timestamp_ms"] - merged[-1]["timestamp_ms"] < gap_ms:
                # Keep the one with higher confidence
                if m["confidence"] > merged[-1]["confidence"]:
                    merged[-1] = m
            else:
                merged.append(m)
        return merged

    # ── Zoom Suggestions ─────────────────────────────────────────────────────

    def generate_zoom_suggestions(
        self, click_moments: list[dict], duration_ms: int
    ) -> list[dict]:
        """
        Converts click moments into zoom keyframe suggestions.
        Each suggestion covers 1s before to 2s after the click moment.
        """
        suggestions = []
        for cm in click_moments:
            if cm["confidence"] > 0.4:
                suggestions.append({
                    "start_ms": max(0, cm["timestamp_ms"] - 500),
                    "end_ms": min(duration_ms, cm["timestamp_ms"] + 2000),
                    "region": {
                        "x": max(0, cm["x"] - 0.2),
                        "y": max(0, cm["y"] - 0.2),
                        "w": 0.4,
                        "h": 0.4,
                    },
                    "confidence": cm["confidence"],
                })
        return suggestions

    # ── Script Generation ────────────────────────────────────────────────────

    async def generate_script(
        self,
        transcript: str,
        title: str,
        duration_ms: int,
        context: Optional[str] = None,
    ) -> dict:
        """
        Generates a polished narration script from a Whisper transcript.
        Uses Groq llama-3.1-70b (free) → fallback to Gemini Flash (free).
        """
        duration_sec = duration_ms // 1000
        system_prompt = (
            "You are a professional product demo scriptwriter. "
            "Given a raw transcript from a screen recording, write a polished narration script. "
            "Also suggest a compelling title. "
            "Respond with JSON only: {\"script\": \"...\", \"suggested_title\": \"...\"}"
        )
        user_prompt = (
            f"Recording title: {title}\n"
            f"Duration: {duration_sec}s\n"
            + (f"Context: {context}\n" if context else "")
            + f"Raw transcript:\n{transcript or '(no transcript available)'}\n\n"
            "Write a polished 60-90 second narration script and suggest a better title."
        )

        # Try Groq first
        if GROQ_API_KEY:
            try:
                result = await self._groq_complete(system_prompt, user_prompt)
                return result
            except Exception as e:
                pass  # Fall through to Gemini

        # Fallback: Gemini
        if GEMINI_API_KEY:
            try:
                return await self._gemini_complete(system_prompt, user_prompt)
            except Exception:
                pass

        # Last resort: return transcript as script
        return {"script": transcript, "suggested_title": title}

    async def _groq_complete(self, system: str, user: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            res = await client.post(
                GROQ_API_URL,
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                json={
                    "model": GROQ_MODEL,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": user},
                    ],
                    "temperature": 0.7,
                    "max_tokens": 1024,
                    "response_format": {"type": "json_object"},
                },
            )
            res.raise_for_status()
            content = res.json()["choices"][0]["message"]["content"]
            return json.loads(content)

    async def _gemini_complete(self, system: str, user: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as client:
            res = await client.post(
                GEMINI_URL,
                json={
                    "contents": [{"parts": [{"text": f"{system}\n\n{user}"}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
            )
            res.raise_for_status()
            text = res.json()["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)

    # ── Voiceover ────────────────────────────────────────────────────────────

    async def generate_voiceover(
        self,
        script: str,
        voice_id: str,
        recording_id: str,
        user_id: str,
    ) -> dict:
        """
        Generates TTS audio from script text.
        Uses ElevenLabs free tier (10k chars/mo) → fallback to pyttsx3 (local).
        Returns { voiceover_url, duration_ms }.
        """
        audio_bytes: Optional[bytes] = None

        if ELEVENLABS_API_KEY and len(script) <= 5000:
            try:
                audio_bytes = await self._elevenlabs_tts(script, voice_id)
            except Exception:
                pass

        if audio_bytes is None:
            # Fallback: pyttsx3 (offline, no external API needed)
            audio_bytes = await asyncio.get_event_loop().run_in_executor(
                None, self._pyttsx3_tts, script
            )

        if not audio_bytes:
            raise ValueError("Voiceover generation failed")

        # Upload to storage
        storage = get_storage()
        key = f"voiceovers/{user_id}/{recording_id}/voiceover.mp3"
        url = await storage.upload_bytes(key, audio_bytes, "audio/mpeg")

        # Estimate duration (rough: ~150 words/minute)
        word_count = len(script.split())
        duration_ms = int((word_count / 150) * 60 * 1000)

        return {"voiceover_url": url, "duration_ms": duration_ms}

    async def _elevenlabs_tts(self, text: str, voice_id: str) -> bytes:
        async with httpx.AsyncClient(timeout=60) as client:
            res = await client.post(
                f"{ELEVENLABS_URL}/{voice_id}",
                headers={
                    "xi-api-key": ELEVENLABS_API_KEY,
                    "Content-Type": "application/json",
                },
                json={
                    "text": text,
                    "model_id": "eleven_monolingual_v1",
                    "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
                },
            )
            res.raise_for_status()
            return res.content

    def _pyttsx3_tts(self, text: str) -> Optional[bytes]:
        """Local TTS fallback using pyttsx3."""
        try:
            import pyttsx3
            engine = pyttsx3.init()
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as f:
                tmp_path = f.name
            engine.save_to_file(text, tmp_path)
            engine.runAndWait()
            with open(tmp_path, "rb") as f:
                return f.read()
        except ImportError:
            return None
        except Exception:
            return None

    # ── PII / Sensitive Content Detection ────────────────────────────────────

    async def scan_pii_regions(
        self,
        video_path: str,
        sample_fps: float = 1.0,
    ) -> list[dict]:
        """
        Scans video frames for sensitive/PII content using Gemini 2.0 Flash Vision.

        Extracts frames at sample_fps, sends each to Gemini with a privacy-detection
        prompt, and returns a deduplicated list of blur regions with timestamps.

        Returns list of:
          {
            timestamp_ms: int,
            frame_index: int,
            regions: [{x, y, width, height, label, confidence}],
          }
        """
        import base64

        if not GEMINI_API_KEY:
            raise ValueError("GEMINI_API_KEY not configured — PII scan requires Gemini Vision.")

        pii_prompt = (
            "You are a privacy-protection system analyzing a screenshot for sensitive content. "
            "Identify all regions containing: passwords, API keys, secret tokens, credit card numbers, "
            "social security numbers, email addresses, phone numbers, home addresses, bank account numbers, "
            "private keys, or any other personally identifiable or confidential information. "
            "For each region found, return a JSON array of objects with these exact fields: "
            '{"x": 0.0-1.0, "y": 0.0-1.0, "width": 0.0-1.0, "height": 0.0-1.0, "label": "type_of_pii", "confidence": 0.0-1.0}. '
            "x,y are the top-left corner as fractions of image width/height. "
            "If no sensitive content is found, return an empty array []. "
            "Return ONLY the JSON array, no other text."
        )

        with tempfile.TemporaryDirectory() as tmpdir:
            frames_dir = Path(tmpdir) / "pii_frames"
            frames_dir.mkdir()

            # Extract frames
            cmd = [
                FFMPEG_PATH, "-y",
                "-i", video_path,
                "-vf", f"fps={sample_fps},scale=1280:-1",
                "-q:v", "3",
                str(frames_dir / "frame_%05d.jpg"),
            ]
            proc = await asyncio.create_subprocess_exec(
                *cmd,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=asyncio.subprocess.DEVNULL,
            )
            await proc.wait()

            frame_files = sorted(frames_dir.glob("frame_*.jpg"))
            if not frame_files:
                return []

            ms_per_frame = int(1000 / sample_fps)
            scan_results: list[dict] = []

            async with httpx.AsyncClient(timeout=30) as client:
                for i, frame_path in enumerate(frame_files):
                    try:
                        with open(frame_path, "rb") as f:
                            img_b64 = base64.b64encode(f.read()).decode()

                        res = await client.post(
                            GEMINI_URL,
                            json={
                                "contents": [{
                                    "parts": [
                                        {
                                            "inline_data": {
                                                "mime_type": "image/jpeg",
                                                "data": img_b64,
                                            }
                                        },
                                        {"text": pii_prompt},
                                    ]
                                }],
                                "generationConfig": {
                                    "responseMimeType": "application/json",
                                    "temperature": 0.1,
                                },
                            },
                        )
                        if not res.is_success:
                            continue

                        raw = res.json()["candidates"][0]["content"]["parts"][0]["text"]
                        regions = json.loads(raw)
                        if isinstance(regions, list) and regions:
                            scan_results.append({
                                "timestamp_ms": i * ms_per_frame,
                                "frame_index": i,
                                "regions": regions,
                            })
                    except Exception:
                        continue  # Skip frames that fail silently

        return scan_results

    # ── Full Enhancement Pipeline ─────────────────────────────────────────────

    async def enhance_recording(
        self,
        recording_id: str,
        video_path: str,
        captions: list[dict],
        title: str,
        duration_ms: int,
        plan: str,
    ) -> dict:
        """
        Full AI enhancement pipeline called by the background worker.
        Returns ai_metadata dict to be stored on the Recording.
        """
        result: dict = {}

        # 1. Click detection (free, local FFmpeg)
        click_moments = await self.detect_click_moments(video_path)
        result["click_moments"] = click_moments

        # 2. Zoom suggestions from click moments
        result["zoom_suggestions"] = self.generate_zoom_suggestions(click_moments, duration_ms)

        # 3. Script generation (requires Creator+ plan)
        if plan in ("creator", "teams", "sales", "enterprise"):
            transcript = " ".join(c.get("text", "") for c in captions)
            try:
                script_result = await self.generate_script(
                    transcript=transcript,
                    title=title,
                    duration_ms=duration_ms,
                )
                result.update(script_result)
            except Exception as e:
                result["script_error"] = str(e)

        result["captions"] = captions
        return result
