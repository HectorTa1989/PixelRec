# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

from contextlib import asynccontextmanager
from pathlib import Path
import os

import sentry_sdk
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, Response
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from db.database import engine, Base
from api.auth import router as auth_router
from api.recordings import router as recordings_router
from api.ai import router as ai_router
from api.billing import router as billing_router
from api.share import router as share_router
from api.analytics import router as analytics_router

LOCAL_STORAGE_PATH = os.environ.get("LOCAL_STORAGE_PATH", "./uploads")

# ── Sentry (set SENTRY_DSN env var; left blank = disabled) ───────────────────
_sentry_dsn = os.environ.get("SENTRY_DSN", "")
if _sentry_dsn:
    sentry_sdk.init(
        dsn=_sentry_dsn,
        traces_sample_rate=0.1,
        environment=os.environ.get("ENVIRONMENT", "production"),
    )

# ── Rate limiter ──────────────────────────────────────────────────────────────
limiter = Limiter(key_func=get_remote_address, default_limits=["200/minute"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all tables on startup (use alembic for production migrations)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


app = FastAPI(
    title="PixelRec API",
    version="1.0.0",
    description="AI-powered screen recording SaaS backend",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "https://app.pixelrec.io",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)

app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(recordings_router, prefix="/recordings", tags=["recordings"])
app.include_router(ai_router, prefix="/ai", tags=["ai"])
app.include_router(billing_router, prefix="/billing", tags=["billing"])
app.include_router(share_router, prefix="/share", tags=["share"])
app.include_router(analytics_router, prefix="/analytics", tags=["analytics"])


@app.get("/health")
async def health():
    return {"status": "ok", "service": "pixelrec-api"}


# ── Local storage file serving (dev / self-hosted without R2/S3) ─────────────

@app.get("/files/{file_path:path}")
async def serve_local_file(file_path: str):
    """Serves files from LOCAL_STORAGE_PATH. Only active when STORAGE_BACKEND=local."""
    if os.environ.get("STORAGE_BACKEND", "local") != "local":
        raise HTTPException(status_code=404, detail="Not using local storage")
    abs_path = Path(LOCAL_STORAGE_PATH).resolve() / file_path
    # Security: ensure path stays within storage root (no path traversal)
    try:
        abs_path.resolve().relative_to(Path(LOCAL_STORAGE_PATH).resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path")
    if not abs_path.exists() or not abs_path.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(str(abs_path))


@app.post("/internal/upload")
async def internal_upload(request: "Request"):
    """
    Receives multipart uploads for local storage backend.
    Replaces the presigned S3 POST URL when running locally.
    """
    from fastapi import Request
    import aiofiles

    form = await request.form()
    key: str = form.get("key", "")  # type: ignore
    file_field = form.get("file")
    if not key or file_field is None:
        raise HTTPException(status_code=400, detail="Missing key or file")

    dest = Path(LOCAL_STORAGE_PATH) / key
    dest.parent.mkdir(parents=True, exist_ok=True)

    content = await file_field.read()  # type: ignore
    async with aiofiles.open(str(dest), "wb") as f:
        await f.write(content)

    return Response(status_code=204)
