# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from db.database import get_db
from db.models import Recording, ShareLink, User

router = APIRouter()


@router.get("/recordings/{recording_id}")
async def recording_analytics(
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

    # Get share link events
    share_result = await db.execute(
        select(ShareLink).where(ShareLink.recording_id == recording_id)
    )
    links = share_result.scalars().all()

    total_views = recording.view_count or 0
    all_events = []
    cta_clicks = 0

    for link in links:
        events = link.view_events or []
        all_events.extend(events)
        cta_clicks += sum(1 for e in events if e.get("event") == "cta_click")

    completions = sum(1 for e in all_events if e.get("event") == "complete")

    return {
        "recording_id": recording_id,
        "total_views": total_views,
        "cta_clicks": cta_clicks,
        "completions": completions,
        "completion_rate": round(completions / total_views * 100, 1) if total_views else 0,
        "events_timeline": all_events[-50:],  # last 50 events
    }


@router.get("/overview")
async def analytics_overview(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(
            func.count(Recording.id).label("total_recordings"),
            func.sum(Recording.view_count).label("total_views"),
            func.sum(Recording.duration_ms).label("total_duration_ms"),
        ).where(Recording.user_id == current_user.id)
    )
    row = result.one()

    return {
        "total_recordings": row.total_recordings or 0,
        "total_views": int(row.total_views or 0),
        "total_duration_ms": int(row.total_duration_ms or 0),
    }
