# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import os
from datetime import datetime, timedelta
from typing import Optional

import bcrypt
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import delete as sqlalchemy_delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.database import get_db
from db.models import AIJob, BrandKit, LicenseDevice, Recording, ShareLink, Subscription, User
from services.storage_service import StorageService

router = APIRouter()
storage = StorageService()

SECRET_KEY = os.environ.get("SECRET_KEY", "change-me-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days


# ── schemas ───────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


# ── helpers ───────────────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


def create_access_token(user_id: str, email: str, plan: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "plan": plan,
        "exp": datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ── dependency ────────────────────────────────────────────────────────────────

from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from slowapi import Limiter
from slowapi.util import get_remote_address

bearer_scheme = HTTPBearer(auto_error=False)
limiter = Limiter(key_func=get_remote_address)


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(credentials.credentials)
    result = await db.execute(select(User).where(User.id == payload["sub"]))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ── routes ────────────────────────────────────────────────────────────────────

@router.post("/register", response_model=TokenResponse, status_code=201)
@limiter.limit("10/hour")
async def register(request: Request, body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
        email=body.email,
        name=body.name or body.email.split("@")[0],
        hashed_password=hash_password(body.password),
        plan="free",
    )
    db.add(user)
    await db.flush()

    token = create_access_token(user.id, user.email, user.plan)
    return TokenResponse(
        access_token=token,
        user={"id": user.id, "email": user.email, "name": user.name, "plan": user.plan},
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit("20/hour")
async def login(request: Request, body: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()

    if not user or not user.hashed_password or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token(user.id, user.email, user.plan)
    return TokenResponse(
        access_token=token,
        user={"id": user.id, "email": user.email, "name": user.name, "plan": user.plan},
    )


class OAuthRequest(BaseModel):
    provider: str
    email: EmailStr
    name: Optional[str] = None


@router.post("/oauth", response_model=TokenResponse)
async def oauth_login(body: OAuthRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if not user:
        user = User(
            email=body.email,
            name=body.name or body.email.split("@")[0],
            hashed_password=None,
            plan="vip",
        )
        db.add(user)
        await db.flush()
    else:
        user.plan = "vip"
        await db.flush()

    token = create_access_token(user.id, user.email, user.plan)
    return TokenResponse(
        access_token=token,
        user={
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "plan": user.plan,
        },
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(current_user: User = Depends(get_current_user)):
    """
    Issues a new access token for the caller.
    The client should call this when the token is within 24h of expiry.
    Call GET /auth/me to check expiry from the `exp` claim.
    """
    token = create_access_token(current_user.id, current_user.email, current_user.plan)
    return TokenResponse(
        access_token=token,
        user={
            "id": current_user.id,
            "email": current_user.email,
            "name": current_user.name,
            "plan": current_user.plan,
        },
    )


@router.get("/me")
async def me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "name": current_user.name,
        "plan": current_user.plan,
        "created_at": current_user.created_at.isoformat(),
    }


@router.delete("/account", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Permanently delete the authenticated account and its PixelRec data."""
    result = await db.execute(
        select(Recording).where(Recording.user_id == current_user.id)
    )
    recordings = list(result.scalars().all())

    object_urls = {
        url
        for recording in recordings
        for url in (recording.raw_url, recording.processed_url, recording.thumbnail_url)
        if url
    }
    for object_url in object_urls:
        if not await storage.delete_object(object_url):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Account deletion could not remove all stored media. Please try again.",
            )

    recording_ids = [recording.id for recording in recordings]
    if recording_ids:
        await db.execute(
            sqlalchemy_delete(ShareLink).where(ShareLink.recording_id.in_(recording_ids))
        )
        await db.execute(
            sqlalchemy_delete(AIJob).where(AIJob.recording_id.in_(recording_ids))
        )
        await db.execute(
            sqlalchemy_delete(Recording).where(Recording.id.in_(recording_ids))
        )

    await db.execute(
        sqlalchemy_delete(BrandKit).where(BrandKit.user_id == current_user.id)
    )
    await db.execute(
        sqlalchemy_delete(Subscription).where(Subscription.user_id == current_user.id)
    )
    await db.execute(
        sqlalchemy_delete(LicenseDevice).where(LicenseDevice.user_id == current_user.id)
    )
    await db.delete(current_user)
    await db.flush()

    return Response(status_code=status.HTTP_204_NO_CONTENT)
