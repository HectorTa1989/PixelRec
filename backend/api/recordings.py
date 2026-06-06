# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import secrets
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from db.database import get_db
from db.models import Recording, AIJob, User
from services.storage_service import StorageService
from workers.ai_worker import enqueue_enhance_job

router = APIRouter()
storage = StorageService()


# ── schemas ───────────────────────────────────────────────────────────────────

class PresignRequest(BaseModel):
    filename: str
    file_size: int
    content_type: str = "video/mp4"
    metadata: Optional[dict] = None


class PresignResponse(BaseModel):
    upload_url: str
    recording_id: str
    fields: dict


class RecordingOut(BaseModel):
    id: str
    title: str
    status: str
    duration_ms: int
    aspect_ratio: str
    thumbnail_url: Optional[str]
    share_url: Optional[str]
    created_at: str
    ai_metadata: Optional[dict]

    class Config:
        from_attributes = True


# ── helpers ───────────────────────────────────────────────────────────────────

PLAN_UPLOAD_LIMITS = {
    "free": 5,         # per month
    "creator": 50,
    "teams": 500,
    "sales": 1000,
    "enterprise": -1,  # unlimited
}

FREE_MAX_DURATION_MS = 5 * 60 * 1000  # 5 min


# ── routes ────────────────────────────────────────────────────────────────────

@router.post("/presign", response_model=PresignResponse, status_code=201)
async def presign_upload(
    body: PresignRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # File size limit for free users
    if current_user.plan == "free" and body.file_size > 500 * 1024 * 1024:
        raise HTTPException(status_code=402, detail="Free plan: max 500 MB per file. Upgrade for larger files.")

    # Monthly upload count enforcement for free + creator plans
    monthly_limit = PLAN_UPLOAD_LIMITS.get(current_user.plan, 5)
    if monthly_limit != -1:
        from datetime import date
        from sqlalchemy import func, extract
        now = date.today()
        count_result = await db.execute(
            select(func.count(Recording.id)).where(
                Recording.user_id == current_user.id,
                extract("year", Recording.created_at) == now.year,
                extract("month", Recording.created_at) == now.month,
            )
        )
        monthly_count = count_result.scalar() or 0
        if monthly_count >= monthly_limit:
            raise HTTPException(
                status_code=402,
                detail=f"{current_user.plan.capitalize()} plan: {monthly_limit} uploads/month limit reached. "
                       f"Upgrade at app.pixelrec.io/billing",
            )

    metadata = body.metadata or {}
    title = metadata.get("title", "Untitled Recording")
    duration_ms = int(metadata.get("duration", 0))
    aspect_ratio = metadata.get("aspectRatio", "16:9")

    # Create recording row in DB
    recording = Recording(
        user_id=current_user.id,
        title=title,
        status="uploading",
        duration_ms=duration_ms,
        file_size_bytes=body.file_size,
        aspect_ratio=aspect_ratio,
    )
    db.add(recording)
    await db.flush()

    # Generate presigned POST URL for S3/R2
    key = f"recordings/{current_user.id}/{recording.id}/{body.filename}"
    presign_result = await storage.generate_presigned_post(key, body.content_type)

    # Store the raw URL on the recording
    recording.raw_url = presign_result["url"]
    await db.flush()

    return PresignResponse(
        upload_url=presign_result["upload_url"],
        recording_id=recording.id,
        fields=presign_result.get("fields", {}),
    )


@router.post("/{recording_id}/confirm")
async def confirm_upload(
    recording_id: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Recording).where(
            Recording.id == recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Recording not found")

    recording.status = "processing"

    # Create AI job
    job = AIJob(recording_id=recording.id, job_type="enhance", status="queued")
    db.add(job)
    await db.flush()

    # Kick off background AI processing
    background_tasks.add_task(enqueue_enhance_job, recording.id, current_user.plan)

    return {"status": "processing", "job_id": job.id}


@router.get("/{recording_id}/status")
async def get_status(
    recording_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Recording).where(
            Recording.id == recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Not found")

    import os
    app_url = os.environ.get("APP_URL", "https://app.pixelrec.io")
    share_url = f"{app_url}/share/{recording.share_token}" if recording.share_token else None

    return {
        "status": recording.status,
        "share_url": share_url,
        "thumbnail_url": recording.thumbnail_url,
        "ai_metadata": recording.ai_metadata,
    }


@router.get("", response_model=list[RecordingOut])
async def list_recordings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    limit: int = 50,
    offset: int = 0,
):
    result = await db.execute(
        select(Recording)
        .where(Recording.user_id == current_user.id)
        .order_by(desc(Recording.created_at))
        .limit(limit)
        .offset(offset)
    )
    recordings = result.scalars().all()
    import os
    app_url = os.environ.get("APP_URL", "https://app.pixelrec.io")

    return [
        RecordingOut(
            id=r.id,
            title=r.title,
            status=r.status,
            duration_ms=r.duration_ms,
            aspect_ratio=r.aspect_ratio,
            thumbnail_url=r.thumbnail_url,
            share_url=f"{app_url}/share/{r.share_token}" if r.share_token else None,
            created_at=r.created_at.isoformat(),
            ai_metadata=r.ai_metadata,
        )
        for r in recordings
    ]


@router.get("/{recording_id}", response_model=RecordingOut)
async def get_recording(
    recording_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Recording).where(
            Recording.id == recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Not found")

    import os
    app_url = os.environ.get("APP_URL", "https://app.pixelrec.io")
    return RecordingOut(
        id=recording.id,
        title=recording.title,
        status=recording.status,
        duration_ms=recording.duration_ms,
        aspect_ratio=recording.aspect_ratio,
        thumbnail_url=recording.thumbnail_url,
        share_url=f"{app_url}/share/{recording.share_token}" if recording.share_token else None,
        created_at=recording.created_at.isoformat(),
        ai_metadata=recording.ai_metadata,
    )


@router.delete("/{recording_id}", status_code=204)
async def delete_recording(
    recording_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Recording).where(
            Recording.id == recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Not found")

    if recording.raw_url:
        await storage.delete_object(recording.raw_url)

    await db.delete(recording)
