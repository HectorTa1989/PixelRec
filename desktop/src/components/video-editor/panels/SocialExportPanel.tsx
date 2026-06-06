// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: social media export presets panel

import { useState } from "react";
import { SOCIAL_EXPORT_PRESETS, type SocialExportPreset } from "../../../lib/exportPresets";

interface SocialExportPanelProps {
  onExportWithPreset?: (preset: SocialExportPreset) => void;
  videoDurationMs?: number;
}

export function SocialExportPanel({ onExportWithPreset, videoDurationMs = 0 }: SocialExportPanelProps) {
  const [selected, setSelected] = useState<string>("product_hunt");
  const preset = SOCIAL_EXPORT_PRESETS.find((p) => p.id === selected)!;

  const durationSec = videoDurationMs / 1000;
  const exceedsDuration =
    preset.maxDurationSec !== null && durationSec > preset.maxDurationSec;

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-xs text-foreground/50">
        Export optimized for each platform's specs. Zoom + captions baked in.
      </p>

      {/* Platform grid */}
      <div className="grid grid-cols-2 gap-2">
        {SOCIAL_EXPORT_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => setSelected(p.id)}
            className={`flex flex-col gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors ${
              selected === p.id
                ? "border-indigo-500 bg-indigo-600/20"
                : "border-white/10 hover:border-white/20 hover:bg-white/5"
            }`}
          >
            <span className="text-base">{p.emoji}</span>
            <span className="text-xs font-medium">{p.label}</span>
            <span className="text-[10px] text-foreground/50">{p.aspectRatio}</span>
          </button>
        ))}
      </div>

      {/* Selected preset details */}
      <div className="rounded-lg bg-white/5 p-3 text-xs">
        <div className="mb-2 font-medium text-foreground/90">
          {preset.emoji} {preset.label} specs
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-foreground/60">
          <span>Resolution</span>
          <span className="text-foreground/90">{preset.width}×{preset.height}</span>
          <span>Aspect ratio</span>
          <span className="text-foreground/90">{preset.aspectRatio}</span>
          <span>FPS</span>
          <span className="text-foreground/90">{preset.fps}</span>
          <span>Max duration</span>
          <span className={`${exceedsDuration ? "text-yellow-400" : "text-foreground/90"}`}>
            {preset.maxDurationSec ? `${Math.floor(preset.maxDurationSec / 60)}m ${preset.maxDurationSec % 60}s` : "None"}
            {exceedsDuration && " ⚠️"}
          </span>
          <span>Max file size</span>
          <span className="text-foreground/90">
            {preset.maxFileSizeMb ? `${preset.maxFileSizeMb} MB` : "None"}
          </span>
          <span>Video bitrate</span>
          <span className="text-foreground/90">{preset.videoBitrate}</span>
        </div>
        {preset.notes && (
          <p className="mt-2 text-[10px] text-foreground/40">{preset.notes}</p>
        )}
      </div>

      {exceedsDuration && (
        <div className="rounded-md bg-yellow-900/30 px-3 py-2 text-xs text-yellow-400">
          Your recording ({Math.floor(durationSec / 60)}m {Math.floor(durationSec % 60)}s) exceeds
          the {preset.label} max duration. It will be trimmed or split automatically.
        </div>
      )}

      <button
        className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        onClick={() => onExportWithPreset?.(preset)}
      >
        Export for {preset.label}
      </button>
    </div>
  );
}
