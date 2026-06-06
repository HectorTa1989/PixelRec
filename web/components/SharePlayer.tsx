// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary
"use client";

import { useEffect, useRef, useState } from "react";
import { share } from "../lib/api";
import type { Caption } from "../lib/api";

interface Props {
  token: string;
  recording: {
    id: string;
    title: string;
    video_url: string;
    thumbnail_url?: string;
    duration_ms: number;
    aspect_ratio: string;
    captions: Caption[];
  };
  ctaUrl?: string;
  ctaText?: string;
  viewerTracking: boolean;
}

export function SharePlayer({ token, recording, ctaUrl, ctaText, viewerTracking }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentCaption, setCurrentCaption] = useState<string>("");
  const [showCta, setShowCta] = useState(false);
  const [ctaClicked, setCtaClicked] = useState(false);
  const trackedStart = useRef(false);

  function track(event: string, timestampMs?: number) {
    if (!viewerTracking) return;
    share.trackEvent(token, event, timestampMs).catch(() => {});
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    function onPlay() {
      if (!trackedStart.current) {
        trackedStart.current = true;
        track("play");
      }
    }

    function onPause() {
      track("pause", Math.floor((video?.currentTime ?? 0) * 1000));
    }

    function onEnded() {
      track("complete");
      // Show CTA when video ends
      if (ctaUrl) setShowCta(true);
    }

    function onTimeUpdate() {
      const currentMs = (video?.currentTime ?? 0) * 1000;

      // Update captions
      const active = recording.captions.find(
        (c) => currentMs >= c.start_ms && currentMs <= c.end_ms,
      );
      setCurrentCaption(active?.text ?? "");

      // Show CTA in the last 10 seconds
      if (ctaUrl && video && video.duration > 0) {
        const remaining = video.duration - video.currentTime;
        if (remaining <= 10 && remaining > 0) setShowCta(true);
      }
    }

    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("timeupdate", onTimeUpdate);

    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("timeupdate", onTimeUpdate);
    };
  }, [token, ctaUrl, recording.captions, viewerTracking]);

  function handleCtaClick() {
    track("cta_click");
    setCtaClicked(true);
    if (ctaUrl) window.open(ctaUrl, "_blank", "noopener,noreferrer");
  }

  const paddingMap: Record<string, string> = {
    "16:9": "56.25%",
    "9:16": "177.78%",
    "1:1": "100%",
    "4:3": "75%",
    "4:5": "125%",
  };
  const paddingBottom = paddingMap[recording.aspect_ratio] ?? "56.25%";

  return (
    <div className="flex flex-col gap-4">
      {/* Video container */}
      <div
        className="relative w-full overflow-hidden rounded-2xl bg-black shadow-2xl"
        style={{ paddingBottom }}
      >
        <video
          ref={videoRef}
          src={recording.video_url}
          poster={recording.thumbnail_url}
          controls
          playsInline
          className="absolute inset-0 h-full w-full object-contain"
        />

        {/* Captions overlay */}
        {currentCaption && (
          <div className="absolute bottom-14 left-0 right-0 flex justify-center px-6 pointer-events-none">
            <span className="rounded-lg bg-black/80 px-3 py-1.5 text-center text-sm font-medium leading-snug text-white backdrop-blur-sm">
              {currentCaption}
            </span>
          </div>
        )}

        {/* CTA overlay */}
        {showCta && ctaUrl && !ctaClicked && (
          <div className="absolute bottom-20 right-4 pointer-events-auto">
            <button
              onClick={handleCtaClick}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:bg-indigo-500 hover:scale-105 active:scale-95"
            >
              {ctaText ?? "Book a Demo"}
              <span>→</span>
            </button>
          </div>
        )}
      </div>

      {/* CTA button below video (always visible if set) */}
      {ctaUrl && (
        <div className="flex justify-center">
          <button
            onClick={handleCtaClick}
            className="rounded-xl bg-indigo-600 px-8 py-3 font-semibold text-white transition-colors hover:bg-indigo-500"
          >
            {ctaText ?? "Book a Demo"} →
          </button>
        </div>
      )}
    </div>
  );
}
