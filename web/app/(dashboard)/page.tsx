// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { recordings as recordingsApi, analytics } from "../../lib/api";
import type { Recording } from "../../lib/api";
import { RecordingCard } from "../../components/RecordingCard";

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-5">
      <p className="text-sm text-white/40">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-white/30">{sub}</p>}
    </div>
  );
}

function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export default function DashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [recentRecs, setRecentRecs] = useState<Recording[]>([]);
  const [stats, setStats] = useState({ total_recordings: 0, total_views: 0, total_duration_ms: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = localStorage.getItem("pixelrec_token");
    setToken(t);
    if (!t) return;

    Promise.all([
      recordingsApi.list(t, { limit: 6 }),
      analytics.overview(t),
    ])
      .then(([recs, ov]) => {
        setRecentRecs(recs);
        setStats(ov);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-white/40">
          Welcome back. Here's what's happening with your recordings.
        </p>
      </div>

      {/* Stats */}
      <div className="mb-8 grid grid-cols-3 gap-4">
        <StatCard
          label="Total Recordings"
          value={String(stats.total_recordings)}
          sub="All time"
        />
        <StatCard
          label="Total Views"
          value={stats.total_views.toLocaleString()}
          sub="Across all share links"
        />
        <StatCard
          label="Total Duration"
          value={formatDuration(stats.total_duration_ms)}
          sub="Content recorded"
        />
      </div>

      {/* Download Desktop App CTA */}
      <div className="mb-8 flex items-center justify-between rounded-xl border border-indigo-500/20 bg-indigo-600/10 px-6 py-4">
        <div>
          <p className="font-medium">Record with the PixelRec desktop app</p>
          <p className="text-sm text-white/50">
            Built on Recordly — local-first recording with one-click cloud sync
          </p>
        </div>
        <a
          href="https://github.com/HectorTa1989/PixelRec/releases/latest"
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Download App ↓
        </a>
      </div>

      {/* Recent recordings */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold">Recent Recordings</h2>
        <Link href="/recordings" className="text-sm text-indigo-400 hover:text-indigo-300">
          View all →
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-48 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      ) : recentRecs.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-white/10 py-16 text-center">
          <p className="text-4xl">⏺</p>
          <p className="font-medium">No recordings yet</p>
          <p className="text-sm text-white/40">Download the desktop app to start recording</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {recentRecs.map((rec) => (
            <RecordingCard key={rec.id} recording={rec} token={token!} />
          ))}
        </div>
      )}
    </div>
  );
}
