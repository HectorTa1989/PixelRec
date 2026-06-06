// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Web — Proprietary

import type { Metadata } from "next";
import { SharePlayer } from "../../../components/SharePlayer";
import { share } from "../../../lib/api";

interface Props {
  params: { token: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const data = await share.getPublic(params.token);
    return {
      title: data.recording.title,
      description: `Watch this PixelRec demo: ${data.recording.title}`,
      openGraph: {
        type: "video.other",
        title: data.recording.title,
        images: data.recording.thumbnail_url ? [{ url: data.recording.thumbnail_url }] : [],
      },
    };
  } catch {
    return { title: "PixelRec Demo" };
  }
}

export default async function SharePage({ params }: Props) {
  let data = null;
  let error = null;

  try {
    data = await share.getPublic(params.token);
  } catch (e: any) {
    error = e.status === 410 ? "This link has expired." : "Recording not found.";
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0f]">
        <div className="text-center">
          <p className="text-4xl mb-4">🎬</p>
          <p className="text-lg font-medium">{error ?? "Not found"}</p>
          <a href="https://pixelrec.io" className="mt-3 block text-sm text-indigo-400 hover:underline">
            Create your own demo with PixelRec →
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a0f] px-4 py-12">
      <div className="w-full max-w-3xl">
        {/* Title */}
        <h1 className="mb-6 text-center text-2xl font-bold">{data.recording.title}</h1>

        {/* Player */}
        <SharePlayer
          token={params.token}
          recording={data.recording}
          ctaUrl={data.cta_url}
          ctaText={data.cta_text}
          viewerTracking={data.viewer_tracking}
        />

        {/* Powered by */}
        <p className="mt-6 text-center text-xs text-white/20">
          Recorded with{" "}
          <a href="https://pixelrec.io" className="text-white/40 hover:text-white/60">
            PixelRec
          </a>
        </p>
      </div>
    </div>
  );
}
