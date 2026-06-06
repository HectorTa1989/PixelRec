# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import os
import uuid
from pathlib import Path
from typing import Optional

STORAGE_BACKEND = os.environ.get("STORAGE_BACKEND", "local")  # r2 | s3 | local
LOCAL_STORAGE_PATH = os.environ.get("LOCAL_STORAGE_PATH", "./uploads")
R2_ACCOUNT_ID = os.environ.get("R2_ACCOUNT_ID", "")
R2_ACCESS_KEY_ID = os.environ.get("R2_ACCESS_KEY_ID", "")
R2_SECRET_ACCESS_KEY = os.environ.get("R2_SECRET_ACCESS_KEY", "")
R2_BUCKET = os.environ.get("R2_BUCKET", "pixelrec-recordings")
R2_PUBLIC_URL = os.environ.get("R2_PUBLIC_URL", "")
APP_URL = os.environ.get("APP_URL", "http://localhost:8000")


class StorageService:
    """
    Abstraction over Cloudflare R2, AWS S3, and local filesystem.
    Switch via STORAGE_BACKEND env var.
    """

    def __init__(self):
        if STORAGE_BACKEND in ("r2", "s3"):
            import boto3
            endpoint = (
                f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
                if STORAGE_BACKEND == "r2"
                else None
            )
            self._s3 = boto3.client(
                "s3",
                endpoint_url=endpoint,
                aws_access_key_id=R2_ACCESS_KEY_ID,
                aws_secret_access_key=R2_SECRET_ACCESS_KEY,
                region_name="auto" if STORAGE_BACKEND == "r2" else None,
            )
        else:
            Path(LOCAL_STORAGE_PATH).mkdir(parents=True, exist_ok=True)
            self._s3 = None

    async def generate_presigned_post(
        self, key: str, content_type: str
    ) -> dict:
        """
        Returns a presigned POST URL + fields for direct browser/client upload.
        For local backend, returns a backend upload endpoint instead.
        """
        if STORAGE_BACKEND in ("r2", "s3"):
            import asyncio
            presigned = await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self._s3.generate_presigned_post(
                    R2_BUCKET,
                    key,
                    Fields={"Content-Type": content_type},
                    Conditions=[["content-length-range", 0, 5 * 1024 * 1024 * 1024]],
                    ExpiresIn=3600,
                ),
            )
            public_url = f"{R2_PUBLIC_URL}/{key}" if R2_PUBLIC_URL else presigned["url"] + "/" + key
            return {
                "upload_url": presigned["url"],
                "fields": presigned["fields"],
                "url": public_url,
            }
        else:
            # Local storage: use backend upload endpoint
            upload_url = f"{APP_URL}/internal/upload"
            return {
                "upload_url": upload_url,
                "fields": {"key": key},
                "url": f"{APP_URL}/files/{key}",
            }

    async def upload_bytes(self, key: str, data: bytes, content_type: str) -> str:
        """Upload raw bytes and return public URL."""
        if STORAGE_BACKEND in ("r2", "s3"):
            import asyncio
            await asyncio.get_event_loop().run_in_executor(
                None,
                lambda: self._s3.put_object(
                    Bucket=R2_BUCKET,
                    Key=key,
                    Body=data,
                    ContentType=content_type,
                ),
            )
            return f"{R2_PUBLIC_URL}/{key}" if R2_PUBLIC_URL else f"https://{R2_BUCKET}.r2.dev/{key}"
        else:
            path = Path(LOCAL_STORAGE_PATH) / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
            return f"{APP_URL}/files/{key}"

    async def get_object_bytes(self, key: str) -> Optional[bytes]:
        """Download object bytes by key."""
        if STORAGE_BACKEND in ("r2", "s3"):
            import asyncio
            try:
                response = await asyncio.get_event_loop().run_in_executor(
                    None,
                    lambda: self._s3.get_object(Bucket=R2_BUCKET, Key=key),
                )
                return response["Body"].read()
            except Exception:
                return None
        else:
            path = Path(LOCAL_STORAGE_PATH) / key
            if path.exists():
                return path.read_bytes()
            return None

    async def delete_object(self, url_or_key: str) -> bool:
        """Delete by key or URL."""
        key = url_or_key
        if url_or_key.startswith("http"):
            # Extract key from URL
            for prefix in [f"{R2_PUBLIC_URL}/", f"{APP_URL}/files/"]:
                if url_or_key.startswith(prefix):
                    key = url_or_key[len(prefix):]
                    break

        if STORAGE_BACKEND in ("r2", "s3"):
            import asyncio
            try:
                await asyncio.get_event_loop().run_in_executor(
                    None,
                    lambda: self._s3.delete_object(Bucket=R2_BUCKET, Key=key),
                )
                return True
            except Exception:
                return False
        else:
            path = Path(LOCAL_STORAGE_PATH) / key
            if path.exists():
                path.unlink()
            return True

    def url_to_key(self, url: str) -> str:
        for prefix in [f"{R2_PUBLIC_URL}/", f"{APP_URL}/files/"]:
            if url.startswith(prefix):
                return url[len(prefix):]
        return url
