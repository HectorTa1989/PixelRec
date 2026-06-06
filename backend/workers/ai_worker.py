# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

"""
AI Worker — processes recordings after upload.

Pipeline per recording:
  1. Download video from storage
  2. Generate thumbnail via FFmpeg
  3. Detect click moments (local FFmpeg pixel diff)
  4. Generate zoom suggestions
  5. Generate script via Groq (plan-gated)
  6. Apply watermark if brand kit set (enterprise)
  7. Upload processed video + thumbnail
  8. Update recording status → ready
  9. Notify via Redis pub/sub

Run: python -m workers.ai_worker
Uses Redis LIST as a simple queue (no external job framework needed).
"""

import asyncio
import json
import logging
import os
import tempfile
from datetime import datetime
from pathlib import Path

import redis.asyncio as aioredis
from sqlalchemy import select

from db.database import AsyncSessionLocal
from db.models import Recording, AIJob, BrandKit
from services.ai_service import AIService
from services.storage_service import StorageService
from services.watermark_service import WatermarkService

logger = logging.getLogger("pixelrec.worker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379")
QUEUE_KEY = "pixelrec:ai_jobs"
FFMPEG_PATH = os.environ.get("FFMPEG_PATH", "ffmpeg")

ai_service = AIService()
storage = StorageService()
watermark_service = WatermarkService()


async def enqueue_enhance_job(recording_id: str, plan: str) -> None:
    """Called by FastAPI to enqueue a job. Lightweight — just pushes to Redis."""
    try:
        r = aioredis.from_url(REDIS_URL, decode_responses=True)
        await r.rpush(QUEUE_KEY, json.dumps({"recording_id": recording_id, "plan": plan}))
        await r.aclose()
    except Exception as e:
        # If Redis is unavailable, process inline (slower but works without Redis)
        logger.warning(f"Redis unavailable ({e}), processing inline")
        asyncio.create_task(process_recording(recording_id, plan))


async def generate_thumbnail(video_path: str, output_path: str) -> bool:
    """Extracts a thumbnail at the 2-second mark using FFmpeg."""
    cmd = [
        FFMPEG_PATH, "-y",
        "-ss", "2",
        "-i", video_path,
        "-frames:v", "1",
        "-vf", "scale=640:-2",
        "-q:v", "3",
        output_path,
    ]
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.DEVNULL,
    )
    await proc.wait()
    return proc.returncode == 0 and Path(output_path).exists()


async def process_recording(recording_id: str, plan: str) -> None:
    """Full processing pipeline for a single recording."""
    logger.info(f"Processing recording {recording_id} (plan={plan})")

    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Recording).where(Recording.id == recording_id))
        recording = result.scalar_one_or_none()
        if not recording:
            logger.error(f"Recording {recording_id} not found")
            return

        # Mark job as processing
        job_result = await db.execute(
            select(AIJob).where(
                AIJob.recording_id == recording_id,
                AIJob.job_type == "enhance",
            )
        )
        job = job_result.scalar_one_or_none()
        if job:
            job.status = "processing"
            await db.commit()

        with tempfile.TemporaryDirectory() as tmpdir:
            try:
                # 1. Download raw video
                video_key = storage.url_to_key(recording.raw_url or "")
                video_bytes = await storage.get_object_bytes(video_key)
                if not video_bytes:
                    raise ValueError(f"Could not download video for {recording_id}")

                video_path = str(Path(tmpdir) / "input.mp4")
                Path(video_path).write_bytes(video_bytes)
                logger.info(f"Downloaded {len(video_bytes) // 1024}KB for {recording_id}")

                # 2. Generate thumbnail
                thumb_path = str(Path(tmpdir) / "thumbnail.jpg")
                thumb_ok = await generate_thumbnail(video_path, thumb_path)

                if thumb_ok:
                    thumb_bytes = Path(thumb_path).read_bytes()
                    thumb_url = await storage.upload_bytes(
                        f"thumbnails/{recording.user_id}/{recording_id}/thumb.jpg",
                        thumb_bytes,
                        "image/jpeg",
                    )
                    recording.thumbnail_url = thumb_url

                # 3. Run AI enhancement (click detection + script)
                captions = (recording.ai_metadata or {}).get("captions", [])
                ai_meta = await ai_service.enhance_recording(
                    recording_id=recording_id,
                    video_path=video_path,
                    captions=captions,
                    title=recording.title,
                    duration_ms=recording.duration_ms,
                    plan=plan,
                )

                # 4. Apply watermark for teams/enterprise
                output_path = video_path  # default: same file
                if plan in ("teams", "sales", "enterprise"):
                    bk_result = await db.execute(
                        select(BrandKit).where(BrandKit.user_id == recording.user_id)
                    )
                    brand_kit = bk_result.scalars().first()
                    if brand_kit:
                        wm_path = str(Path(tmpdir) / "watermarked.mp4")
                        try:
                            if brand_kit.logo_url:
                                logo_bytes = await storage.get_object_bytes(
                                    storage.url_to_key(brand_kit.logo_url)
                                )
                                if logo_bytes:
                                    logo_path = str(Path(tmpdir) / "logo.png")
                                    Path(logo_path).write_bytes(logo_bytes)
                                    output_path = await watermark_service.apply_watermark(
                                        video_path, logo_path, wm_path
                                    )
                            else:
                                output_path = await watermark_service.apply_text_watermark(
                                    video_path, wm_path, text=brand_kit.name or "PixelRec"
                                )
                        except Exception as wm_err:
                            logger.warning(f"Watermark failed, skipping: {wm_err}")

                # 5. Upload processed video
                processed_bytes = Path(output_path).read_bytes()
                processed_url = await storage.upload_bytes(
                    f"recordings/{recording.user_id}/{recording_id}/processed.mp4",
                    processed_bytes,
                    "video/mp4",
                )

                # 6. Update recording
                recording.processed_url = processed_url
                recording.ai_metadata = ai_meta
                recording.status = "ready"

                # Generate share token
                import secrets
                if not recording.share_token:
                    recording.share_token = secrets.token_urlsafe(32)

                if job:
                    job.status = "done"
                    job.result = {"click_moments": len(ai_meta.get("click_moments", []))}
                    job.completed_at = datetime.utcnow()

                await db.commit()
                logger.info(f"✓ Recording {recording_id} ready — "
                            f"{len(ai_meta.get('click_moments', []))} click moments detected")

            except Exception as e:
                logger.error(f"Processing failed for {recording_id}: {e}", exc_info=True)
                recording.status = "failed"
                if job:
                    job.status = "failed"
                    job.error = str(e)
                    job.completed_at = datetime.utcnow()
                await db.commit()


async def worker_loop() -> None:
    """Main worker loop — blocks on Redis BLPOP, processes jobs serially."""
    r = aioredis.from_url(REDIS_URL, decode_responses=True)
    logger.info(f"AI worker started — listening on queue '{QUEUE_KEY}'")

    while True:
        try:
            # BLPOP blocks up to 5s, returns (queue_name, value) or None
            item = await r.blpop(QUEUE_KEY, timeout=5)
            if item is None:
                continue

            _, raw = item
            payload = json.loads(raw)
            recording_id = payload["recording_id"]
            plan = payload.get("plan", "free")

            await process_recording(recording_id, plan)

        except aioredis.RedisError as e:
            logger.error(f"Redis error: {e}")
            await asyncio.sleep(5)
        except Exception as e:
            logger.error(f"Worker loop error: {e}", exc_info=True)
            await asyncio.sleep(1)


if __name__ == "__main__":
    asyncio.run(worker_loop())
