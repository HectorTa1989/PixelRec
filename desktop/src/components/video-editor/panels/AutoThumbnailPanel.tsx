// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Auto Thumbnail Generator Panel

import { useState, useCallback, useRef } from "react";
import type { CursorTelemetryPoint } from "../types";
import { Sparkle, Camera, DownloadSimple, Star } from "@phosphor-icons/react";

interface ThumbnailCandidate {
	timeMs: number;
	score: number;
	label: string;
	dataUrl?: string;
}

interface AutoThumbnailPanelProps {
	/** Cursor telemetry for finding high-activity moments */
	cursorTelemetry?: CursorTelemetryPoint[];
	/** Total video duration in ms */
	durationMs: number;
	/** Seek the preview to a given time */
	onSeekTo?: (ms: number) => void;
	/** The PixiJS canvas to capture frames from */
	previewCanvas?: HTMLCanvasElement | null;
}

function formatMs(ms: number): string {
	const totalSec = Math.floor(ms / 1000);
	const min = Math.floor(totalSec / 60);
	const sec = totalSec % 60;
	return `${min}:${String(sec).padStart(2, "0")}`;
}

/** Score each second of the video based on click density and cursor dwell.
 *  Higher = more activity = better thumbnail moment.
 */
function scoreTelemetry(
	telemetry: CursorTelemetryPoint[],
	durationMs: number,
): ThumbnailCandidate[] {
	const BUCKET_MS = 2000;
	const numBuckets = Math.ceil(durationMs / BUCKET_MS);
	const scores = new Array<number>(numBuckets).fill(0);

	for (const pt of telemetry) {
		const bucket = Math.floor(pt.timeMs / BUCKET_MS);
		if (bucket < 0 || bucket >= numBuckets) continue;
		const isClick = pt.interactionType === "click" || pt.interactionType === "double-click";
		scores[bucket] += isClick ? 5 : 1;
	}

	// Pick top 3 non-adjacent buckets
	const ranked = scores
		.map((score, i) => ({ bucket: i, score }))
		.sort((a, b) => b.score - a.score);

	const picked: ThumbnailCandidate[] = [];
	const used = new Set<number>();

	for (const { bucket, score } of ranked) {
		if (picked.length >= 3) break;
		// Ensure at least 3 buckets apart from any already picked
		const tooClose = Array.from(used).some((b) => Math.abs(b - bucket) < 3);
		if (tooClose) continue;
		used.add(bucket);
		const timeMs = bucket * BUCKET_MS + BUCKET_MS / 2;
		const rank = picked.length;
		picked.push({
			timeMs,
			score,
			label: rank === 0 ? "Best moment" : rank === 1 ? "Runner-up" : "Alternative",
		});
	}

	// Fallback if telemetry is empty
	if (picked.length === 0) {
		[0.2, 0.5, 0.75].forEach((ratio, i) => {
			picked.push({
				timeMs: durationMs * ratio,
				score: 0,
				label: i === 0 ? "Best moment" : i === 1 ? "Runner-up" : "Alternative",
			});
		});
	}

	return picked.sort((a, b) => a.timeMs - b.timeMs);
}

export function AutoThumbnailPanel({
	cursorTelemetry = [],
	durationMs,
	onSeekTo,
	previewCanvas,
}: AutoThumbnailPanelProps) {
	const [candidates, setCandidates] = useState<ThumbnailCandidate[]>([]);
	const [isGenerating, setIsGenerating] = useState(false);
	const [generated, setGenerated] = useState(false);
	const captureTimeoutRef = useRef<number | null>(null);

	const captureFrame = useCallback(
		async (timeMs: number): Promise<string | undefined> => {
			onSeekTo?.(timeMs);
			// Wait for frame to render
			await new Promise((r) => {
				captureTimeoutRef.current = window.setTimeout(r, 300);
			});
			if (!previewCanvas) return undefined;
			try {
				return previewCanvas.toDataURL("image/jpeg", 0.85);
			} catch {
				return undefined;
			}
		},
		[onSeekTo, previewCanvas],
	);

	const handleGenerate = useCallback(async () => {
		if (durationMs <= 0) return;
		setIsGenerating(true);
		setGenerated(false);

		const scored = scoreTelemetry(cursorTelemetry, durationMs);

		// Capture a frame for each candidate
		const withFrames: ThumbnailCandidate[] = [];
		for (const candidate of scored) {
			const dataUrl = await captureFrame(candidate.timeMs);
			withFrames.push({ ...candidate, dataUrl });
		}

		setCandidates(withFrames);
		setIsGenerating(false);
		setGenerated(true);
	}, [cursorTelemetry, durationMs, captureFrame]);

	const downloadThumbnail = (dataUrl: string, label: string) => {
		const a = document.createElement("a");
		a.href = dataUrl;
		a.download = `pixelrec-thumbnail-${label.replace(/\s+/g, "-").toLowerCase()}.jpg`;
		a.click();
	};

	return (
		<div className="flex flex-col gap-4 text-sm">
			{/* Header */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<Sparkle className="h-4 w-4 text-amber-400" />
					<span className="text-xs font-semibold text-foreground">Auto Thumbnail</span>
				</div>
				<p className="text-[10px] text-muted-foreground leading-relaxed">
					AI picks the top 3 highest-activity moments from your recording and previews them as
					thumbnails.
				</p>
			</div>

			{/* Generate button */}
			<button
				type="button"
				onClick={handleGenerate}
				disabled={isGenerating || durationMs <= 0}
				className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-amber-400 disabled:opacity-50"
			>
				{isGenerating ? (
					<>
						<span className="animate-spin inline-block h-3 w-3 rounded-full border-2 border-black border-t-transparent" />
						Analyzing…
					</>
				) : (
					<>
						<Camera className="h-3.5 w-3.5" />
						{generated ? "Regenerate" : "Generate Thumbnails"}
					</>
				)}
			</button>

			{/* Candidates */}
			{generated && candidates.length > 0 && (
				<div className="flex flex-col gap-3">
					{candidates.map((c, i) => (
						<div
							key={i}
							className="overflow-hidden rounded-xl border border-foreground/10 bg-foreground/[0.03]"
						>
							{/* Preview */}
							{c.dataUrl ? (
								<img
									src={c.dataUrl}
									alt={c.label}
									className="w-full object-cover"
									style={{ maxHeight: 110 }}
								/>
							) : (
								<div
									className="flex w-full items-center justify-center bg-foreground/10 text-[10px] text-muted-foreground"
									style={{ height: 90 }}
								>
									Frame preview unavailable
								</div>
							)}

							{/* Metadata row */}
							<div className="flex items-center justify-between px-2.5 py-2">
								<div className="flex items-center gap-1.5">
									{i === 0 && <Star weight="fill" className="h-3 w-3 text-amber-400" />}
									<span className="text-[11px] font-medium text-foreground">{c.label}</span>
									<span className="text-[10px] text-muted-foreground">
										@ {formatMs(c.timeMs)}
									</span>
								</div>
								<div className="flex items-center gap-1">
									<button
										type="button"
										onClick={() => onSeekTo?.(c.timeMs)}
										className="rounded px-1.5 py-0.5 text-[10px] text-indigo-400 hover:bg-indigo-500/10"
									>
										Preview
									</button>
									{c.dataUrl && (
										<button
											type="button"
											onClick={() => downloadThumbnail(c.dataUrl!, c.label)}
											className="rounded p-1 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
											title="Download"
										>
											<DownloadSimple className="h-3 w-3" />
										</button>
									)}
								</div>
							</div>
						</div>
					))}

					<p className="text-[10px] text-muted-foreground/70 text-center">
						Thumbnails are based on click density and cursor activity.
					</p>
				</div>
			)}
		</div>
	);
}
