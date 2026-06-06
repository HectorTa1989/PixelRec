// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: cloud sync client (renderer side, uses window.electronAPI)

export interface CloudUser {
  id: string;
  email: string;
  name: string;
  plan: "free" | "creator" | "teams" | "sales" | "enterprise";
  token: string;
}

export interface CloudRecording {
  id: string;
  title: string;
  status: "uploading" | "processing" | "ready" | "failed";
  duration_ms: number;
  aspect_ratio: string;
  thumbnail_url?: string;
  share_url?: string;
  created_at: string;
}

// Persists the auth token in localStorage (renderer process)
const TOKEN_KEY = "pixelrec_token";
const USER_KEY = "pixelrec_user";

export function saveSession(user: CloudUser): void {
  localStorage.setItem(TOKEN_KEY, user.token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): CloudUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CloudUser;
  } catch {
    return null;
  }
}

export function isLoggedIn(): boolean {
  return !!getToken();
}

// ── IPC wrappers (calls electron main process) ────────────────────────────────

declare global {
  interface Window {
    electronAPI?: {
      // Existing Recordly IPC
      [key: string]: unknown;
      // PixelRec extensions
      uploadRecording?: (args: {
        filePath: string;
        userToken: string;
        metadata: { title: string; duration: number; aspectRatio: string };
      }) => Promise<{ recordingId?: string; shareUrl?: string; error?: string }>;
      getRecordings?: (args: { userToken: string }) => Promise<CloudRecording[] | { error: string }>;
      authLogin?: (args: { email: string; password: string }) => Promise<{ access_token?: string; user?: CloudUser; error?: string }>;
      createShareLink?: (args: { recordingId: string; userToken: string; ctaUrl?: string; ctaText?: string }) => Promise<{ shareUrl?: string; embedCode?: string; error?: string }>;
      aiGetResults?: (args: { recordingId: string; userToken: string }) => Promise<unknown>;
      aiGenerateScript?: (args: { recordingId: string; userToken: string; context?: string }) => Promise<{ script?: string; error?: string }>;
      onUploadProgress?: (callback: (progress: unknown) => void) => () => void;
    };
  }
}

export async function cloudLogin(email: string, password: string): Promise<CloudUser> {
  const result = await window.electronAPI?.authLogin?.({ email, password });
  if (!result || result.error || !result.access_token || !result.user) {
    throw new Error(result?.error ?? "Login failed");
  }
  const user: CloudUser = { ...result.user, token: result.access_token };
  saveSession(user);
  return user;
}

export async function cloudUploadRecording(
  filePath: string,
  metadata: { title: string; duration: number; aspectRatio: string },
): Promise<{ recordingId: string; shareUrl?: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");

  const result = await window.electronAPI?.uploadRecording?.({
    filePath,
    userToken: token,
    metadata,
  });

  if (!result || result.error) throw new Error(result?.error ?? "Upload failed");
  return { recordingId: result.recordingId!, shareUrl: result.shareUrl };
}

export async function cloudGetRecordings(): Promise<CloudRecording[]> {
  const token = getToken();
  if (!token) return [];

  const result = await window.electronAPI?.getRecordings?.({ userToken: token });
  if (!result || "error" in result) return [];
  return result as CloudRecording[];
}

export async function cloudCreateShareLink(
  recordingId: string,
  options?: { ctaUrl?: string; ctaText?: string },
): Promise<{ shareUrl: string; embedCode: string }> {
  const token = getToken();
  if (!token) throw new Error("Not logged in");

  const result = await window.electronAPI?.createShareLink?.({
    recordingId,
    userToken: token,
    ...options,
  });

  if (!result || result.error || !result.shareUrl) {
    throw new Error(result?.error ?? "Share link creation failed");
  }
  return { shareUrl: result.shareUrl, embedCode: result.embedCode ?? "" };
}
