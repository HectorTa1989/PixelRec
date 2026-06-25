# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import (
    String, Integer, Float, Boolean, DateTime, Text, ForeignKey, JSON
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from db.database import Base


def gen_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    hashed_password: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    plan: Mapped[str] = mapped_column(String(32), default="free")  # free|creator|teams|sales|enterprise
    polar_customer_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    recordings: Mapped[list["Recording"]] = relationship("Recording", back_populates="user")
    brand_kits: Mapped[list["BrandKit"]] = relationship("BrandKit", back_populates="user")
    subscriptions: Mapped[list["Subscription"]] = relationship("Subscription", back_populates="user")
    license_devices: Mapped[list["LicenseDevice"]] = relationship("LicenseDevice", back_populates="user")


class Recording(Base):
    __tablename__ = "recordings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(512), default="Untitled Recording")
    status: Mapped[str] = mapped_column(String(32), default="uploading")  # uploading|processing|ready|failed
    raw_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    processed_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    aspect_ratio: Mapped[str] = mapped_column(String(16), default="16:9")
    ai_metadata: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    share_token: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, unique=True, index=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False)
    view_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user: Mapped["User"] = relationship("User", back_populates="recordings")
    ai_jobs: Mapped[list["AIJob"]] = relationship("AIJob", back_populates="recording")
    share_links: Mapped[list["ShareLink"]] = relationship("ShareLink", back_populates="recording")


class AIJob(Base):
    __tablename__ = "ai_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    recording_id: Mapped[str] = mapped_column(String(36), ForeignKey("recordings.id"), nullable=False, index=True)
    job_type: Mapped[str] = mapped_column(String(32))  # enhance|script|voiceover|pii_blur|zoom
    status: Mapped[str] = mapped_column(String(16), default="queued")  # queued|processing|done|failed
    result: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    recording: Mapped["Recording"] = relationship("Recording", back_populates="ai_jobs")


class ShareLink(Base):
    __tablename__ = "share_links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    recording_id: Mapped[str] = mapped_column(String(36), ForeignKey("recordings.id"), nullable=False, index=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    cta_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    cta_text: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    viewer_tracking: Mapped[bool] = mapped_column(Boolean, default=True)
    view_events: Mapped[Optional[list]] = mapped_column(JSON, nullable=True, default=list)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    recording: Mapped["Recording"] = relationship("Recording", back_populates="share_links")


class BrandKit(Base):
    __tablename__ = "brand_kits"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(128), default="Default")
    primary_color: Mapped[str] = mapped_column(String(16), default="#6366f1")
    secondary_color: Mapped[str] = mapped_column(String(16), default="#8b5cf6")
    background_color: Mapped[str] = mapped_column(String(16), default="#0f0f11")
    logo_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    font_family: Mapped[str] = mapped_column(String(128), default="Inter")
    templates: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped["User"] = relationship("User", back_populates="brand_kits")


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    polar_subscription_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, unique=True)
    plan: Mapped[str] = mapped_column(String(32), default="free")
    status: Mapped[str] = mapped_column(String(32), default="active")  # active|canceled|past_due
    current_period_end: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    user: Mapped["User"] = relationship("User", back_populates="subscriptions")


class LicenseDevice(Base):
    """
    Tracks physical machines that have activated a lifetime license.
    Lifetime licenses are limited to MAX_LIFETIME_DEVICES concurrent activations.
    Users can deactivate a device remotely to free up a slot.
    """
    __tablename__ = "license_devices"

    MAX_DEVICES = 3  # Maximum concurrent activations per lifetime license

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id"), nullable=False, index=True)

    # Stable machine fingerprint — hash of (machine-id + hostname), generated client-side
    device_fingerprint: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    # Human-readable device name (e.g. "MacBook Pro 2023" or "DESKTOP-ABC123")
    device_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    # Platform reported by the Electron app
    platform: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)  # win32|darwin|linux
    # App version at time of activation
    app_version: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    activated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    deactivated_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    user: Mapped["User"] = relationship("User", back_populates="license_devices")

