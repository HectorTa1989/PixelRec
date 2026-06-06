// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: brand kit local persistence

import { app } from "electron";
import fs from "node:fs/promises";
import path from "node:path";

export interface BrandKit {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  fontFamily: string;
  logoPath?: string;
  logoUrl?: string;
  watermarkPosition: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  watermarkOpacity: number;     // 0–1
  introTemplate?: string;       // template id for personalized intros
  outroTemplate?: string;
  customCss?: string;
}

const DEFAULT_BRAND_KIT: BrandKit = {
  id: "default",
  name: "Default",
  primaryColor: "#6366f1",
  secondaryColor: "#8b5cf6",
  backgroundColor: "#0f0f11",
  fontFamily: "Inter",
  watermarkPosition: "bottom-right",
  watermarkOpacity: 0.5,
};

function getBrandKitPath(): string {
  return path.join(app.getPath("userData"), "pixelrec-brand-kit.json");
}

export async function loadBrandKit(): Promise<BrandKit> {
  try {
    const raw = await fs.readFile(getBrandKitPath(), "utf-8");
    return { ...DEFAULT_BRAND_KIT, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_BRAND_KIT };
  }
}

export async function saveBrandKit(kit: Partial<BrandKit>): Promise<BrandKit> {
  const current = await loadBrandKit();
  const updated = { ...current, ...kit };
  await fs.writeFile(getBrandKitPath(), JSON.stringify(updated, null, 2), "utf-8");
  return updated;
}

export async function resetBrandKit(): Promise<BrandKit> {
  await fs.writeFile(getBrandKitPath(), JSON.stringify(DEFAULT_BRAND_KIT, null, 2), "utf-8");
  return { ...DEFAULT_BRAND_KIT };
}

/**
 * Returns CSS variables string for injecting brand colors into the renderer.
 */
export function brandKitToCSSVars(kit: BrandKit): string {
  return `
    --brand-primary: ${kit.primaryColor};
    --brand-secondary: ${kit.secondaryColor};
    --brand-bg: ${kit.backgroundColor};
    --brand-font: ${kit.fontFamily}, sans-serif;
  `.trim();
}
