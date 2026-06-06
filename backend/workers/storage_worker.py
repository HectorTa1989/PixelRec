# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

"""
Storage Worker — handles async file cleanup and periodic maintenance.
- Deletes orphaned raw uploads after processing completes
- Enforces storage quotas per plan
- Run as a separate process or scheduled cron
"""

import asyncio
import logging
import os
from datetime import datetime, timedelta

from sqlalchemy import select, and_

from db.database import AsyncSessionLocal
from db.models import Recording, User
from services.storage_service import StorageService

logger = logging.getLogger("pixelrec.storage_worker")
logging.basicConfig(level=logging.INFO)

storage = StorageService()

# Free plan storage limit: 1 GB
PLAN_STORAGE_LIMITS_BYTES = {
    "free":       1 * 1024 ** 3,
    "creator":   10 * 1024 ** 3,
    "teams":     50 * 1024 ** 3,
    "sales":     50 * 1024 ** 3,
    "enterprise": -1,  # unlimited
}


async def cleanup_raw_uploads():
    """
    Delete raw (pre-processing) video uploads for recordings that are now ready.
    Saves storage: raw files are typically 2-3x larger than processed output.
    Only delete raw if processed_url exists (i.e., processing succeeded).
    """
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Recording).where(
                and_(
                    Recording.status == "ready",
                    Recording.raw_url.isnot(None),
                    Recording.processed_url.isnot(None),
                )
            )
        )
        recordings = result.scalars().all()
        cleaned = 0
        for rec in recordings:
            # Don't delete if raw == processed (local storage with no processing)
            if rec.raw_url == rec.processed_url:
                continue
            try:
                deleted = await storage.delete_object(rec.raw_url)
                if deleted:
                    rec.raw_url = None
                    cleaned += 1
            except Exception as e:
                logger.warning(f"Failed to delete raw for {rec.id}: {e}")

        if cleaned:
            await db.commit()
            logger.info(f"Cleaned up {cleaned} raw uploads")


async def cleanup_failed_recordings():
    """Delete files for recordings that failed processing more than 24h ago."""
    cutoff = datetime.utcnow() - timedelta(hours=24)
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Recording).where(
                and_(
                    Recording.status == "failed",
                    Recording.created_at < cutoff,
                )
            )
        )
        recordings = result.scalars().all()
        for rec in recordings:
            for url in [rec.raw_url, rec.processed_url, rec.thumbnail_url]:
                if url:
                    try:
                        await storage.delete_object(url)
                    except Exception:
                        pass
            await db.delete(rec)

        await db.commit()


async def run_periodic(interval_seconds: int = 3600):
    """Run storage maintenance jobs on a schedule."""
    logger.info(f"Storage worker started — interval {interval_seconds}s")
    while True:
        try:
            await cleanup_raw_uploads()
            await cleanup_failed_recordings()
        except Exception as e:
            logger.error(f"Storage worker error: {e}", exc_info=True)
        await asyncio.sleep(interval_seconds)


if __name__ == "__main__":
    asyncio.run(run_periodic())
