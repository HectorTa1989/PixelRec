// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useState } from "react";
import { recordings as recordingsApi } from "../../../lib/api";
import type { Recording } from "../../../lib/api";
import { RecordingCard } from "../../../components/RecordingCard";

const STATUS_FILTERS = ["all", "ready", "processing", "failed"] as const;
type StatusFilter = typeof STATUS_FILTERS[number];

export default function RecordingsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [allRecs, setAllRecs] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  useEffect(() => {
    const t = localStorage.getItem("pixelrec_token");
    setToken(t);
    if (!t) return;
    recordingsApi.list(t, { limit: 100 })
      .then(setAllRecs)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  function handleDelete(id: string) {
    if (!token) return;
    recordingsApi.delete(token, id).catch(console.error);
    setAllRecs((prev) => prev.filter((r) => r.id !== id));
  }

  const filtered = allRecs.filter((r) => {
    const matchesSearch =
      !search ||
      r.title.toLowerCase().includes(search.toLowerCase()) ||
      r.ai_metadata?.suggested_title?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || r.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Recordings</h1>
          <p className="mt-0.5 text-sm text-white/40">{allRecs.length} total recordings</p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex gap-3">
        <input
          type="search"
          placeholder="Search recordings…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm placeholder:text-white/30 focus:border-indigo-500 focus:outline-none"
        />
        <div className="flex gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`rounded-lg px-3 py-2 text-sm capitalize transition-colors ${
                statusFilter === f
                  ? "bg-indigo-600 text-white"
                  : "border border-white/10 text-white/50 hover:border-white/20 hover:text-white"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-xl bg-white/5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-white/10 py-20 text-center">
          <p className="text-4xl">🔍</p>
          <p className="font-medium">
            {allRecs.length === 0 ? "No recordings yet" : "No recordings match your filters"}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((rec) => (
            <RecordingCard
              key={rec.id}
              recording={rec}
              token={token!}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
