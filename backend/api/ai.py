# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from db.database import get_db
from db.models import Recording, AIJob, User
from services.ai_service import AIService

router = APIRouter()
ai_service = AIService()

PLAN_AI_FEATURES = {
    "free": {"script": False, "voiceover": False, "zoom": False},
    "creator": {"script": True, "voiceover": True, "zoom": True},
    "teams": {"script": True, "voiceover": True, "zoom": True},
    "sales": {"script": True, "voiceover": True, "zoom": True},
    "enterprise": {"script": True, "voiceover": True, "zoom": True},
}


def require_plan_feature(user: User, feature: str):
    perms = PLAN_AI_FEATURES.get(user.plan, {})
    if not perms.get(feature, False):
        raise HTTPException(
            status_code=402,
            detail=f"Feature '{feature}' requires Creator plan or above. Upgrade at app.pixelrec.io/billing",
        )


# ── schemas ───────────────────────────────────────────────────────────────────

class ScriptRequest(BaseModel):
    recording_id: str
    context: Optional[str] = None  # Extra instructions for the AI


class VoiceoverRequest(BaseModel):
    recording_id: str
    script: str
    voice_id: Optional[str] = "rachel"  # ElevenLabs voice ID


# ── routes ────────────────────────────────────────────────────────────────────

@router.get("/results/{recording_id}")
async def get_ai_results(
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
        raise HTTPException(status_code=404, detail="Recording not found")

    return recording.ai_metadata or {}


@router.post("/script")
async def generate_script(
    body: ScriptRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_plan_feature(current_user, "script")

    result = await db.execute(
        select(Recording).where(
            Recording.id == body.recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Recording not found")

    if recording.status != "ready":
        raise HTTPException(status_code=409, detail="Recording still processing")

    # Pull existing captions from AI metadata as input transcript
    ai_meta = recording.ai_metadata or {}
    captions = ai_meta.get("captions", [])
    transcript = " ".join(c.get("text", "") for c in captions)

    result = await ai_service.generate_script(
        transcript=transcript,
        title=recording.title,
        duration_ms=recording.duration_ms,
        context=body.context,
    )

    # Persist script back into ai_metadata
    ai_meta["script"] = result["script"]
    ai_meta["suggested_title"] = result.get("suggested_title")
    recording.ai_metadata = ai_meta

    job = AIJob(recording_id=recording.id, job_type="script", status="done", result=result)
    db.add(job)

    return result


@router.post("/voiceover")
async def generate_voiceover(
    body: VoiceoverRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_plan_feature(current_user, "voiceover")

    result = await db.execute(
        select(Recording).where(
            Recording.id == body.recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Recording not found")

    voiceover_result = await ai_service.generate_voiceover(
        script=body.script,
        voice_id=body.voice_id or "rachel",
        recording_id=body.recording_id,
        user_id=current_user.id,
    )

    ai_meta = recording.ai_metadata or {}
    ai_meta["voiceover_url"] = voiceover_result["voiceover_url"]
    recording.ai_metadata = ai_meta

    return voiceover_result


@router.get("/zoom-suggestions/{recording_id}")
async def get_zoom_suggestions(
    recording_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    require_plan_feature(current_user, "zoom")

    result = await db.execute(
        select(Recording).where(
            Recording.id == recording_id,
            Recording.user_id == current_user.id,
        )
    )
    recording = result.scalar_one_or_none()
    if not recording:
        raise HTTPException(status_code=404, detail="Recording not found")

    ai_meta = recording.ai_metadata or {}
    return {
        "click_moments": ai_meta.get("click_moments", []),
        "zoom_suggestions": ai_meta.get("zoom_suggestions", []),
    }
