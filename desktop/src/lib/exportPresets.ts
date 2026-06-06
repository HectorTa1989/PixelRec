// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: social media export presets

export interface SocialExportPreset {
  id: string;
  platform: string;
  label: string;
  aspectRatio: string;          // matches Recordly's AspectRatio type
  width: number;
  height: number;
  maxDurationSec: number | null;
  maxFileSizeMb: number | null;
  videoBitrate: string;         // FFmpeg bitrate string e.g. "4000k"
  audioBitrate: string;
  fps: number;
  codec: "h264" | "h265";
  emoji: string;
  notes?: string;
}

export const SOCIAL_EXPORT_PRESETS: SocialExportPreset[] = [
  {
    id: "product_hunt",
    platform: "Product Hunt",
    label: "Product Hunt",
    aspectRatio: "16:9",
    width: 1920,
    height: 1080,
    maxDurationSec: 300,
    maxFileSizeMb: null,
    videoBitrate: "4000k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "🚀",
    notes: "Under 5 min, 1080p preferred",
  },
  {
    id: "twitter_x",
    platform: "X / Twitter",
    label: "X (Twitter)",
    aspectRatio: "16:9",
    width: 1280,
    height: 720,
    maxDurationSec: 140,
    maxFileSizeMb: 512,
    videoBitrate: "2500k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "𝕏",
    notes: "Max 2m 20s, 512 MB",
  },
  {
    id: "linkedin",
    platform: "LinkedIn",
    label: "LinkedIn",
    aspectRatio: "16:9",
    width: 1920,
    height: 1080,
    maxDurationSec: 600,
    maxFileSizeMb: 5000,
    videoBitrate: "4000k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "💼",
    notes: "Max 10 min, 5 GB",
  },
  {
    id: "tiktok",
    platform: "TikTok",
    label: "TikTok",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    maxDurationSec: 600,
    maxFileSizeMb: 287,
    videoBitrate: "3000k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "🎵",
    notes: "Vertical 9:16, max 10 min",
  },
  {
    id: "youtube",
    platform: "YouTube",
    label: "YouTube",
    aspectRatio: "16:9",
    width: 1920,
    height: 1080,
    maxDurationSec: null,
    maxFileSizeMb: null,
    videoBitrate: "8000k",
    audioBitrate: "192k",
    fps: 60,
    codec: "h264",
    emoji: "▶️",
    notes: "No hard limit, 1080p60 recommended",
  },
  {
    id: "instagram_reel",
    platform: "Instagram",
    label: "Instagram Reel",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    maxDurationSec: 90,
    maxFileSizeMb: 650,
    videoBitrate: "3500k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "📱",
    notes: "Vertical, max 90 s",
  },
  {
    id: "instagram_square",
    platform: "Instagram",
    label: "Instagram Post",
    aspectRatio: "1:1",
    width: 1080,
    height: 1080,
    maxDurationSec: 60,
    maxFileSizeMb: 100,
    videoBitrate: "3500k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "🔲",
    notes: "Square, max 60 s",
  },
  {
    id: "loom_style",
    platform: "Loom / Generic",
    label: "Web Embed (720p)",
    aspectRatio: "16:9",
    width: 1280,
    height: 720,
    maxDurationSec: null,
    maxFileSizeMb: null,
    videoBitrate: "2000k",
    audioBitrate: "128k",
    fps: 30,
    codec: "h264",
    emoji: "🌐",
    notes: "Good balance of quality and file size for web embeds",
  },
];

export function getPresetById(id: string): SocialExportPreset | undefined {
  return SOCIAL_EXPORT_PRESETS.find((p) => p.id === id);
}

/**
 * Returns the FFmpeg output arguments for a given preset.
 * Integrates with Recordly's existing FFmpeg pipeline.
 */
export function presetToFFmpegArgs(preset: SocialExportPreset): string[] {
  const args: string[] = [
    "-vf",
    `scale=${preset.width}:${preset.height}:force_original_aspect_ratio=decrease,pad=${preset.width}:${preset.height}:(ow-iw)/2:(oh-ih)/2`,
    "-r", String(preset.fps),
    "-c:v", preset.codec === "h265" ? "libx265" : "libx264",
    "-preset", "fast",
    "-b:v", preset.videoBitrate,
    "-maxrate", preset.videoBitrate,
    "-bufsize", `${parseInt(preset.videoBitrate) * 2}k`,
    "-c:a", "aac",
    "-b:a", preset.audioBitrate,
    "-movflags", "+faststart",
  ];

  if (preset.maxDurationSec) {
    args.unshift("-t", String(preset.maxDurationSec));
  }

  return args;
}
