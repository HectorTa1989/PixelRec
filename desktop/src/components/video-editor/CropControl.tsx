// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// Enhanced CropControl: aspect ratio lock, numeric inputs, corner + edge handles, keyboard nudge

import { useEffect, useRef, useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { type AspectRatio } from "@/utils/aspectRatioUtils";

interface CropRegion {
  x: number;      // 0–1 normalized
  y: number;
  width: number;
  height: number;
}

interface CropControlProps {
  videoElement: HTMLVideoElement | null;
  cropRegion: CropRegion;
  onCropChange: (region: CropRegion) => void;
  aspectRatio: AspectRatio;
}

type DragHandle = "top" | "right" | "bottom" | "left" | "nw" | "ne" | "sw" | "se" | "move" | null;

// Preset aspect ratio locks
const ASPECT_PRESETS = [
  { label: "Free", value: null },
  { label: "16:9", value: 16 / 9 },
  { label: "9:16", value: 9 / 16 },
  { label: "4:3",  value: 4 / 3 },
  { label: "1:1",  value: 1 },
];

const KEYBOARD_STEP = 0.005;
const KEYBOARD_FAST = 0.02;

function clamp(v: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, v));
}

/** Force a crop region to match a given aspect ratio (anchor: center). */
function constrainAspect(crop: CropRegion, ratio: number): CropRegion {
  const centerX = crop.x + crop.width / 2;
  const centerY = crop.y + crop.height / 2;
  let w = crop.width;
  let h = w / ratio;
  if (h > 1) { h = 1; w = h * ratio; }
  if (w > 1) { w = 1; h = w / ratio; }
  return {
    x: clamp(centerX - w / 2, 0, 1 - w),
    y: clamp(centerY - h / 2, 0, 1 - h),
    width: w,
    height: h,
  };
}

export function CropControl({ videoElement, cropRegion, onCropChange }: CropControlProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<DragHandle>(null);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [initialCrop, setInitialCrop] = useState<CropRegion>(cropRegion);
  const [lockedAspect, setLockedAspect] = useState<number | null>(null);

  // ── Canvas live preview ───────────────────────────────────────────────────
  useEffect(() => {
    if (!videoElement || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    canvas.width  = videoElement.videoWidth  || 1920;
    canvas.height = videoElement.videoHeight || 1080;

    let animId = 0;
    let cancelled = false;

    const draw = () => {
      if (cancelled) return;
      if (videoElement.readyState >= 2) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
      }
      animId = requestAnimationFrame(draw);
    };
    animId = requestAnimationFrame(draw);
    return () => { cancelled = true; cancelAnimationFrame(animId); };
  }, [videoElement]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const getRect = () =>
    containerRef.current?.getBoundingClientRect() ?? { width: 0, height: 0, left: 0, top: 0 };

  const applyChange = useCallback(
    (next: CropRegion) => {
      const clamped: CropRegion = {
        x: clamp(next.x, 0, 1 - next.width),
        y: clamp(next.y, 0, 1 - next.height),
        width:  clamp(next.width,  0.05, 1),
        height: clamp(next.height, 0.05, 1),
      };
      onCropChange(lockedAspect ? constrainAspect(clamped, lockedAspect) : clamped);
    },
    [lockedAspect, onCropChange],
  );

  // ── Pointer events ────────────────────────────────────────────────────────
  const handlePointerDown = (e: React.PointerEvent, handle: DragHandle) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = getRect();
    if (rect.width <= 0) return;
    setIsDragging(handle);
    setDragStart({
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top)  / rect.height,
    });
    setInitialCrop(cropRegion);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const rect = getRect();
    if (rect.width <= 0) return;
    const cx = (e.clientX - rect.left) / rect.width;
    const cy = (e.clientY - rect.top)  / rect.height;
    const dx = cx - dragStart.x;
    const dy = cy - dragStart.y;
    let next = { ...initialCrop };

    switch (isDragging) {
      case "top": {
        const bottom = initialCrop.y + initialCrop.height;
        next.y = Math.min(clamp(initialCrop.y + dy), bottom - 0.05);
        next.height = bottom - next.y;
        break;
      }
      case "bottom":
        next.height = clamp(initialCrop.height + dy, 0.05, 1 - initialCrop.y);
        break;
      case "left": {
        const right = initialCrop.x + initialCrop.width;
        next.x = Math.min(clamp(initialCrop.x + dx), right - 0.05);
        next.width = right - next.x;
        break;
      }
      case "right":
        next.width = clamp(initialCrop.width + dx, 0.05, 1 - initialCrop.x);
        break;
      case "nw": {
        const right  = initialCrop.x + initialCrop.width;
        const bottom = initialCrop.y + initialCrop.height;
        next.x = Math.min(clamp(initialCrop.x + dx), right - 0.05);
        next.y = Math.min(clamp(initialCrop.y + dy), bottom - 0.05);
        next.width  = right  - next.x;
        next.height = bottom - next.y;
        break;
      }
      case "ne": {
        const bottom = initialCrop.y + initialCrop.height;
        next.y = Math.min(clamp(initialCrop.y + dy), bottom - 0.05);
        next.width  = clamp(initialCrop.width  + dx, 0.05, 1 - initialCrop.x);
        next.height = bottom - next.y;
        break;
      }
      case "sw": {
        const right = initialCrop.x + initialCrop.width;
        next.x = Math.min(clamp(initialCrop.x + dx), right - 0.05);
        next.width  = right - next.x;
        next.height = clamp(initialCrop.height + dy, 0.05, 1 - initialCrop.y);
        break;
      }
      case "se":
        next.width  = clamp(initialCrop.width  + dx, 0.05, 1 - initialCrop.x);
        next.height = clamp(initialCrop.height + dy, 0.05, 1 - initialCrop.y);
        break;
      case "move":
        next.x = clamp(initialCrop.x + dx, 0, 1 - initialCrop.width);
        next.y = clamp(initialCrop.y + dy, 0, 1 - initialCrop.height);
        break;
    }

    applyChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (isDragging) {
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ok */ }
    }
    setIsDragging(null);
  };

  // ── Keyboard nudge (focus the move area and use arrow keys) ──────────────
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const arrows = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
      if (!arrows.includes(e.key)) return;
      e.preventDefault();
      const step = e.shiftKey ? KEYBOARD_FAST : KEYBOARD_STEP;
      const next = { ...cropRegion };
      if (e.key === "ArrowLeft")  next.x = clamp(next.x - step, 0, 1 - next.width);
      if (e.key === "ArrowRight") next.x = clamp(next.x + step, 0, 1 - next.width);
      if (e.key === "ArrowUp")    next.y = clamp(next.y - step, 0, 1 - next.height);
      if (e.key === "ArrowDown")  next.y = clamp(next.y + step, 0, 1 - next.height);
      applyChange(next);
    },
    [cropRegion, applyChange],
  );

  // ── Numeric inputs ────────────────────────────────────────────────────────
  function handleNumericInput(field: keyof CropRegion, raw: string) {
    const val = parseFloat(raw);
    if (isNaN(val)) return;
    const next = { ...cropRegion, [field]: clamp(val / 100, 0, 1) };
    applyChange(next);
  }

  // ── Aspect lock change ────────────────────────────────────────────────────
  function handleAspectChange(ratio: number | null) {
    setLockedAspect(ratio);
    if (ratio) applyChange(constrainAspect(cropRegion, ratio));
  }

  // ── Percentage display values ─────────────────────────────────────────────
  const px = cropRegion.x * 100;
  const py = cropRegion.y * 100;
  const pw = cropRegion.width  * 100;
  const ph = cropRegion.height * 100;

  const videoAR = videoElement
    ? videoElement.videoWidth / videoElement.videoHeight
    : 16 / 9;
  const isPortrait = videoAR < 1;

  // Handle styles
  const edgeHandle = "absolute bg-[#2563EB] z-20 pointer-events-auto";
  const cornerHandle =
    "absolute z-30 h-3.5 w-3.5 rounded-[3px] border-2 border-white bg-[#2563EB] pointer-events-auto shadow-sm";

  return (
    <div className="flex w-full flex-col gap-4 p-6">
      {/* Aspect ratio presets */}
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
          Lock:
        </span>
        {ASPECT_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => handleAspectChange(p.value)}
            className={cn(
              "rounded-md px-2 py-1 text-[10px] font-medium transition-colors",
              lockedAspect === p.value
                ? "bg-[#2563EB] text-white"
                : "bg-foreground/5 text-foreground/60 hover:bg-foreground/10",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Video canvas + crop overlay */}
      <div
        ref={containerRef}
        className="relative w-full select-none overflow-visible rounded-lg bg-black shadow-2xl"
        style={{
          aspectRatio: videoAR,
          maxWidth: isPortrait ? "40vw" : "75vw",
          maxHeight: "70vh",
          margin: "0 auto",
          cursor: isDragging === "move" ? "grabbing" : "default",
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <canvas
          ref={canvasRef}
          className="h-full w-full rounded-lg"
          style={{ imageRendering: "auto" }}
        />

        {/* Dark overlay outside crop region */}
        <div className="pointer-events-none absolute inset-0" style={{ transition: "none" }}>
          <svg width="100%" height="100%" className="absolute inset-0" style={{ transition: "none" }}>
            <defs>
              <mask id="cropMask">
                <rect width="100%" height="100%" fill="white" />
                <rect
                  x={`${px}%`} y={`${py}%`}
                  width={`${pw}%`} height={`${ph}%`}
                  fill="black" style={{ transition: "none" }}
                />
              </mask>
            </defs>
            <rect
              width="100%" height="100%"
              fill="black" fillOpacity="0.6"
              mask="url(#cropMask)"
              style={{ transition: "none" }}
            />
          </svg>
        </div>

        {/* Moveable crop area (also handles keyboard) */}
        <div
          tabIndex={0}
          role="group"
          aria-label="Crop region — use arrow keys to move"
          className="absolute focus:outline-none focus:ring-2 focus:ring-[#2563EB]/60"
          style={{
            left: `${px}%`, top: `${py}%`,
            width: `${pw}%`, height: `${ph}%`,
            cursor: isDragging === "move" ? "grabbing" : "move",
          }}
          onPointerDown={(e) => handlePointerDown(e, "move")}
          onKeyDown={handleKeyDown}
        >
          {/* Rule-of-thirds grid lines */}
          <div className="pointer-events-none absolute left-1/3 top-0 h-full w-px bg-white/30" />
          <div className="pointer-events-none absolute left-2/3 top-0 h-full w-px bg-white/30" />
          <div className="pointer-events-none absolute left-0 top-1/3 h-px w-full bg-white/30" />
          <div className="pointer-events-none absolute left-0 top-2/3 h-px w-full bg-white/30" />
          {/* Border */}
          <div className="pointer-events-none absolute inset-0 border-2 border-[#2563EB] rounded-[2px]" />
        </div>

        {/* ── Edge handles ── */}
        {/* Top */}
        <div
          className={cn(edgeHandle, "h-[4px] cursor-ns-resize")}
          style={{ left: `${px}%`, top: `${py}%`, width: `${pw}%`, transform: "translateY(-50%)", transition: "none" }}
          onPointerDown={(e) => handlePointerDown(e, "top")}
        />
        {/* Bottom */}
        <div
          className={cn(edgeHandle, "h-[4px] cursor-ns-resize")}
          style={{ left: `${px}%`, top: `${py + ph}%`, width: `${pw}%`, transform: "translateY(-50%)", transition: "none" }}
          onPointerDown={(e) => handlePointerDown(e, "bottom")}
        />
        {/* Left */}
        <div
          className={cn(edgeHandle, "w-[4px] cursor-ew-resize")}
          style={{ left: `${px}%`, top: `${py}%`, height: `${ph}%`, transform: "translateX(-50%)", transition: "none" }}
          onPointerDown={(e) => handlePointerDown(e, "left")}
        />
        {/* Right */}
        <div
          className={cn(edgeHandle, "w-[4px] cursor-ew-resize")}
          style={{ left: `${px + pw}%`, top: `${py}%`, height: `${ph}%`, transform: "translateX(-50%)", transition: "none" }}
          onPointerDown={(e) => handlePointerDown(e, "right")}
        />

        {/* ── Corner handles ── */}
        {/* NW */}
        <div
          className={cn(cornerHandle, "cursor-nwse-resize -translate-x-1/2 -translate-y-1/2")}
          style={{ left: `${px}%`, top: `${py}%` }}
          onPointerDown={(e) => handlePointerDown(e, "nw")}
        />
        {/* NE */}
        <div
          className={cn(cornerHandle, "cursor-nesw-resize translate-x-1/2 -translate-y-1/2")}
          style={{ left: `${px + pw}%`, top: `${py}%` }}
          onPointerDown={(e) => handlePointerDown(e, "ne")}
        />
        {/* SW */}
        <div
          className={cn(cornerHandle, "cursor-nesw-resize -translate-x-1/2 translate-y-1/2")}
          style={{ left: `${px}%`, top: `${py + ph}%` }}
          onPointerDown={(e) => handlePointerDown(e, "sw")}
        />
        {/* SE */}
        <div
          className={cn(cornerHandle, "cursor-nwse-resize translate-x-1/2 translate-y-1/2")}
          style={{ left: `${px + pw}%`, top: `${py + ph}%` }}
          onPointerDown={(e) => handlePointerDown(e, "se")}
        />
      </div>

      {/* ── Numeric inputs ── */}
      <div className="grid grid-cols-4 gap-2">
        {(
          [
            { label: "X",  field: "x" as const, value: px },
            { label: "Y",  field: "y" as const, value: py },
            { label: "W",  field: "width" as const, value: pw },
            { label: "H",  field: "height" as const, value: ph },
          ] as const
        ).map(({ label, field, value }) => (
          <label key={field} className="flex flex-col gap-1">
            <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
            <div className="flex items-center gap-0.5 rounded-md border border-foreground/10 bg-foreground/5 px-2 py-1">
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={value.toFixed(1)}
                onChange={(e) => handleNumericInput(field, e.target.value)}
                className="w-full bg-transparent text-[11px] tabular-nums text-foreground focus:outline-none"
              />
              <span className="text-[9px] text-muted-foreground">%</span>
            </div>
          </label>
        ))}
      </div>

      <p className="text-center text-[10px] text-muted-foreground/50">
        Arrow keys to nudge · Shift+Arrow for larger steps · Drag corners or edges to resize
      </p>
    </div>
  );
}
