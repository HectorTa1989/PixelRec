// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — AGPL 3.0 (fork of Recordly)
// AI enhancement panel: Script · Clicks · Voiceover · PII Scan

import { useState, useEffect } from "react";
import { getToken } from "../../../lib/cloudSync";

interface AIResult {
  script?: string;
  suggested_title?: string;
  click_moments?: Array<{ timestamp_ms: number; x: number; y: number; confidence: number }>;
  zoom_suggestions?: Array<{ start_ms: number; end_ms: number }>;
  voiceover_url?: string;
}

interface PIIRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  confidence: number;
}

interface PIIFrame {
  timestamp_ms: number;
  frame_index: number;
  regions: PIIRegion[];
}

interface AIPanelProps {
  recordingId?: string;
  /** Current user plan — used to gate PII Scan to Teams/Enterprise/Lifetime */
  userPlan?: string;
  onSeekTo?: (ms: number) => void;
  onApplyZoomSuggestions?: (suggestions: AIResult["zoom_suggestions"]) => void;
  /** Called with per-frame PII regions so the editor can add blur annotations */
  onApplyPIIBlur?: (frames: PIIFrame[]) => void;
}

type Tab = "script" | "clicks" | "voiceover" | "pii";

export function AIPanel({
  recordingId,
  userPlan = "free",
  onSeekTo,
  onApplyZoomSuggestions,
  onApplyPIIBlur,
}: AIPanelProps) {
  const [result, setResult] = useState<AIResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [scriptLoading, setScriptLoading] = useState(false);
  const [voiceoverLoading, setVoiceoverLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("script");

  // PII scan state
  const [piiFrames, setPiiFrames] = useState<PIIFrame[]>([]);
  const [piiLoading, setPiiLoading] = useState(false);
  const [piiScanned, setPiiScanned] = useState(false);

  const token = getToken();
  const canUsePIIScan = ["teams", "enterprise", "lifetime"].includes(userPlan);

  useEffect(() => {
    if (!recordingId || !token) return;
    loadResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordingId]);

  async function loadResults() {
    if (!recordingId || !token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await (window as any).electronAPI?.aiGetResults?.({ recordingId, userToken: token });
      if (res?.error) setError(res.error);
      else setResult(res);

      // Load any cached PII results
      const piiRes = await (window as any).electronAPI?.aiGetPIIResults?.({
        recordingId,
        userToken: token,
      });
      if (piiRes?.pii_regions?.length) {
        setPiiFrames(piiRes.pii_regions);
        setPiiScanned(true);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function generateScript() {
    if (!recordingId || !token) return;
    setScriptLoading(true);
    setError(null);
    try {
      const res = await (window as any).electronAPI?.aiGenerateScript?.({
        recordingId,
        userToken: token,
      });
      if (res?.script) {
        setResult((prev) => ({ ...prev, script: res.script, suggested_title: res.suggested_title }));
      } else {
        setError(res?.error ?? "Script generation failed");
      }
    } finally {
      setScriptLoading(false);
    }
  }

  async function generateVoiceover() {
    if (!recordingId || !token || !result?.script) return;
    setVoiceoverLoading(true);
    try {
      const res = await (window as any).electronAPI?.aiGenerateVoiceover?.({
        recordingId,
        userToken: token,
        script: result.script,
      });
      if (res?.voiceover_url) {
        setResult((prev) => ({ ...prev, voiceover_url: res.voiceover_url }));
      }
    } finally {
      setVoiceoverLoading(false);
    }
  }

  async function runPIIScan() {
    if (!recordingId || !token) return;
    setPiiLoading(true);
    setError(null);
    try {
      const res = await (window as any).electronAPI?.aiPIIScan?.({
        recordingId,
        userToken: token,
        sampleFps: 1.0,
      });
      if (res?.error) {
        setError(res.error);
      } else {
        setPiiFrames(res.pii_frames ?? []);
        setPiiScanned(true);
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setPiiLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <p className="text-sm text-foreground/60">
          Sign in to PixelRec to unlock AI features: script generation, voiceover, and smart zoom
          suggestions.
        </p>
        <button
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          onClick={() => (window as any).electronAPI?.openLogin?.()}
        >
          Sign in / Create account
        </button>
      </div>
    );
  }

  if (!recordingId) {
    return (
      <div className="p-4 text-sm text-foreground/60">
        Upload your recording to the cloud to enable AI enhancement.
      </div>
    );
  }

  const TABS: Array<{ id: Tab; label: string }> = [
    { id: "script",    label: "✍️ Script" },
    { id: "clicks",    label: "🖱️ Clicks" },
    { id: "voiceover", label: "🎙️ Voiceover" },
    { id: "pii",       label: "🔒 PII Scan" },
  ];

  return (
    <div className="flex flex-col gap-3 text-sm">
      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 border-b border-white/10 pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              activeTab === tab.id
                ? "bg-indigo-600 text-white"
                : "text-foreground/60 hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-md bg-red-900/30 px-3 py-2 text-xs text-red-400">{error}</div>
      )}

      {/* ── Script tab ── */}
      {activeTab === "script" && (
        <div className="flex flex-col gap-3">
          {result?.suggested_title && (
            <div className="rounded-md bg-white/5 px-3 py-2">
              <span className="text-xs text-foreground/50">Suggested title</span>
              <p className="mt-0.5 font-medium">{result.suggested_title}</p>
            </div>
          )}
          {result?.script ? (
            <>
              <div className="max-h-48 overflow-y-auto rounded-md bg-white/5 px-3 py-2 text-xs leading-relaxed text-foreground/90">
                {result.script}
              </div>
              <div className="flex gap-2">
                <button
                  className="flex-1 rounded-md border border-white/10 px-3 py-1.5 text-xs hover:bg-white/5"
                  onClick={() => navigator.clipboard.writeText(result.script!)}
                >
                  Copy
                </button>
                <button
                  className="flex-1 rounded-md border border-white/10 px-3 py-1.5 text-xs hover:bg-white/5"
                  onClick={generateScript}
                  disabled={scriptLoading}
                >
                  {scriptLoading ? "Regenerating…" : "Regenerate"}
                </button>
              </div>
            </>
          ) : (
            <button
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              onClick={generateScript}
              disabled={scriptLoading || loading}
            >
              {scriptLoading ? "Generating script…" : "Generate Script with AI"}
            </button>
          )}
          <p className="text-xs text-foreground/40">Powered by Groq llama-3.1-70b — free</p>
        </div>
      )}

      {/* ── Click moments tab ── */}
      {activeTab === "clicks" && (
        <div className="flex flex-col gap-2">
          {loading ? (
            <p className="text-xs text-foreground/50">Analyzing click moments…</p>
          ) : result?.click_moments && result.click_moments.length > 0 ? (
            <>
              <p className="text-xs text-foreground/50">
                {result.click_moments.length} key moments detected
              </p>
              <div className="max-h-48 overflow-y-auto">
                {result.click_moments.map((cm, i) => (
                  <button
                    key={i}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-white/5"
                    onClick={() => onSeekTo?.(cm.timestamp_ms)}
                  >
                    <span className="tabular-nums text-foreground/50">{formatMs(cm.timestamp_ms)}</span>
                    <div className="h-1.5 flex-1 rounded-full bg-white/10">
                      <div
                        className="h-1.5 rounded-full bg-indigo-500"
                        style={{ width: `${cm.confidence * 100}%` }}
                      />
                    </div>
                    <span className="text-foreground/60">{Math.round(cm.confidence * 100)}%</span>
                  </button>
                ))}
              </div>
              {result.zoom_suggestions && result.zoom_suggestions.length > 0 && (
                <button
                  className="w-full rounded-lg bg-indigo-600/80 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  onClick={() => onApplyZoomSuggestions?.(result.zoom_suggestions)}
                >
                  Apply {result.zoom_suggestions.length} Zoom Suggestions
                </button>
              )}
            </>
          ) : (
            <p className="text-xs text-foreground/50">
              No click moments detected yet. Upload the recording to analyze.
            </p>
          )}
        </div>
      )}

      {/* ── Voiceover tab ── */}
      {activeTab === "voiceover" && (
        <div className="flex flex-col gap-3">
          {!result?.script && (
            <p className="text-xs text-yellow-400/80">
              Generate a script first to create a voiceover.
            </p>
          )}
          {result?.voiceover_url ? (
            <>
              <audio controls className="w-full" src={result.voiceover_url}>
                <track kind="captions" />
              </audio>
              <button
                className="w-full rounded-lg border border-white/10 px-4 py-2 text-xs hover:bg-white/5"
                onClick={generateVoiceover}
                disabled={voiceoverLoading}
              >
                Regenerate Voiceover
              </button>
            </>
          ) : (
            <button
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              onClick={generateVoiceover}
              disabled={voiceoverLoading || !result?.script}
            >
              {voiceoverLoading ? "Generating voiceover…" : "Generate AI Voiceover"}
            </button>
          )}
          <p className="text-xs text-foreground/40">
            Powered by ElevenLabs (free: 10k chars/mo) or local Coqui TTS
          </p>
        </div>
      )}

      {/* ── PII Scan tab ── */}
      {activeTab === "pii" && (
        <div className="flex flex-col gap-3">
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            Automatically detect sensitive content — passwords, API keys, emails, credit cards,
            phone numbers, and more — using Gemini Vision. Detected regions are applied as blur
            annotations in the editor.
          </p>

          {!canUsePIIScan ? (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-3">
              <p className="text-xs font-semibold text-amber-400">Teams / Enterprise Feature</p>
              <p className="mt-0.5 text-[10px] text-amber-300/70">
                Upgrade to Teams or Enterprise to unlock automatic PII detection.
              </p>
              <button
                className="mt-2 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-400"
                onClick={() => (window as any).electronAPI?.openBilling?.()}
              >
                Upgrade plan →
              </button>
            </div>
          ) : (
            <>
              <button
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
                onClick={runPIIScan}
                disabled={piiLoading}
              >
                {piiLoading ? (
                  <>
                    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Scanning for sensitive content…
                  </>
                ) : piiScanned ? (
                  "🔄 Re-scan for PII"
                ) : (
                  "🔒 Scan for Sensitive Content"
                )}
              </button>

              {piiScanned && piiFrames.length === 0 && (
                <div className="rounded-lg bg-green-500/10 px-3 py-2 text-center text-xs text-green-400">
                  ✅ No sensitive content detected in this recording.
                </div>
              )}

              {piiFrames.length > 0 && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground">
                      {piiFrames.length} frame{piiFrames.length !== 1 ? "s" : ""} with sensitive content
                      {" · "}
                      <span className="text-violet-400">
                        {piiFrames.reduce((s, f) => s + f.regions.length, 0)} region
                        {piiFrames.reduce((s, f) => s + f.regions.length, 0) !== 1 ? "s" : ""}
                      </span>
                    </span>
                  </div>

                  <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto">
                    {piiFrames.map((frame, fi) => (
                      <div
                        key={fi}
                        className="rounded-lg border border-violet-500/20 bg-violet-500/5 px-2.5 py-2"
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <button
                            className="font-mono text-[10px] text-violet-400 hover:text-violet-300"
                            onClick={() => onSeekTo?.(frame.timestamp_ms)}
                          >
                            {formatMs(frame.timestamp_ms)}
                          </button>
                          <span className="text-[10px] text-muted-foreground">
                            {frame.regions.length} region{frame.regions.length !== 1 ? "s" : ""}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {frame.regions.map((r, ri) => (
                            <span
                              key={ri}
                              className="rounded-full bg-violet-600/20 px-2 py-0.5 text-[10px] capitalize text-violet-300"
                            >
                              {r.label.replace(/_/g, " ")}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    className="w-full rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                    onClick={() => onApplyPIIBlur?.(piiFrames)}
                  >
                    Apply All Blur Regions to Editor
                  </button>
                  <p className="text-[10px] text-muted-foreground">
                    Blur regions will be added as annotations. Review before exporting.
                  </p>
                </>
              )}
            </>
          )}

          <p className="text-[10px] text-foreground/30">Powered by Gemini 2.0 Flash Vision</p>
        </div>
      )}
    </div>
  );
}

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}
