# Copyright (c) 2025 HectorTa1989. All rights reserved.
# PixelRec Backend — Proprietary

import asyncio
import os
import tempfile
from pathlib import Path
from typing import Optional

FFMPEG_PATH = os.environ.get("FFMPEG_PATH", "ffmpeg")

POSITION_OFFSETS = {
    "top-left":     "10:10",
    "top-right":    "main_w-overlay_w-10:10",
    "bottom-left":  "10:main_h-overlay_h-10",
    "bottom-right": "main_w-overlay_w-10:main_h-overlay_h-10",
}


class WatermarkService:
    """
    Applies a brand logo watermark to a video using FFmpeg.
    Logo is resized to ~8% of video width and positioned by brand kit setting.
    """

    async def apply_watermark(
        self,
        input_path: str,
        logo_path: str,
        output_path: str,
        position: str = "bottom-right",
        opacity: float = 0.5,
    ) -> str:
        """
        Applies watermark and writes to output_path.
        Returns output_path on success.
        """
        overlay_expr = POSITION_OFFSETS.get(position, POSITION_OFFSETS["bottom-right"])

        # Scale logo to 8% of video width, apply opacity via colorchannelmixer
        alpha = max(0.0, min(1.0, opacity))
        filter_complex = (
            f"[1:v]scale=iw*8/100:-1,format=rgba,"
            f"colorchannelmixer=aa={alpha}[logo];"
            f"[0:v][logo]overlay={overlay_expr}:format=auto[out]"
        )

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_path,
            "-i", logo_path,
            "-filter_complex", filter_complex,
            "-map", "[out]",
            "-map", "0:a?",
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "18",
            "-c:a", "copy",
            output_path,
        ]

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await proc.communicate()

        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg watermark failed: {stderr.decode()[-500:]}")

        return output_path

    async def apply_text_watermark(
        self,
        input_path: str,
        output_path: str,
        text: str = "PixelRec",
        position: str = "bottom-right",
        opacity: float = 0.4,
        font_size: int = 24,
    ) -> str:
        """
        Applies a text watermark (when no logo is available).
        Uses FFmpeg drawtext filter.
        """
        x_expr, y_expr = {
            "top-left":     ("10", "10"),
            "top-right":    ("w-tw-10", "10"),
            "bottom-left":  ("10", "h-th-10"),
            "bottom-right": ("w-tw-10", "h-th-10"),
        }.get(position, ("w-tw-10", "h-th-10"))

        alpha = max(0.0, min(1.0, opacity))
        filter_str = (
            f"drawtext=text='{text}':fontsize={font_size}:"
            f"fontcolor=white@{alpha}:x={x_expr}:y={y_expr}:"
            f"shadowcolor=black@{alpha*0.5}:shadowx=1:shadowy=1"
        )

        cmd = [
            FFMPEG_PATH, "-y",
            "-i", input_path,
            "-vf", filter_str,
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "18",
            "-c:a", "copy",
            output_path,
        ]

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await proc.communicate()

        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg text watermark failed: {stderr.decode()[-500:]}")

        return output_path
