// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// Webcam Background Panel: blur or remove background during camera recording

import { cn } from "@/lib/utils";
import type { WebcamBgMode } from "../../../hooks/useWebcamBackground";

interface WebcamBackgroundPanelProps {
  mode: WebcamBgMode;
  blurAmount: number;
  backgroundColor: string;
  onModeChange: (mode: WebcamBgMode) => void;
  onBlurAmountChange: (amount: number) => void;
  onBackgroundColorChange: (color: string) => void;
  /** Whether the model has loaded and is actively processing */
  isReady?: boolean;
  /** Error message from model initialization */
  error?: string | null;
}

const MODES: Array<{ id: WebcamBgMode; label: string; icon: string; description: string }> = [
  {
    id: "none",
    label: "Off",
    icon: "○",
    description: "Original camera feed, no processing",
  },
  {
    id: "blur",
    label: "Blur",
    icon: "◈",
    description: "Bokeh-style blur behind you",
  },
  {
    id: "remove",
    label: "Remove",
    icon: "⬜",
    description: "Replace background with a solid color",
  },
];

const PRESET_COLORS = [
  { color: "#0f0f11", label: "Dark" },
  { color: "#1e1e2e", label: "Navy" },
  { color: "#0f172a", label: "Slate" },
  { color: "#064e3b", label: "Forest" },
  { color: "#1e3a5f", label: "Ocean" },
  { color: "#ffffff", label: "White" },
  { color: "#f1f5f9", label: "Light" },
  { color: "#18181b", label: "Zinc" },
];

export function WebcamBackgroundPanel({
  mode,
  blurAmount,
  backgroundColor,
  onModeChange,
  onBlurAmountChange,
  onBackgroundColorChange,
  isReady = false,
  error = null,
}: WebcamBackgroundPanelProps) {
  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="text-base">🎥</span>
          <span className="text-xs font-semibold text-foreground">Camera Background</span>
          {mode !== "none" && (
            <span
              className={cn(
                "ml-auto rounded-full px-2 py-0.5 text-[10px] font-medium",
                isReady
                  ? "bg-green-600/20 text-green-400"
                  : "bg-amber-500/20 text-amber-400",
              )}
            >
              {isReady ? "● Live" : "● Loading…"}
            </span>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground leading-relaxed">
          Blur or remove the background behind you in real-time. Powered by MediaPipe Selfie
          Segmentation — runs entirely on your device, no internet required.
        </p>
      </div>

      {/* Error state */}
      {error && (
        <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
          <span className="font-semibold">Error: </span>
          {error}
          <p className="mt-0.5 text-[10px] text-red-400/60">
            Try restarting the recording setup. Model requires an active internet connection on
            first load.
          </p>
        </div>
      )}

      {/* Mode selector */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Mode
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onModeChange(m.id)}
              title={m.description}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-medium transition-all",
                mode === m.id
                  ? "border-violet-500/50 bg-violet-600/20 text-violet-300"
                  : "border-foreground/[0.07] bg-foreground/[0.03] text-foreground/60 hover:border-foreground/20 hover:text-foreground",
              )}
            >
              <span className="text-lg leading-none">{m.icon}</span>
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Blur settings */}
      {mode === "blur" && (
        <div className="flex flex-col gap-2 rounded-xl border border-foreground/[0.07] bg-foreground/[0.02] px-3 py-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Blur Intensity
          </span>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={4}
              max={40}
              step={2}
              value={blurAmount}
              onChange={(e) => onBlurAmountChange(Number(e.target.value))}
              className="flex-1 accent-violet-500"
            />
            <span className="w-8 text-right text-[11px] tabular-nums text-muted-foreground">
              {blurAmount}px
            </span>
          </div>
          <div className="flex justify-between text-[9px] text-muted-foreground/50">
            <span>Subtle</span>
            <span>Strong</span>
          </div>
        </div>
      )}

      {/* Background color settings */}
      {mode === "remove" && (
        <div className="flex flex-col gap-2 rounded-xl border border-foreground/[0.07] bg-foreground/[0.02] px-3 py-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Background Color
          </span>
          <div className="flex flex-wrap gap-2">
            {PRESET_COLORS.map((c) => (
              <button
                key={c.color}
                type="button"
                title={c.label}
                onClick={() => onBackgroundColorChange(c.color)}
                className={cn(
                  "h-7 w-7 rounded-full border-2 transition-all",
                  backgroundColor === c.color
                    ? "border-violet-400 scale-110 shadow-[0_0_0_2px_rgba(139,92,246,0.4)]"
                    : "border-foreground/20 hover:border-foreground/50",
                )}
                style={{ backgroundColor: c.color }}
              />
            ))}
            {/* Custom color picker */}
            <label
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-dashed border-foreground/30 text-[9px] text-foreground/40 hover:border-foreground/60 transition-colors"
              title="Custom color"
            >
              +
              <input
                type="color"
                value={backgroundColor}
                onChange={(e) => onBackgroundColorChange(e.target.value)}
                className="sr-only"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <div
              className="h-4 w-4 rounded border border-foreground/20"
              style={{ backgroundColor }}
            />
            <span className="font-mono text-[10px] text-muted-foreground">{backgroundColor}</span>
          </div>
        </div>
      )}

      {/* Performance note */}
      {mode !== "none" && (
        <p className="text-[10px] text-muted-foreground/50 leading-relaxed">
          ⚡ Processing runs at 30fps on your GPU/CPU. On low-spec machines, frame rate may be
          reduced. Disable if you notice lag.
        </p>
      )}
    </div>
  );
}
