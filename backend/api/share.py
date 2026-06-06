# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import os
import secrets
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from db.database import get_db
from db.models import Recording, ShareLink, User

router = APIRouter()


class CreateShareRequest(BaseModel):
    recording_id: str
    cta_url: Optional[str] = None
    cta_text: Optional[str] = "Book a Demo"
    viewer_tracking: bool = True
    expires_in_days: Optional[int] = None


class ShareLinkOut(BaseModel):
    token: str
    share_url: str
    embed_code: str
    cta_url: Optional[str]
    cta_text: Optional[str]


def build_embed_code(share_url: str, aspect_ratio: str = "16:9") -> str:
    """Returns a responsive <iframe> embed snippet."""
    padding = {
        "16:9": "56.25%",
        "9:16": "177.78%",
        "1:1": "100%",
        "4:3": "75%",
        "4:5": "125%",
    }.get(aspect_ratio, "56.25%")

    return (
        f'<div style="position:relative;padding-bottom:{padding};height:0;overflow:hidden;">'
        f'<iframe src="{share_url}" '
        f'style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" '
        f'allowfullscreen></iframe></div>'
    )


@router.post("", response_model=ShareLinkOut, status_code=201)
async def create_share_link(
    body: CreateShareRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Recording).where(
            Recording.id == body.recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Recording not found")

    # Check if share link already exists for this recording
    existing = await db.execute(
        select(ShareLink).where(ShareLink.recording_id == recording.id)
    )
    link = existing.scalar_one_or_none()

    if not link:
        token = secrets.token_urlsafe(32)
        link = ShareLink(
            recording_id=recording.id,
            token=token,
            cta_url=body.cta_url,
            cta_text=body.cta_text,
            viewer_tracking=body.viewer_tracking,
        )
        db.add(link)
        # Store token on recording for quick lookup
        recording.share_token = token
        recording.is_public = True
    else:
        # Update CTA settings
        link.cta_url = body.cta_url
        link.cta_text = body.cta_text

    if body.expires_in_days:
        from datetime import timedelta
        link.expires_at = datetime.utcnow() + timedelta(days=body.expires_in_days)

    await db.flush()

    app_url = os.environ.get("APP_URL", "https://app.pixelrec.io")
    share_url = f"{app_url}/share/{link.token}"

    return ShareLinkOut(
        token=link.token,
        share_url=share_url,
        embed_code=build_embed_code(share_url, recording.aspect_ratio),
        cta_url=link.cta_url,
        cta_text=link.cta_text,
    )


@router.get("/{token}")
async def get_share_page_data(token: str, db: AsyncSession = Depends(get_db)):
    """Public endpoint — no auth required. Returns recording data for share page."""
    result = await db.execute(
        select(ShareLink).where(ShareLink.token == token)
    )
    link = result.scalar_one_or_none()
    if not link:
        raise HTTPException(status_code=404, detail="Share link not found")

    if link.expires_at and link.expires_at < datetime.utcnow():
        raise HTTPException(status_code=410, detail="Share link has expired")

    rec_result = await db.execute(
        select(Recording).where(Recording.id == link.recording_id)
    )
    recording = rec_result.scalar_one_or_none()
    if not recording or not recording.is_public:
        raise HTTPException(status_code=404, detail="Recording not available")

    # Increment view count
    recording.view_count = (recording.view_count or 0) + 1

    return {
        "recording": {
            "id": recording.id,
            "title": recording.title,
            "video_url": recording.processed_url or recording.raw_url,
            "thumbnail_url": recording.thumbnail_url,
            "duration_ms": recording.duration_ms,
            "aspect_ratio": recording.aspect_ratio,
            "captions": (recording.ai_metadata or {}).get("captions", []),
        },
        "cta_url": link.cta_url,
        "cta_text": link.cta_text,
        "viewer_tracking": link.viewer_tracking,
    }


@router.post("/{token}/track")
async def track_view_event(
    token: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Record viewer analytics — play, pause, complete, CTA click."""
    result = await db.execute(select(ShareLink).where(ShareLink.token == token))
    link = result.scalar_one_or_none()
    if not link or not link.viewer_tracking:
        return {"ok": True}

    body = await request.json()
    events = list(link.view_events or [])
    events.append({
        "event": body.get("event"),
        "timestamp_ms": body.get("timestamp_ms"),
        "at": datetime.utcnow().isoformat(),
        "ip": request.client.host if request.client else None,
    })
    link.view_events = events
    return {"ok": True}
