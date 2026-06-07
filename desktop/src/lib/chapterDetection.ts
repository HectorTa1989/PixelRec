// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Smart Chapter detection from cursor telemetry + zoom regions

import type { CursorTelemetryPoint, ZoomRegion } from "@/components/video-editor/types";

export interface ChapterMarker {
	id: string;
	timeMs: number;
	label: string;
	/** Confidence 0-1 from detection heuristics */
	confidence: number;
	source: "click-burst" | "zoom-entry" | "pause" | "manual";
}

interface ChapterDetectionOptions {
	minGapMs?: number;        // Minimum gap between chapters (default 3000ms)
	clickBurstWindow?: number; // Window to count clicks as a burst (default 500ms)
	clickBurstThreshold?: number; // Min clicks in window to trigger (default 2)
	durationMs?: number;      // Total video duration for filtering
}

/**
 * Detect chapter markers from cursor telemetry and zoom regions.
 * Returns markers sorted by timeMs.
 */
export function detectChapters(
	cursorTelemetry: CursorTelemetryPoint[],
	zoomRegions: ZoomRegion[],
	options: ChapterDetectionOptions = {},
): ChapterMarker[] {
	const {
		minGapMs = 3000,
		clickBurstWindow = 500,
		clickBurstThreshold = 2,
		durationMs = Infinity,
	} = options;

	const markers: ChapterMarker[] = [];
	let idCounter = 0;
	const nextId = (src: string) => `chapter-${src}-${idCounter++}`;

	// 1. Click-burst detection (multiple clicks in a short window = section change)
	const clicks = cursorTelemetry.filter(
		(p) =>
			p.interactionType === "click" ||
			p.interactionType === "double-click" ||
			p.interactionType === "right-click",
	);

	for (let i = 0; i < clicks.length; i++) {
		const windowEnd = clicks[i].timeMs + clickBurstWindow;
		const burst = clicks.filter(
			(c) => c.timeMs >= clicks[i].timeMs && c.timeMs <= windowEnd,
		);
		if (burst.length >= clickBurstThreshold) {
			markers.push({
				id: nextId("click"),
				timeMs: clicks[i].timeMs,
				label: `Section ${markers.length + 1}`,
				confidence: Math.min(1, 0.5 + burst.length * 0.15),
				source: "click-burst",
			});
			// Skip past this burst
			i = clicks.findIndex((c) => c.timeMs > windowEnd) - 1;
			if (i < 0) break;
		}
	}

	// 2. Zoom-entry triggers (each zoom region start = likely section change)
	for (const region of zoomRegions) {
		markers.push({
			id: nextId("zoom"),
			timeMs: region.startMs,
			label: `Section ${markers.length + 1}`,
			confidence: 0.7,
			source: "zoom-entry",
		});
	}

	// 3. Deduplicate: sort, remove duplicates within minGapMs, renumber labels
	markers.sort((a, b) => a.timeMs - b.timeMs);

	const deduped: ChapterMarker[] = [];
	for (const m of markers) {
		if (m.timeMs > durationMs) continue;
		const last = deduped[deduped.length - 1];
		if (!last || m.timeMs - last.timeMs >= minGapMs) {
			deduped.push({
				...m,
				label: `Section ${deduped.length + 1}`,
			});
		} else if (m.confidence > last.confidence) {
			// Replace with higher-confidence marker at similar timestamp
			deduped[deduped.length - 1] = { ...m, label: last.label };
		}
	}

	return deduped;
}

/**
 * Format chapter markers as YouTube-style timestamp text for copy-paste.
 * e.g. "0:00 Intro\n0:30 Section 2\n1:15 Section 3"
 */
export function formatChaptersAsTimestamps(markers: ChapterMarker[]): string {
	return markers
		.map((m) => {
			const totalSeconds = Math.floor(m.timeMs / 1000);
			const minutes = Math.floor(totalSeconds / 60);
			const seconds = totalSeconds % 60;
			const time = `${minutes}:${String(seconds).padStart(2, "0")}`;
			return `${time} ${m.label}`;
		})
		.join("\n");
}
