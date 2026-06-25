// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: AI enhancement IPC handlers

import { ipcMain } from "electron";

const API_URL = process.env.PIXELREC_API_URL ?? "http://localhost:8000";
const API_KEY = process.env.PIXELREC_API_KEY ?? "";

function authHeaders(userToken: string) {
  return {
    Authorization: `Bearer ${userToken}`,
    "X-Desktop-Key": API_KEY,
    "Content-Type": "application/json",
  };
}

export interface ClickMoment {
  timestamp_ms: number;
  x: number;
  y: number;
  confidence: number;
  label?: string;
}

export interface AIEnhancementResult {
  script: string;
  suggested_title: string;
  captions: Array<{ start_ms: number; end_ms: number; text: string }>;
  click_moments: ClickMoment[];
  zoom_suggestions: Array<{ start_ms: number; end_ms: number; region: { x: number; y: number; w: number; h: number } }>;
  voiceover_url?: string;
}

export function registerAIEnhanceHandlers() {
  /**
   * pixelrec:ai-get-results
   * Fetches completed AI enhancement results for a recording.
   */
  ipcMain.handle(
    "pixelrec:ai-get-results",
    async (_event, { recordingId, userToken }: { recordingId: string; userToken: string }) => {
      try {
        const res = await fetch(`${API_URL}/ai/results/${recordingId}`, {
          headers: authHeaders(userToken),
        });
        if (!res.ok) return { error: `API ${res.status}` };
        return (await res.json()) as AIEnhancementResult;
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:ai-generate-script
   * Requests AI script generation from the transcript.
   * Calls Groq llama-3.1-70b on the backend — free tier.
   */
  ipcMain.handle(
    "pixelrec:ai-generate-script",
    async (
      _event,
      {
        recordingId,
        userToken,
        context,
      }: { recordingId: string; userToken: string; context?: string },
    ) => {
      try {
        const res = await fetch(`${API_URL}/ai/script`, {
          method: "POST",
          headers: authHeaders(userToken),
          body: JSON.stringify({ recording_id: recordingId, context }),
        });
        if (!res.ok) return { error: `API ${res.status}` };
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:ai-generate-voiceover
   * Sends script text → ElevenLabs (free tier) or Coqui TTS.
   * Returns a local temp file path to the generated audio.
   */
  ipcMain.handle(
    "pixelrec:ai-generate-voiceover",
    async (
      _event,
      {
        recordingId,
        userToken,
        script,
        voiceId,
      }: { recordingId: string; userToken: string; script: string; voiceId?: string },
    ) => {
      try {
        const res = await fetch(`${API_URL}/ai/voiceover`, {
          method: "POST",
          headers: authHeaders(userToken),
          body: JSON.stringify({ recording_id: recordingId, script, voice_id: voiceId }),
        });
        if (!res.ok) return { error: `API ${res.status}` };
        return res.json(); // { voiceover_url, duration_ms }
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:ai-suggest-zoom
   * Returns AI-suggested zoom keyframes based on click telemetry.
   * Uses the cursor telemetry already tracked by Recordly's cursor/telemetry.ts.
   */
  ipcMain.handle(
    "pixelrec:ai-suggest-zoom",
    async (
      _event,
      {
        recordingId,
        userToken,
      }: { recordingId: string; userToken: string },
    ) => {
      try {
        const res = await fetch(`${API_URL}/ai/zoom-suggestions/${recordingId}`, {
          headers: authHeaders(userToken),
        });
        if (!res.ok) return { error: `API ${res.status}` };
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:ai-pii-scan
   * Scans a cloud recording for PII / sensitive content via Gemini Vision.
   * Returns per-frame blur regions with normalized coordinates.
   * Requires Teams or Enterprise plan.
   *
   * Args: { recordingId, userToken, sampleFps? }
   * Returns: { frames_with_pii, total_regions_detected, pii_frames } | { error }
   */
  ipcMain.handle(
    "pixelrec:ai-pii-scan",
    async (
      _event,
      {
        recordingId,
        userToken,
        sampleFps = 1.0,
      }: { recordingId: string; userToken: string; sampleFps?: number },
    ) => {
      try {
        const res = await fetch(`${API_URL}/ai/pii-scan`, {
          method: "POST",
          headers: authHeaders(userToken),
          body: JSON.stringify({ recording_id: recordingId, sample_fps: sampleFps }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          return { error: body.detail ?? `API ${res.status}` };
        }
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:ai-get-pii-results
   * Fetches existing cached PII scan results from ai_metadata.pii_regions.
   */
  ipcMain.handle(
    "pixelrec:ai-get-pii-results",
    async (
      _event,
      { recordingId, userToken }: { recordingId: string; userToken: string },
    ) => {
      try {
        const res = await fetch(`${API_URL}/ai/results/${recordingId}`, {
          headers: authHeaders(userToken),
        });
        if (!res.ok) return { error: `API ${res.status}` };
        const data = await res.json();
        return { pii_regions: data.pii_regions ?? [] };
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );
}

