// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: cloud upload / sync IPC handlers

import fs from "node:fs/promises";
import path from "node:path";
import { createReadStream, statSync } from "node:fs";
import { ipcMain } from "electron";
import type { BrowserWindow } from "electron";

const API_URL = process.env.PIXELREC_API_URL ?? "http://localhost:8000";
const API_KEY = process.env.PIXELREC_API_KEY ?? "";

export interface UploadProgress {
  recordingId: string;
  bytesUploaded: number;
  totalBytes: number;
  status: "uploading" | "processing" | "ready" | "failed";
  shareUrl?: string;
  errorMessage?: string;
}

// ── helpers ──────────────────────────────────────────────────────────────────

async function getAuthHeaders(userToken: string): Promise<Record<string, string>> {
  return {
    Authorization: `Bearer ${userToken}`,
    "X-Desktop-Key": API_KEY,
    "Content-Type": "application/json",
  };
}

async function requestPresignedUpload(
  filePath: string,
  metadata: Record<string, unknown>,
  userToken: string,
): Promise<{ uploadUrl: string; recordingId: string; fields: Record<string, string> }> {
  const stats = statSync(filePath);
  const res = await fetch(`${API_URL}/recordings/presign`, {
    method: "POST",
    headers: await getAuthHeaders(userToken),
    body: JSON.stringify({
      filename: path.basename(filePath),
      file_size: stats.size,
      content_type: "video/mp4",
      metadata,
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Presign failed: ${res.status} ${err}`);
  }
  return res.json();
}

async function uploadToPresignedUrl(
  uploadUrl: string,
  fields: Record<string, string>,
  filePath: string,
  onProgress: (bytes: number) => void,
): Promise<void> {
  const fileBuffer = await fs.readFile(filePath);
  const stats = statSync(filePath);

  // Use multipart/form-data for S3/R2 presigned POST
  // Node 18+ (Electron 28+) ships native FormData + Blob
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  const blob = new Blob([fileBuffer], { type: "video/mp4" });
  form.append("file", blob, path.basename(filePath));

  const res = await fetch(uploadUrl, { method: "POST", body: form });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`S3/R2 upload failed: ${res.status} ${text.slice(0, 200)}`);
  }
  onProgress(stats.size);
}

async function confirmUpload(
  recordingId: string,
  userToken: string,
): Promise<void> {
  const res = await fetch(`${API_URL}/recordings/${recordingId}/confirm`, {
    method: "POST",
    headers: await getAuthHeaders(userToken),
  });
  if (!res.ok) throw new Error(`Confirm failed: ${res.status}`);
}

async function pollJobStatus(
  recordingId: string,
  userToken: string,
  maxAttempts = 120,
): Promise<{ status: string; shareUrl?: string }> {
  for (let i = 0; i < maxAttempts; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const res = await fetch(`${API_URL}/recordings/${recordingId}/status`, {
      headers: await getAuthHeaders(userToken),
    });
    if (!res.ok) continue;
    const data = await res.json();
    if (data.status === "ready" || data.status === "failed") return data;
  }
  throw new Error("Timed out waiting for processing");
}

// ── IPC handlers ─────────────────────────────────────────────────────────────

export function registerCloudSyncHandlers(mainWindow: BrowserWindow | null) {
  /**
   * pixelrec:upload-recording
   * Uploads a finished recording to PixelRec cloud, triggers AI enhancement,
   * and emits progress events back to the renderer.
   *
   * Args: { filePath, userToken, metadata: { title, duration, aspectRatio } }
   * Returns: { recordingId, shareUrl }
   */
  ipcMain.handle(
    "pixelrec:upload-recording",
    async (
      _event,
      {
        filePath,
        userToken,
        metadata,
      }: {
        filePath: string;
        userToken: string;
        metadata: { title: string; duration: number; aspectRatio: string };
      },
    ) => {
      const emit = (progress: UploadProgress) => {
        mainWindow?.webContents.send("pixelrec:upload-progress", progress);
      };

      try {
        // 1. Get presigned URL
        const { uploadUrl, recordingId, fields } = await requestPresignedUpload(
          filePath,
          metadata,
          userToken,
        );

        emit({ recordingId, bytesUploaded: 0, totalBytes: statSync(filePath).size, status: "uploading" });

        // 2. Upload file
        const totalBytes = statSync(filePath).size;
        await uploadToPresignedUrl(uploadUrl, fields, filePath, (bytes) => {
          emit({ recordingId, bytesUploaded: bytes, totalBytes, status: "uploading" });
        });

        // 3. Confirm upload → kicks off AI worker
        await confirmUpload(recordingId, userToken);
        emit({ recordingId, bytesUploaded: totalBytes, totalBytes, status: "processing" });

        // 4. Poll until AI processing done
        const result = await pollJobStatus(recordingId, userToken);
        if (result.status === "failed") {
          emit({ recordingId, bytesUploaded: totalBytes, totalBytes, status: "failed", errorMessage: "AI processing failed" });
          return { error: "Processing failed" };
        }

        emit({ recordingId, bytesUploaded: totalBytes, totalBytes, status: "ready", shareUrl: result.shareUrl });
        return { recordingId, shareUrl: result.shareUrl };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        emit({ recordingId: "", bytesUploaded: 0, totalBytes: 0, status: "failed", errorMessage: msg });
        return { error: msg };
      }
    },
  );

  /**
   * pixelrec:get-recordings
   * Fetches the user's recording library from the backend.
   */
  ipcMain.handle(
    "pixelrec:get-recordings",
    async (_event, { userToken }: { userToken: string }) => {
      try {
        const res = await fetch(`${API_URL}/recordings`, {
          headers: await getAuthHeaders(userToken),
        });
        if (!res.ok) return { error: `API error: ${res.status}` };
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:auth-login
   * Exchanges email/password for a JWT token.
   */
  ipcMain.handle(
    "pixelrec:auth-login",
    async (_event, { email, password }: { email: string; password: string }) => {
      try {
        const res = await fetch(`${API_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        if (!res.ok) return { error: "Invalid credentials" };
        return res.json();
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  /**
   * pixelrec:create-share-link
   * Creates a shareable public link for a recording.
   */
  ipcMain.handle(
    "pixelrec:create-share-link",
    async (
      _event,
      {
        recordingId,
        userToken,
        ctaUrl,
        ctaText,
      }: { recordingId: string; userToken: string; ctaUrl?: string; ctaText?: string },
    ) => {
      try {
        const res = await fetch(`${API_URL}/share`, {
          method: "POST",
          headers: await getAuthHeaders(userToken),
          body: JSON.stringify({ recording_id: recordingId, cta_url: ctaUrl, cta_text: ctaText }),
        });
        if (!res.ok) return { error: `API error: ${res.status}` };
        const data = await res.json();
        const appUrl = process.env.PIXELREC_APP_URL ?? "https://app.pixelrec.io";
        return { shareUrl: `${appUrl}/share/${data.token}`, embedCode: data.embed_code };
      } catch (err) {
        return { error: err instanceof Error ? err.message : String(err) };
      }
    },
  );

  // ── Brand Kit ──────────────────────────────────────────────────────────────

  ipcMain.handle("pixelrec:load-brand-kit", async () => {
    const { loadBrandKit } = await import("./brandKitMain");
    return loadBrandKit();
  });

  ipcMain.handle("pixelrec:save-brand-kit", async (_event, kit: unknown) => {
    const { saveBrandKit } = await import("./brandKitMain");
    return saveBrandKit(kit as any);
  });

  // ── Social Preset Export ───────────────────────────────────────────────────

  ipcMain.handle(
    "pixelrec:export-social-preset",
    async (
      _event,
      args: { videoPath: string; presetId: string; width: number; height: number; fps: number; videoBitrate: string },
    ) => {
      const { presetToFFmpegArgs, getPresetById } = await import("../../../src/lib/exportPresets");
      const preset = getPresetById(args.presetId);
      if (!preset) return { error: `Unknown preset: ${args.presetId}` };

      const { dialog } = require("electron");
      const saveResult = await dialog.showSaveDialog({
        title: `Export for ${preset.label}`,
        defaultPath: `export-${preset.id}.mp4`,
        filters: [{ name: "Video", extensions: ["mp4"] }],
      });
      if (saveResult.canceled || !saveResult.filePath) return { canceled: true };

      const ffmpegPath = getFfmpegBinaryPath();
      const extraArgs = presetToFFmpegArgs(preset);

      const { spawn } = require("child_process");
      return new Promise((resolve) => {
        const proc = spawn(ffmpegPath, [
          "-y", "-i", args.videoPath,
          ...extraArgs,
          saveResult.filePath!,
        ]);
        let stderr = "";
        proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });
        proc.on("close", (code: number) => {
          if (code === 0) resolve({ outputPath: saveResult.filePath });
          else resolve({ error: `FFmpeg exited ${code}: ${stderr.slice(-300)}` });
        });
      });
    },
  );

  // ── Navigation ─────────────────────────────────────────────────────────────

  ipcMain.on("pixelrec:open-login", () => {
    const appUrl = process.env.PIXELREC_APP_URL ?? "https://app.pixelrec.io";
    require("electron").shell.openExternal(`${appUrl}/login`);
  });

  ipcMain.on("pixelrec:open-dashboard", () => {
    const appUrl = process.env.PIXELREC_APP_URL ?? "https://app.pixelrec.io";
    require("electron").shell.openExternal(appUrl);
  });
}
