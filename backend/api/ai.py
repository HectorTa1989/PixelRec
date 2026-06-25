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
    "free":       {"script": False, "voiceover": False, "zoom": False, "pii_scan": False},
    "creator":    {"script": True,  "voiceover": True,  "zoom": True,  "pii_scan": False},
    "teams":      {"script": True,  "voiceover": True,  "zoom": True,  "pii_scan": True},
    "sales":      {"script": True,  "voiceover": True,  "zoom": True,  "pii_scan": False},
    "enterprise": {"script": True,  "voiceover": True,  "zoom": True,  "pii_scan": True},
    "lifetime":   {"script": True,  "voiceover": True,  "zoom": True,  "pii_scan": True},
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


# ── PII Scan ──────────────────────────────────────────────────────────────────

class PIIScanRequest(BaseModel):
    recording_id: str
    sample_fps: float = 1.0  # frames per second to sample (1 = every second)


@router.post("/pii-scan")
async def scan_pii(
    body: PIIScanRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Scans a recording for sensitive / PII content using Gemini 2.0 Flash Vision.
    Detects passwords, API keys, emails, credit cards, phone numbers, addresses, etc.
    Returns per-frame blur region coordinates (normalized 0-1).

    Available on Teams and Enterprise plans.
    """
    require_plan_feature(current_user, "pii_scan")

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
        raise HTTPException(status_code=409, detail="Recording still processing — wait for status=ready")

    video_url = recording.processed_url or recording.raw_url
    if not video_url:
        raise HTTPException(status_code=422, detail="No video file associated with this recording")

    # Download video to temp file for local FFmpeg processing
    import tempfile, httpx, os
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        tmp_path = tmp.name

    try:
        async with httpx.AsyncClient(timeout=120) as client:
            async with client.stream("GET", video_url) as stream:
                stream.raise_for_status()
                with open(tmp_path, "wb") as f:
                    async for chunk in stream.aiter_bytes(8192):
                        f.write(chunk)

        pii_frames = await ai_service.scan_pii_regions(
            video_path=tmp_path,
            sample_fps=body.sample_fps,
        )
    finally:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass

    # Persist into ai_metadata
    ai_meta = recording.ai_metadata or {}
    ai_meta["pii_regions"] = pii_frames
    recording.ai_metadata = ai_meta

    job = AIJob(
        recording_id=recording.id,
        job_type="pii_blur",
        status="done",
        result={"frames_scanned": len(pii_frames)},
    )
    db.add(job)
    await db.commit()

    total_regions = sum(len(f.get("regions", [])) for f in pii_frames)
    return {
        "frames_with_pii": len(pii_frames),
        "total_regions_detected": total_regions,
        "pii_frames": pii_frames,
    }

