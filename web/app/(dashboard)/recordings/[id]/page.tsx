// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { recordings as recordingsApi, ai as aiApi, share as shareApi, analytics as analyticsApi } from "../../../../lib/api";
import type { Recording } from "../../../../lib/api";
import { AIResultsPanel } from "../../../../components/AIResultsPanel";

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function StatusBadge({ status }: { status: string }) {
  const cls = {
    ready: "bg-green-900/40 text-green-400",
    processing: "bg-yellow-900/40 text-yellow-400",
    failed: "bg-red-900/40 text-red-400",
    uploading: "bg-blue-900/40 text-blue-400",
  }[status] ?? "bg-white/10 text-white/50";
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${cls}`}>
      {status}
    </span>
  );
}

export default function RecordingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [embedCode, setEmbedCode] = useState<string | null>(null);
  const [stats, setStats] = useState<{ total_views: number; cta_clicks: number; completion_rate: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = localStorage.getItem("pixelrec_token");
    setToken(t);
    if (!t || !id) return;

    // Fetch single recording directly
    const fetchRecording = async () => {
      try {
        const rec = await recordingsApi.get(t, id);
        setRecording(rec);
        setLoading(false);
        if (rec.share_url) setShareUrl(rec.share_url);
        // Poll if still processing
        if (rec.status === "processing" || rec.status === "uploading") {
          setTimeout(poll, 3000);
        }
      } catch {
        router.push("/recordings");
      }
    };

    const poll = async () => {
      const status = await recordingsApi.getStatus(t, id);
      setRecording((prev) =>
        prev
          ? { ...prev, status: status.status as any, thumbnail_url: status.thumbnail_url, share_url: status.share_url, ai_metadata: status.ai_metadata }
          : null,
      );
      if (status.status === "processing" || status.status === "uploading") {
        setTimeout(poll, 3000);
      }
    };

    fetchRecording();
    analyticsApi.recording(t, id).then(setStats).catch(() => {});
  }, [id, router]);

  async function createShareLink() {
    if (!token || !id) return;
    const result = await shareApi.create(token, id, { cta_text: "Book a Demo" });
    setShareUrl(result.share_url);
    setEmbedCode(result.embed_code);
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-indigo-500" />
      </div>
    );
  }

  if (!recording) return null;

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <button
            onClick={() => router.back()}
            className="mb-2 text-sm text-white/40 hover:text-white"
          >
            ← Back
          </button>
          <h1 className="text-xl font-bold">{recording.ai_metadata?.suggested_title ?? recording.title}</h1>
          <div className="mt-1.5 flex items-center gap-3 text-sm text-white/40">
            <StatusBadge status={recording.status} />
            <span>{formatMs(recording.duration_ms)}</span>
            <span>{recording.aspect_ratio}</span>
            <span>{new Date(recording.created_at).toLocaleDateString()}</span>
          </div>
        </div>

        {recording.status === "ready" && !shareUrl && (
          <button
            onClick={createShareLink}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Create Share Link
          </button>
        )}
      </div>

      <div className="grid grid-cols-5 gap-6">
        {/* Video + Share */}
        <div className="col-span-3 flex flex-col gap-4">
          {/* Video player */}
          <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-black">
            {recording.thumbnail_url && recording.status !== "ready" ? (
              <div className="relative">
                <img
                  src={recording.thumbnail_url}
                  alt={recording.title}
                  className="w-full opacity-60"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-white" />
                  <span className="ml-3 text-sm text-white/70">Processing…</span>
                </div>
              </div>
            ) : (
              <video
                controls
                poster={recording.thumbnail_url}
                className="w-full"
                src={`${process.env.NEXT_PUBLIC_API_URL}/recordings/${recording.id}/stream`}
              />
            )}
          </div>

          {/* Share link */}
          {shareUrl && (
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4">
              <p className="mb-3 text-sm font-medium">Share link</p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 truncate rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-white/70"
                />
                <button
                  onClick={() => copy(shareUrl)}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
                >
                  {copied ? "✓" : "Copy"}
                </button>
              </div>
              {embedCode && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs text-white/40 hover:text-white/60">
                    Embed code
                  </summary>
                  <textarea
                    readOnly
                    rows={3}
                    value={embedCode}
                    className="mt-2 w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs text-white/60"
                    onClick={(e) => (e.target as HTMLTextAreaElement).select()}
                  />
                </details>
              )}
            </div>
          )}

          {/* Analytics */}
          {stats && (
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Views", value: stats.total_views },
                { label: "CTA Clicks", value: stats.cta_clicks },
                { label: "Completion", value: `${stats.completion_rate}%` },
              ].map((s) => (
                <div key={s.label} className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-4 text-center">
                  <p className="text-2xl font-bold">{s.value}</p>
                  <p className="mt-0.5 text-xs text-white/40">{s.label}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* AI Panel */}
        <div className="col-span-2">
          <AIResultsPanel recording={recording} token={token!} />
        </div>
      </div>
    </div>
  );
}
