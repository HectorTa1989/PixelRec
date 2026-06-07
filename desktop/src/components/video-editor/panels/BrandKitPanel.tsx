// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: brand kit settings panel

import { useState, useEffect } from "react";
import type { BrandKit } from "../../../lib/brandKit";

const FONT_OPTIONS = [
  "Inter", "DM Sans", "Geist", "Outfit", "Plus Jakarta Sans",
  "Sora", "Manrope", "Space Grotesk", "IBM Plex Sans",
];

const WATERMARK_POSITIONS = [
  { id: "top-left", label: "↖ Top Left" },
  { id: "top-right", label: "↗ Top Right" },
  { id: "bottom-left", label: "↙ Bottom Left" },
  { id: "bottom-right", label: "↘ Bottom Right" },
] as const;

interface BrandKitPanelProps {
  onKitChange?: (kit: BrandKit) => void;
}

export function BrandKitPanel({ onKitChange }: BrandKitPanelProps) {
  const [kit, setKit] = useState<BrandKit>({
    id: "default",
    name: "My Brand",
    primaryColor: "#6366f1",
    secondaryColor: "#8b5cf6",
    backgroundColor: "#0f0f11",
    fontFamily: "Inter",
    watermarkPosition: "bottom-right",
    watermarkOpacity: 0.5,
  });
  const [saved, setSaved] = useState(false);

  // Load from main process on mount
  useEffect(() => {
    (window as any).electronAPI?.loadBrandKit?.().then((loaded: BrandKit) => {
      if (loaded) setKit(loaded);
    });
  }, []);

  async function save() {
    await (window as any).electronAPI?.saveBrandKit?.(kit);
    onKitChange?.(kit);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function update(patch: Partial<BrandKit>) {
    setKit((prev) => ({ ...prev, ...patch }));
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* Kit name */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-foreground/60">Kit name</label>
        <input
          value={kit.name}
          onChange={(e) => update({ name: e.target.value })}
          className="rounded-md bg-white/5 px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-indigo-500"
          placeholder="My Brand"
        />
      </div>

      {/* Colors */}
      <div className="flex flex-col gap-2">
        <label className="text-xs text-foreground/60">Colors</label>
        <div className="grid grid-cols-3 gap-2">
          {[
            { key: "primaryColor" as const, label: "Primary" },
            { key: "secondaryColor" as const, label: "Secondary" },
            { key: "backgroundColor" as const, label: "Background" },
          ].map(({ key, label }) => (
            <div key={key} className="flex flex-col items-center gap-1">
              <div className="relative">
                <input
                  type="color"
                  value={kit[key]}
                  onChange={(e) => update({ [key]: e.target.value })}
                  className="h-8 w-8 cursor-pointer rounded-md border border-white/10 bg-transparent p-0"
                />
              </div>
              <span className="text-[10px] text-foreground/50">{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Font */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-foreground/60">Caption font</label>
        <select
          value={kit.fontFamily}
          onChange={(e) => update({ fontFamily: e.target.value })}
          className="rounded-md bg-white/5 px-3 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-indigo-500"
        >
          {FONT_OPTIONS.map((f) => (
            <option key={f} value={f} className="bg-[#1e1f22] text-white">{f}</option>
          ))}
        </select>
      </div>

      {/* Watermark */}
      <div className="flex flex-col gap-2">
        <label className="text-xs text-foreground/60">Watermark logo position</label>
        <div className="grid grid-cols-2 gap-1.5">
          {WATERMARK_POSITIONS.map((p) => (
            <button
              key={p.id}
              onClick={() => update({ watermarkPosition: p.id })}
              className={`rounded-md px-2 py-1.5 text-xs transition-colors ${
                kit.watermarkPosition === p.id
                  ? "bg-indigo-600/80 text-white"
                  : "bg-white/5 text-foreground/60 hover:bg-white/10"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-foreground/60">Opacity</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={kit.watermarkOpacity}
            onChange={(e) => update({ watermarkOpacity: parseFloat(e.target.value) })}
            className="flex-1"
          />
          <span className="w-8 text-xs text-right text-foreground/60">
            {Math.round(kit.watermarkOpacity * 100)}%
          </span>
        </div>
      </div>

      {/* Preview swatch */}
      <div
        className="flex h-16 items-center justify-center rounded-lg text-xs font-medium"
        style={{ background: kit.backgroundColor, color: kit.primaryColor, fontFamily: kit.fontFamily }}
      >
        Brand preview — {kit.name}
      </div>

      <button
        className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        onClick={save}
      >
        {saved ? "✓ Saved" : "Save Brand Kit"}
      </button>
    </div>
  );
}
