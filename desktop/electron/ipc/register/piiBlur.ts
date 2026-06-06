// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: local FFmpeg PII blur before cloud upload

import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { ipcMain, app } from "electron";

export interface BlurRegion {
  x: number;       // 0–1 normalized
  y: number;
  width: number;
  height: number;
  label?: string;  // "email", "password", "credit_card", etc.
}

/**
 * Applies FFmpeg boxblur to a list of normalized regions in a video file.
 * Returns the path to the blurred output file in the app temp directory.
 *
 * Uses FFmpeg's crop + boxblur + overlay filter chain.
 * Each region: [i][v] crop=w:h:x:y, boxblur=20:1 [blurN]; [v][blurN] overlay=x:y
 */
async function applyPIIBlur(
  inputPath: string,
  regions: BlurRegion[],
  ffmpegPath: string,
): Promise<string> {
  const outputDir = path.join(app.getPath("temp"), "pixelrec-pii");
  await fs.mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `blurred_${Date.now()}.mp4`);

  if (regions.length === 0) {
    // No blur regions — just copy
    await fs.copyFile(inputPath, outputPath);
    return outputPath;
  }

  // Build filter_complex for each region
  // We need the actual video dimensions first via ffprobe (simplified: use 1920x1080 default)
  // In production you'd run ffprobe to get actual dims
  const W = "iw";
  const H = "ih";

  let filterParts: string[] = [];
  let lastLabel = "[v0]";

  // Initial input labeling
  filterParts.push(`[0:v]null${lastLabel}`);

  for (let i = 0; i < regions.length; i++) {
    const r = regions[i];
    const x = `(${r.x}*${W})`;
    const y = `(${r.y}*${H})`;
    const w = `(${r.width}*${W})`;
    const h = `(${r.height}*${H})`;
    const blurLabel = `[blur${i}]`;
    const newLabel = `[v${i + 1}]`;

    // Extract region, blur it
    filterParts.push(`${lastLabel}crop=${w}:${h}:${x}:${y},boxblur=20:1${blurLabel}`);
    // Overlay blurred region back
    filterParts.push(`${lastLabel}${blurLabel}overlay=${x}:${y}${newLabel}`);
    lastLabel = newLabel;
  }

  // Remove the trailing label brackets and close it
  const filterComplex = filterParts.join(";");
  const finalLabel = lastLabel.replace(/^\[|\]$/g, "");

  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-i", inputPath,
      "-filter_complex", filterComplex,
      "-map", `[${finalLabel}]`,
      "-map", "0:a?",
      "-c:v", "libx264",
      "-preset", "fast",
      "-crf", "18",
      "-c:a", "copy",
      outputPath,
    ];

    const proc = spawn(ffmpegPath, args);
    let stderr = "";
    proc.stderr.on("data", (d) => { stderr += d.toString(); });
    proc.on("close", (code) => {
      if (code === 0) resolve(outputPath);
      else reject(new Error(`FFmpeg PII blur failed (code ${code}): ${stderr.slice(-500)}`));
    });
  });
}

export function registerPIIBlurHandlers(getFfmpegPath: () => string) {
  /**
   * pixelrec:apply-pii-blur
   * Applies boxblur to specified regions in a video before upload.
   * All processing is local — no data leaves the machine until the user explicitly uploads.
   *
   * Args: { inputPath, regions: BlurRegion[] }
   * Returns: { outputPath } | { error }
   */
  ipcMain.handle(
    "pixelrec:apply-pii-blur",
    async (
      _event,
      { inputPath, regions }: { inputPath: string; regions: BlurRegion[] },
    ) => {
      try {
        const ffmpegPath = getFfmpegPath();
        const outputPath = await applyPIIBlur(inputPath, regions, ffmpegPath);
        return { outputPath };
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:cleanup-blurred-file
   * Deletes the temp blurred file after upload is complete.
   */
  ipcMain.handle(
    "pixelrec:cleanup-blurred-file",
    async (_event, { filePath }: { filePath: string }) => {
      try {
        await fs.unlink(filePath);
        return { ok: true };
      } catch {
        return { ok: false };
      }
    },
  );
}
