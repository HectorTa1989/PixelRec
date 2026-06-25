# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import os
import hashlib
import hmac
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Header
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth import get_current_user
from db.database import get_db
from db.models import User, Subscription, LicenseDevice
from services.polar_service import PolarService

router = APIRouter()
polar = PolarService()

POLAR_WEBHOOK_SECRET = os.environ.get("POLAR_WEBHOOK_SECRET", "")

PLAN_PRODUCT_IDS = {
    "creator": os.environ.get("POLAR_CREATOR_PRODUCT_ID", ""),
    "teams":   os.environ.get("POLAR_TEAMS_PRODUCT_ID", ""),
    "sales":   os.environ.get("POLAR_SALES_PRODUCT_ID", ""),
}
POLAR_LIFETIME_PRODUCT_ID = os.environ.get("POLAR_LIFETIME_PRODUCT_ID", "")



# ── schemas ───────────────────────────────────────────────────────────────────

class CheckoutRequest(BaseModel):
    plan: str  # creator | teams | sales


class CheckoutResponse(BaseModel):
    checkout_url: str


# ── routes ────────────────────────────────────────────────────────────────────

@router.post("/checkout", response_model=CheckoutResponse)
async def create_checkout(
    body: CheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    product_id = PLAN_PRODUCT_IDS.get(body.plan)
    if not product_id:
        raise HTTPException(status_code=400, detail=f"Unknown plan: {body.plan}")

    app_url = os.environ.get("APP_URL", "https://app.pixelrec.io")
    checkout_url = await polar.create_checkout(
        product_id=product_id,
        customer_email=current_user.email,
        success_url=f"{app_url}/billing?success=1",
        metadata={"user_id": current_user.id},
    )
    return CheckoutResponse(checkout_url=checkout_url)


@router.get("/portal")
async def billing_portal(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns Polar.sh customer portal URL."""
    if not current_user.polar_customer_id:
        raise HTTPException(status_code=404, detail="No active subscription found")

    portal_url = await polar.get_customer_portal_url(current_user.polar_customer_id)
    return {"portal_url": portal_url}


@router.get("/subscription")
async def get_subscription(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Subscription).where(
            Subscription.user_id == current_user.id,
            Subscription.status == "active",
        )
    )
    sub = result.scalar_one_or_none()
    return {
        "plan": current_user.plan,
        "status": sub.status if sub else "free",
        "current_period_end": sub.current_period_end.isoformat() if sub and sub.current_period_end else None,
    }


@router.post("/webhook")
async def polar_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    polar_signature: Optional[str] = Header(None, alias="Polar-Signature"),
):
    """
    Handles Polar.sh subscription lifecycle webhooks.
    Events: subscription.created, subscription.updated, subscription.canceled
    """
    body = await request.body()

    # Verify webhook signature
    if POLAR_WEBHOOK_SECRET:
        expected = hmac.new(
            POLAR_WEBHOOK_SECRET.encode(),
            body,
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(f"sha256={expected}", polar_signature or ""):
            raise HTTPException(status_code=401, detail="Invalid webhook signature")

    event = json.loads(body)
    event_type = event.get("type")
    data = event.get("data", {})

    # Determine plan from product ID
    product_id = data.get("product_id", "")
    plan = next((p for p, pid in PLAN_PRODUCT_IDS.items() if pid == product_id), "free")

    user_id = data.get("metadata", {}).get("user_id") or data.get("customer", {}).get("external_id")
    if not user_id:
        return {"ok": True}  # Can't map to user, skip

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        return {"ok": True}

    if event_type in ("subscription.created", "subscription.updated"):
        user.plan = plan
        user.polar_customer_id = data.get("customer_id")

        # Upsert subscription record
        sub_result = await db.execute(
            select(Subscription).where(Subscription.polar_subscription_id == data.get("id"))
        )
        sub = sub_result.scalar_one_or_none()
        if not sub:
            sub = Subscription(
                user_id=user.id,
                polar_subscription_id=data.get("id"),
                plan=plan,
            )
            db.add(sub)
        sub.status = data.get("status", "active")
        sub.plan = plan

        from datetime import datetime
        period_end = data.get("current_period_end")
        if period_end:
            sub.current_period_end = datetime.fromisoformat(period_end.replace("Z", "+00:00"))

    elif event_type == "subscription.canceled":
        user.plan = "free"
        sub_result = await db.execute(
            select(Subscription).where(Subscription.polar_subscription_id == data.get("id"))
        )
        sub = sub_result.scalar_one_or_none()
        if sub:
            sub.status = "canceled"

    elif event_type == "order.created":
        # Handle lifetime license one-time purchase
        product_id = data.get("product_id", "")
        if POLAR_LIFETIME_PRODUCT_ID and product_id == POLAR_LIFETIME_PRODUCT_ID:
            user.plan = "lifetime"
            user.polar_customer_id = data.get("customer_id") or data.get("customer", {}).get("id")

    await db.commit()
    return {"ok": True}


# ── License Device Management ─────────────────────────────────────────────────

class DeviceActivateRequest(BaseModel):
    device_fingerprint: str    # stable hash generated by the desktop app
    device_name: Optional[str] = None
    platform: Optional[str] = None
    app_version: Optional[str] = None


@router.get("/devices")
async def list_devices(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns all currently active devices for this user's lifetime license.
    Non-lifetime users receive an empty list.
    """
    if current_user.plan != "lifetime":
        return {"devices": [], "max_devices": 0, "slots_used": 0}

    result = await db.execute(
        select(LicenseDevice).where(
            LicenseDevice.user_id == current_user.id,
            LicenseDevice.is_active == True,  # noqa: E712
        ).order_by(LicenseDevice.activated_at)
    )
    devices = result.scalars().all()

    return {
        "devices": [
            {
                "id": d.id,
                "device_name": d.device_name or "Unknown Device",
                "platform": d.platform,
                "app_version": d.app_version,
                "activated_at": d.activated_at.isoformat(),
                "last_seen_at": d.last_seen_at.isoformat(),
                "device_fingerprint_prefix": d.device_fingerprint[:8] + "…",
            }
            for d in devices
        ],
        "max_devices": LicenseDevice.MAX_DEVICES,
        "slots_used": len(devices),
    }


@router.post("/devices/activate")
async def activate_device(
    body: DeviceActivateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Registers the current machine as an activated device for a lifetime license.
    Called automatically on app startup after login.

    - If the device fingerprint is already registered and active: updates last_seen_at.
    - If the device is new and under the 3-device limit: creates a new activation.
    - If the limit is reached: returns HTTP 403 with a deactivation link.
    """
    if current_user.plan != "lifetime":
        raise HTTPException(
            status_code=402,
            detail="Device activation requires a Lifetime license.",
        )

    # Check if this specific device is already registered
    existing_result = await db.execute(
        select(LicenseDevice).where(
            LicenseDevice.user_id == current_user.id,
            LicenseDevice.device_fingerprint == body.device_fingerprint,
        )
    )
    existing = existing_result.scalar_one_or_none()

    if existing:
        # Re-activate if it was previously deactivated
        existing.is_active = True
        existing.deactivated_at = None
        if body.device_name:
            existing.device_name = body.device_name
        if body.app_version:
            existing.app_version = body.app_version
        await db.commit()
        return {"activated": True, "device_id": existing.id, "reactivated": True}

    # Count current active devices
    count_result = await db.execute(
        select(LicenseDevice).where(
            LicenseDevice.user_id == current_user.id,
            LicenseDevice.is_active == True,  # noqa: E712
        )
    )
    active_devices = count_result.scalars().all()

    if len(active_devices) >= LicenseDevice.MAX_DEVICES:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Device limit reached ({LicenseDevice.MAX_DEVICES}/{LicenseDevice.MAX_DEVICES} devices active). "
                "Deactivate an existing device at app.pixelrec.io/billing to activate this machine."
            ),
        )

    device = LicenseDevice(
        user_id=current_user.id,
        device_fingerprint=body.device_fingerprint,
        device_name=body.device_name,
        platform=body.platform,
        app_version=body.app_version,
        is_active=True,
    )
    db.add(device)
    await db.commit()
    await db.refresh(device)

    return {"activated": True, "device_id": device.id, "reactivated": False}


@router.delete("/devices/{device_id}")
async def deactivate_device(
    device_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Remotely deactivates a specific device, freeing up an activation slot.
    The user can then activate the license on a different machine.
    """
    result = await db.execute(
        select(LicenseDevice).where(
            LicenseDevice.id == device_id,
            LicenseDevice.user_id == current_user.id,  # Ensure ownership
        )
    )
    device = result.scalar_one_or_none()
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")

    from datetime import datetime as dt
    device.is_active = False
    device.deactivated_at = dt.utcnow()
    await db.commit()

    return {
        "deactivated": True,
        "device_id": device_id,
        "device_name": device.device_name or "Unknown Device",
    }

