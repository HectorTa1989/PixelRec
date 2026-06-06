// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useState } from "react";
import type { Recording } from "../lib/api";
import { ai as aiApi } from "../lib/api";
import { canUseFeature, type Plan } from "../lib/polar";

interface Props {
  recording: Recording;
  token: string;
}

export function AIResultsPanel({ recording, token }: Props) {
  const [tab, setTab] = useState<"script" | "captions" | "clicks">("script");
  const [scriptLoading, setScriptLoading] = useState(false);
  const [script, setScript] = useState(recording.ai_metadata?.script ?? "");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get plan from localStorage (client-side)
  const userRaw = typeof window !== "undefined" ? localStorage.getItem("pixelrec_user") : null;
  const userPlan: Plan = userRaw ? JSON.parse(userRaw).plan : "free";

  const captions = recording.ai_metadata?.captions ?? [];
  const clickMoments = recording.ai_metadata?.click_moments ?? [];
  const hasScript = canUseFeature(userPlan, "script");

  async function generateScript() {
    setScriptLoading(true);
    setError(null);
    try {
      const res = await aiApi.generateScript(token, recording.id);
      setScript(res.script);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setScriptLoading(false);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function formatMs(ms: number): string {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  const tabs = [
    { id: "script" as const, label: "Script", icon: "✍️", count: script ? 1 : 0 },
    { id: "captions" as const, label: "Captions", icon: "💬", count: captions.length },
    { id: "clicks" as const, label: "Click Moments", icon: "🖱️", count: clickMoments.length },
  ];

  return (
    <div className="flex flex-col rounded-xl border border-white/[0.06] bg-white/[0.03]">
      {/* Tabs */}
      <div className="flex border-b border-white/[0.06] p-2 gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
              tab === t.id
                ? "bg-indigo-600/20 text-indigo-300"
                : "text-white/40 hover:bg-white/5 hover:text-white/70"
            }`}
          >
            {t.icon} {t.label}
            {t.count > 0 && (
              <span className="ml-1 text-[10px] text-white/30">({t.count})</span>
            )}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {error && (
          <div className="mb-3 rounded-lg bg-red-900/30 px-3 py-2 text-xs text-red-400">{error}</div>
        )}

        {/* Script tab */}
        {tab === "script" && (
          <div className="flex flex-col gap-3">
            {!hasScript ? (
              <div className="rounded-lg border border-dashed border-white/10 p-4 text-center">
                <p className="text-sm font-medium">AI Script Generation</p>
                <p className="mt-1 text-xs text-white/40">Requires Creator plan or above</p>
                <a
                  href="/billing"
                  className="mt-3 inline-block rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  Upgrade →
                </a>
              </div>
            ) : script ? (
              <>
                <div className="max-h-72 overflow-y-auto rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-white/80">
                  {script}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => copy(script)}
                    className="flex-1 rounded-lg border border-white/10 py-1.5 text-xs hover:bg-white/5"
                  >
                    {copied ? "✓ Copied" : "Copy script"}
                  </button>
                  <button
                    onClick={generateScript}
                    disabled={scriptLoading}
                    className="flex-1 rounded-lg border border-white/10 py-1.5 text-xs hover:bg-white/5 disabled:opacity-50"
                  >
                    {scriptLoading ? "Generating…" : "Regenerate"}
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={generateScript}
                disabled={scriptLoading || recording.status !== "ready"}
                className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {scriptLoading ? "Generating script…" : "Generate AI Script"}
              </button>
            )}
            <p className="text-[10px] text-white/20">Powered by Groq llama-3.1-70b (free)</p>
          </div>
        )}

        {/* Captions tab */}
        {tab === "captions" && (
          <div className="flex flex-col gap-1">
            {captions.length === 0 ? (
              <p className="text-center text-xs text-white/40">No captions generated yet</p>
            ) : (
              captions.map((c, i) => (
                <div key={i} className="flex gap-3 rounded-lg px-2 py-1.5 text-xs hover:bg-white/5">
                  <span className="w-10 flex-shrink-0 tabular-nums text-white/30">
                    {formatMs(c.start_ms)}
                  </span>
                  <span className="text-white/70">{c.text}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Click moments tab */}
        {tab === "clicks" && (
          <div className="flex flex-col gap-1">
            {clickMoments.length === 0 ? (
              <p className="text-center text-xs text-white/40">
                No click moments detected. Recording may still be processing.
              </p>
            ) : (
              <>
                <p className="mb-2 text-xs text-white/40">
                  {clickMoments.length} significant interactions detected
                </p>
                {clickMoments.map((cm, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-xs">
                    <span className="w-10 flex-shrink-0 tabular-nums text-white/30">
                      {formatMs(cm.timestamp_ms)}
                    </span>
                    <div className="flex-1">
                      <div className="h-1 w-full rounded-full bg-white/10">
                        <div
                          className="h-1 rounded-full bg-indigo-500"
                          style={{ width: `${cm.confidence * 100}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-white/40">{Math.round(cm.confidence * 100)}%</span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
