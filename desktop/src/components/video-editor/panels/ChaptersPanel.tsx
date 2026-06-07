// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Smart Chapters panel: auto-generated video chapter markers

import { BookmarkSimple, ClipboardText, MagicWand, Trash } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	detectChapters,
	formatChaptersAsTimestamps,
	type ChapterMarker,
} from "@/lib/chapterDetection";
import type { CursorTelemetryPoint, ZoomRegion } from "../types";

interface ChaptersPanelProps {
	durationMs: number;
	cursorTelemetry: CursorTelemetryPoint[];
	zoomRegions: ZoomRegion[];
	onSeekTo?: (ms: number) => void;
}

export function ChaptersPanel({
	durationMs,
	cursorTelemetry,
	zoomRegions,
	onSeekTo,
}: ChaptersPanelProps) {
	const [chapters, setChapters] = useState<ChapterMarker[]>([]);
	const [isDetecting, setIsDetecting] = useState(false);

	const handleDetect = useCallback(() => {
		setIsDetecting(true);
		setTimeout(() => {
			const detected = detectChapters(cursorTelemetry, zoomRegions, {
				durationMs,
				minGapMs: 3000,
			});
			// Always prepend an "Intro" at 0:00
			const withIntro: ChapterMarker[] = [
				{
					id: "chapter-intro",
					timeMs: 0,
					label: "Intro",
					confidence: 1,
					source: "manual",
				},
				...detected.filter((c) => c.timeMs > 0),
			];
			setChapters(withIntro);
			setIsDetecting(false);
		}, 0);
	}, [cursorTelemetry, zoomRegions, durationMs]);

	useEffect(() => {
		if (cursorTelemetry.length > 0 || zoomRegions.length > 0) {
			handleDetect();
		}
	}, [handleDetect, cursorTelemetry.length, zoomRegions.length]);

	function handleCopyTimestamps() {
		const text = formatChaptersAsTimestamps(chapters);
		navigator.clipboard.writeText(text).then(() => {
			toast.success("Chapter timestamps copied to clipboard");
		});
	}

	function handleRenameChapter(id: string, label: string) {
		setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, label } : c)));
	}

	function handleDeleteChapter(id: string) {
		setChapters((prev) => prev.filter((c) => c.id !== id));
	}

	function handleAddManual() {
		const mid = durationMs / 2;
		setChapters((prev) => {
			const newChapter: ChapterMarker = {
				id: `chapter-manual-${Date.now()}`,
				timeMs: mid,
				label: `Section ${prev.length + 1}`,
				confidence: 1,
				source: "manual",
			};
			return [...prev, newChapter].sort((a, b) => a.timeMs - b.timeMs);
		});
	}

	function formatTime(ms: number) {
		const s = Math.floor(ms / 1000);
		return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
	}

	return (
		<div className="flex flex-col gap-3 text-sm">
			{/* Header */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<BookmarkSimple className="h-4 w-4 text-emerald-400" />
					<span className="text-xs font-semibold text-foreground">Smart Chapters</span>
				</div>
				<p className="text-[10px] text-muted-foreground leading-relaxed">
					Auto-detect section breaks from cursor activity and zoom regions. Copy timestamps for YouTube descriptions.
				</p>
			</div>

			{/* Actions */}
			<div className="flex gap-2">
				<Button
					type="button"
					onClick={handleDetect}
					disabled={isDetecting}
					className="flex-1 h-8 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 gap-1.5"
				>
					<MagicWand className="h-3.5 w-3.5" />
					{isDetecting ? "Detecting…" : "Re-detect"}
				</Button>
				<Button
					type="button"
					onClick={handleCopyTimestamps}
					disabled={chapters.length === 0}
					className="flex-1 h-8 rounded-lg bg-foreground/10 text-xs font-semibold text-foreground hover:bg-foreground/15 gap-1.5"
				>
					<ClipboardText className="h-3.5 w-3.5" />
					Copy
				</Button>
			</div>

			{/* Chapter list */}
			{chapters.length === 0 ? (
				<div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-foreground/10 py-6 text-center">
					<BookmarkSimple className="h-6 w-6 text-muted-foreground/40" />
					<span className="text-[10px] text-muted-foreground">
						No chapters detected yet. Record some content and click Re-detect.
					</span>
				</div>
			) : (
				<div className="flex flex-col gap-1">
					{chapters.map((chapter) => (
						<div
							key={chapter.id}
							className="flex items-center gap-2 rounded-xl border border-foreground/[0.07] bg-foreground/[0.03] px-2.5 py-1.5"
						>
							<button
								type="button"
								onClick={() => onSeekTo?.(chapter.timeMs)}
								className="shrink-0 rounded-md bg-emerald-600/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400 hover:bg-emerald-600/25 transition-colors"
							>
								{formatTime(chapter.timeMs)}
							</button>
							<input
								type="text"
								value={chapter.label}
								onChange={(e) => handleRenameChapter(chapter.id, e.target.value)}
								className="min-w-0 flex-1 bg-transparent text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
							/>
							<button
								type="button"
								onClick={() => handleDeleteChapter(chapter.id)}
								className="shrink-0 rounded p-1 text-muted-foreground/40 hover:text-rose-400 transition-colors"
							>
								<Trash className="h-3 w-3" />
							</button>
						</div>
					))}
					<button
						type="button"
						onClick={handleAddManual}
						className="mt-1 rounded-xl border border-dashed border-foreground/10 py-2 text-[11px] text-muted-foreground hover:border-emerald-600/40 hover:text-emerald-400 transition-colors"
					>
						+ Add chapter
					</button>
				</div>
			)}

			{/* Preview */}
			{chapters.length > 0 && (
				<div className="rounded-xl border border-foreground/[0.07] bg-foreground/[0.03] p-3">
					<span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
						YouTube Description Preview
					</span>
					<pre className="whitespace-pre-wrap font-mono text-[10px] text-foreground/70 leading-relaxed">
						{formatChaptersAsTimestamps(chapters)}
					</pre>
				</div>
			)}
		</div>
	);
}
