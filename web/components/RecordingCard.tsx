// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import Link from "next/link";
import { useState } from "react";
import type { Recording } from "../lib/api";

interface Props {
  recording: Recording;
  token: string;
  onDelete?: (id: string) => void;
}

function StatusDot({ status }: { status: string }) {
  const cls = {
    ready: "bg-green-500",
    processing: "bg-yellow-500 animate-pulse",
    uploading: "bg-blue-500 animate-pulse",
    failed: "bg-red-500",
  }[status] ?? "bg-white/20";
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${cls}`} />;
}

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function RecordingCard({ recording, token, onDelete }: Props) {
  const [copying, setCopying] = useState(false);

  async function copyShareUrl(e: React.MouseEvent) {
    e.preventDefault();
    if (!recording.share_url) return;
    await navigator.clipboard.writeText(recording.share_url);
    setCopying(true);
    setTimeout(() => setCopying(false), 1500);
  }

  return (
    <Link
      href={`/recordings/${recording.id}`}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-white/[0.03] transition-all hover:border-white/[0.12] hover:bg-white/[0.06]"
    >
      {/* Thumbnail */}
      <div className="relative aspect-video overflow-hidden bg-black/40">
        {recording.thumbnail_url ? (
          <img
            src={recording.thumbnail_url}
            alt={recording.title}
            className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-4xl text-white/10">
            {recording.status === "processing" ? (
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white/60" />
            ) : "⏺"}
          </div>
        )}

        {/* Duration badge */}
        <div className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs tabular-nums text-white/80">
          {formatMs(recording.duration_ms)}
        </div>

        {/* Status dot */}
        <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-md bg-black/70 px-2 py-0.5 text-xs text-white/60">
          <StatusDot status={recording.status} />
          {recording.status}
        </div>
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col p-3">
        <p className="line-clamp-1 text-sm font-medium text-white/90">
          {recording.ai_metadata?.suggested_title ?? recording.title}
        </p>
        <p className="mt-0.5 text-xs text-white/40">
          {new Date(recording.created_at).toLocaleDateString()} · {recording.aspect_ratio}
        </p>

        {/* Actions */}
        {recording.share_url && (
          <button
            onClick={copyShareUrl}
            className="mt-2 w-full rounded-md border border-white/10 py-1 text-xs text-white/40 transition-colors hover:border-white/20 hover:text-white/70"
          >
            {copying ? "✓ Copied" : "Copy share link"}
          </button>
        )}
      </div>
    </Link>
  );
}
