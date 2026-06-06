# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import os
from typing import Optional
import httpx

POLAR_ACCESS_TOKEN = os.environ.get("POLAR_ACCESS_TOKEN", "")
POLAR_BASE_URL = "https://api.polar.sh/v1"


class PolarService:
    """
    Polar.sh API wrapper.
    Docs: https://docs.polar.sh/api-reference
    """

    def _headers(self) -> dict:
        return {
            "Authorization": f"Bearer {POLAR_ACCESS_TOKEN}",
            "Content-Type": "application/json",
        }

    async def create_checkout(
        self,
        product_id: str,
        customer_email: str,
        success_url: str,
        metadata: Optional[dict] = None,
    ) -> str:
        """
        Creates a Polar.sh checkout session.
        Returns the checkout URL to redirect the user to.
        """
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.post(
                f"{POLAR_BASE_URL}/checkouts",
                headers=self._headers(),
                json={
                    "product_id": product_id,
                    "customer_email": customer_email,
                    "success_url": success_url,
                    "metadata": metadata or {},
                    "allow_discount_codes": True,
                },
            )
            res.raise_for_status()
            data = res.json()
            return data["url"]

    async def get_customer_portal_url(self, customer_id: str) -> str:
        """
        Returns the Polar.sh customer portal URL for subscription management.
        """
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.post(
                f"{POLAR_BASE_URL}/customer-sessions",
                headers=self._headers(),
                json={"customer_id": customer_id},
            )
            res.raise_for_status()
            return res.json()["customer_portal_url"]

    async def get_subscription(self, subscription_id: str) -> dict:
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(
                f"{POLAR_BASE_URL}/subscriptions/{subscription_id}",
                headers=self._headers(),
            )
            res.raise_for_status()
            return res.json()

    async def cancel_subscription(self, subscription_id: str) -> dict:
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.delete(
                f"{POLAR_BASE_URL}/subscriptions/{subscription_id}",
                headers=self._headers(),
            )
            res.raise_for_status()
            return res.json()

    async def list_products(self) -> list[dict]:
        """Returns all products configured in Polar.sh."""
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(
                f"{POLAR_BASE_URL}/products",
                headers=self._headers(),
                params={"limit": 100},
            )
            res.raise_for_status()
            return res.json().get("items", [])
