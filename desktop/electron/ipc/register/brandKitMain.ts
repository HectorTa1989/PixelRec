// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// Main-process brand kit persistence (called via IPC from cloudSync handlers)

import fs from "node:fs/promises";
import path from "node:path";
import { app } from "electron";

export interface BrandKit {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  fontFamily: string;
  logoPath?: string;
  watermarkPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  watermarkOpacity: number;
}

const DEFAULT: BrandKit = {
  id: "default",
  name: "Default",
  primaryColor: "#6366f1",
  secondaryColor: "#8b5cf6",
  backgroundColor: "#0f0f11",
  fontFamily: "Inter",
  watermarkPosition: "bottom-right",
  watermarkOpacity: 0.5,
};

function kitPath(): string {
  return path.join(app.getPath("userData"), "pixelrec-brand-kit.json");
}

export async function loadBrandKit(): Promise<BrandKit> {
  try {
    const raw = await fs.readFile(kitPath(), "utf-8");
    return { ...DEFAULT, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT };
  }
}

export async function saveBrandKit(patch: Partial<BrandKit>): Promise<BrandKit> {
  const current = await loadBrandKit();
  const updated = { ...current, ...patch };
  await fs.writeFile(kitPath(), JSON.stringify(updated, null, 2), "utf-8");
  return updated;
}
