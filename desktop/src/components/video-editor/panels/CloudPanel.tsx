// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// New file: cloud sync / upload panel

import { useState, useEffect } from "react";
import {
  getUser,
  cloudUploadRecording,
  cloudCreateShareLink,
  isLoggedIn,
} from "../../../lib/cloudSync";

interface CloudPanelProps {
  videoFilePath?: string;
  videoTitle?: string;
  videoDurationMs?: number;
  aspectRatio?: string;
  onRecordingIdReady?: (id: string) => void;
}

type UploadState = "idle" | "uploading" | "processing" | "ready" | "error";

export function CloudPanel({
  videoFilePath,
  videoTitle = "Untitled Recording",
  videoDurationMs = 0,
  aspectRatio = "16:9",
  onRecordingIdReady,
}: CloudPanelProps) {
  const [uploadState, setUploadState] = useState<UploadState>("idle");
  const [progress, setProgress] = useState(0);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [embedCode, setEmbedCode] = useState<string | null>(null);
  const [ctaUrl, setCtaUrl] = useState("");
  const [ctaText, setCtaText] = useState("Book a Demo");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const user = getUser();
  const loggedIn = isLoggedIn();

  // Listen for upload progress from main process
  useEffect(() => {
    const unsubscribe = (window as any).electronAPI?.onUploadProgress?.((p: any) => {
      if (p.status === "uploading") {
        setUploadState("uploading");
        setProgress(Math.round((p.bytesUploaded / p.totalBytes) * 100));
      } else if (p.status === "processing") {
        setUploadState("processing");
        setProgress(100);
      } else if (p.status === "ready") {
        setUploadState("ready");
        if (p.recordingId) {
          setRecordingId(p.recordingId);
          onRecordingIdReady?.(p.recordingId);
        }
        if (p.shareUrl) setShareUrl(p.shareUrl);
      } else if (p.status === "failed") {
        setUploadState("error");
        setError(p.errorMessage ?? "Upload failed");
      }
    });
    return () => unsubscribe?.();
  }, []);

  async function handleUpload() {
    if (!videoFilePath || !loggedIn) return;
    setError(null);
    setUploadState("uploading");
    setProgress(0);

    try {
      const result = await cloudUploadRecording(videoFilePath, {
        title: videoTitle,
        duration: videoDurationMs,
        aspectRatio,
      });
      setRecordingId(result.recordingId);
      setShareUrl(result.shareUrl ?? null);
      setUploadState("ready");
      onRecordingIdReady?.(result.recordingId);
    } catch (e) {
      setError(String(e));
      setUploadState("error");
    }
  }

  async function handleCreateShareLink() {
    if (!recordingId) return;
    try {
      const result = await cloudCreateShareLink(recordingId, {
        ctaUrl: ctaUrl || undefined,
        ctaText: ctaText || undefined,
      });
      setShareUrl(result.shareUrl);
      setEmbedCode(result.embedCode);
    } catch (e) {
      setError(String(e));
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (!loggedIn) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <p className="text-sm text-foreground/60">
          Sign in to upload, share, and enable AI enhancements.
        </p>
        <button
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          onClick={() => (window as any).electronAPI?.openLogin?.()}
        >
          Sign in
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      {/* User info */}
      <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
        <div>
          <p className="font-medium">{user?.name ?? user?.email}</p>
          <p className="text-xs capitalize text-indigo-400">{user?.plan ?? "free"} plan</p>
        </div>
        <button
          className="text-xs text-foreground/50 hover:text-foreground"
          onClick={() => (window as any).electronAPI?.openDashboard?.()}
        >
          Dashboard ↗
        </button>
      </div>

      {/* Upload state */}
      {uploadState === "idle" && (
        <button
          className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          onClick={handleUpload}
          disabled={!videoFilePath}
        >
          ☁️ Upload & Enhance with AI
        </button>
      )}

      {(uploadState === "uploading" || uploadState === "processing") && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground/60">
              {uploadState === "uploading" ? `Uploading… ${progress}%` : "AI processing…"}
            </span>
            <span className="text-indigo-400">{uploadState === "processing" ? "⚡" : `${progress}%`}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10">
            <div
              className="h-1.5 rounded-full bg-indigo-500 transition-all"
              style={{ width: uploadState === "processing" ? "100%" : `${progress}%` }}
            />
          </div>
          {uploadState === "processing" && (
            <p className="text-xs text-foreground/50">
              Detecting clicks, generating captions, preparing script…
            </p>
          )}
        </div>
      )}

      {uploadState === "error" && (
        <div className="flex flex-col gap-2">
          <div className="rounded-md bg-red-900/30 px-3 py-2 text-xs text-red-400">{error}</div>
          <button
            className="w-full rounded-lg border border-white/10 px-4 py-2 text-xs hover:bg-white/5"
            onClick={handleUpload}
          >
            Retry Upload
          </button>
        </div>
      )}

      {uploadState === "ready" && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-md bg-green-900/30 px-3 py-2 text-xs text-green-400">
            <span>✓</span>
            <span>Recording ready — AI enhancements complete</span>
          </div>

          {/* Share link section */}
          {shareUrl ? (
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 truncate rounded-md bg-white/5 px-3 py-1.5 text-xs text-foreground/80"
                />
                <button
                  className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-500"
                  onClick={() => copyToClipboard(shareUrl)}
                >
                  {copied ? "✓" : "Copy"}
                </button>
              </div>
              {embedCode && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-foreground/50 hover:text-foreground">
                    Embed code
                  </summary>
                  <textarea
                    readOnly
                    value={embedCode}
                    rows={3}
                    className="mt-1 w-full rounded-md bg-white/5 px-2 py-1 font-mono text-xs text-foreground/70"
                    onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                  />
                </details>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 rounded-lg bg-white/5 p-3">
              <p className="text-xs font-medium">Create share link</p>
              <input
                placeholder="CTA URL (optional, e.g. https://cal.com/you)"
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                className="w-full rounded-md bg-black/30 px-3 py-1.5 text-xs text-foreground/80 placeholder:text-foreground/40"
              />
              <input
                placeholder="CTA button text"
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                className="w-full rounded-md bg-black/30 px-3 py-1.5 text-xs text-foreground/80 placeholder:text-foreground/40"
              />
              <button
                className="w-full rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                onClick={handleCreateShareLink}
              >
                Generate Share Link
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
