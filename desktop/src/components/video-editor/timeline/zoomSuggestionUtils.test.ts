import { describe, expect, it } from "vitest";
import type { CursorTelemetryPoint } from "../types";
import {
	buildInteractionZoomSuggestions,
	CLICK_CLUSTER_MERGE_GAP_MS,
	CLICK_CLUSTER_PAD_MS,
	computePostClusterDwellEndMs,
	MAX_POST_CLUSTER_EXTENSION_MS,
	POST_CLUSTER_STAY_RADIUS,
	shouldAutoApplyFreshRecordingZoomsForSource,
} from "./zoomSuggestionUtils";

function makeClick(
	timeMs: number,
	cx = 0.5,
	cy = 0.5,
	interactionType: CursorTelemetryPoint["interactionType"] = "click",
): CursorTelemetryPoint {
	return { timeMs, cx, cy, interactionType };
}

function makeMove(timeMs: number, cx = 0.5, cy = 0.5): CursorTelemetryPoint {
	return { timeMs, cx, cy, interactionType: "move" };
}

/** Wraps click samples with surrounding move events to mimic real mixed telemetry. */
function withMoves(clicks: CursorTelemetryPoint[], totalMs: number): CursorTelemetryPoint[] {
	return [makeMove(0), ...clicks, makeMove(totalMs)];
}

const TOTAL_MS = 30_000;

describe("shouldAutoApplyFreshRecordingZoomsForSource", () => {
	it("allows automatic fresh-recording zooms for landscape captures", () => {
		expect(shouldAutoApplyFreshRecordingZoomsForSource(1920, 1080)).toBe(true);
		expect(shouldAutoApplyFreshRecordingZoomsForSource(1280, 960)).toBe(true);
	});

	it("blocks automatic fresh-recording zooms for narrow or near-square captures", () => {
		expect(shouldAutoApplyFreshRecordingZoomsForSource(960, 1020)).toBe(false);
		expect(shouldAutoApplyFreshRecordingZoomsForSource(1080, 1080)).toBe(false);
	});

	it("does not block when source dimensions are not available yet", () => {
		expect(shouldAutoApplyFreshRecordingZoomsForSource()).toBe(true);
	});
});

describe("buildInteractionZoomSuggestions (click-cluster logic)", () => {
	it("creates one zoom track for a single isolated click with pad-ms padding", () => {
		const telemetry = withMoves([makeClick(5_000)], TOTAL_MS);

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(1);

		const [s] = result.suggestions;
		expect(s.start).toBe(5_000 - CLICK_CLUSTER_PAD_MS);
		expect(s.end).toBe(5_000 + CLICK_CLUSTER_PAD_MS);
	});

	it("accepts a single explicit click sample without needing surrounding moves", () => {
		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: [makeClick(5_000)],
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(1);
	});

	it.each([
		"right-click",
		"middle-click",
	] as const)("accepts %s telemetry like a standard click", (interactionType) => {
		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: withMoves([makeClick(5_000, 0.5, 0.5, interactionType)], TOTAL_MS),
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(1);

		const [suggestion] = result.suggestions;
		expect(suggestion.start).toBe(5_000 - CLICK_CLUSTER_PAD_MS);
		expect(suggestion.end).toBe(5_000 + CLICK_CLUSTER_PAD_MS);
	});

	it("merges two clicks within CLICK_CLUSTER_MERGE_GAP_MS into one zoom track", () => {
		const telemetry = withMoves(
			[makeClick(4_000), makeClick(4_000 + CLICK_CLUSTER_MERGE_GAP_MS - 1)],
			TOTAL_MS,
		);

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(1);

		const [s] = result.suggestions;
		const lastClickMs = 4_000 + CLICK_CLUSTER_MERGE_GAP_MS - 1;
		expect(s.start).toBe(4_000 - CLICK_CLUSTER_PAD_MS);
		expect(s.end).toBe(lastClickMs + CLICK_CLUSTER_PAD_MS);
	});

	it("splits two clicks more than CLICK_CLUSTER_MERGE_GAP_MS apart into separate zoom tracks", () => {
		const click1 = 3_000;
		const click2 = 3_000 + CLICK_CLUSTER_MERGE_GAP_MS + 1; // just outside the merge gap

		const telemetry = withMoves([makeClick(click1), makeClick(click2)], TOTAL_MS);

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(2);

		const [a, b] = result.suggestions;
		expect(a.start).toBe(click1 - CLICK_CLUSTER_PAD_MS);
		expect(a.end).toBe(click1 + CLICK_CLUSTER_PAD_MS);
		expect(b.start).toBe(click2 - CLICK_CLUSTER_PAD_MS);
		expect(b.end).toBe(click2 + CLICK_CLUSTER_PAD_MS);
	});

	it("chains multiple clicks: 3 in a row within 2500ms each become one track", () => {
		// click at 0, 2000, 4000 — each gap is 2000ms < CLICK_CLUSTER_MERGE_GAP_MS
		const telemetry = withMoves([makeClick(0), makeClick(2_000), makeClick(4_000)], TOTAL_MS);

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(1);

		const [s] = result.suggestions;
		expect(s.start).toBe(0); // clamped to 0 (would be -500)
		expect(s.end).toBe(4_000 + CLICK_CLUSTER_PAD_MS);
	});

	it("returns no-interactions when there are no click telemetry points", () => {
		// Move events only — no clicks
		const telemetry: CursorTelemetryPoint[] = [
			{ timeMs: 0, cx: 0.5, cy: 0.5, interactionType: "move" },
			{ timeMs: 1_000, cx: 0.5, cy: 0.5, interactionType: "move" },
			{ timeMs: 2_000, cx: 0.6, cy: 0.6, interactionType: "move" },
			{ timeMs: TOTAL_MS, cx: 0.6, cy: 0.6, interactionType: "move" },
		];

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("no-interactions");
		expect(result.suggestions).toHaveLength(0);
	});

	it("ignores dwell-derived click-like heuristics when there are no explicit clicks", () => {
		const telemetry: CursorTelemetryPoint[] = [
			makeMove(0, 0.5, 0.5),
			makeMove(200, 0.5005, 0.5005),
			makeMove(400, 0.5008, 0.5008),
			makeMove(600, 0.501, 0.501),
		];

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("no-interactions");
		expect(result.suggestions).toHaveLength(0);
	});

	it("skips clusters that overlap reserved spans", () => {
		const click = 5_000;

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: withMoves([makeClick(click)], TOTAL_MS),
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
			reservedSpans: [{ start: 4_000, end: 6_000 }], // overlaps the cluster window
		});

		expect(result.status).toBe("no-slots");
		expect(result.suggestions).toHaveLength(0);
	});

	it("clamps start to 0 and end to totalMs at video boundaries", () => {
		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: withMoves([makeClick(200)], 1_000),
			totalMs: 1_000,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		const [s] = result.suggestions;
		expect(s.start).toBeGreaterThanOrEqual(0);
		expect(s.end).toBeLessThanOrEqual(1_000);
	});
});

describe("computePostClusterDwellEndMs", () => {
	const FOCUS = { cx: 0.5, cy: 0.5 };
	const PAD = CLICK_CLUSTER_PAD_MS;

	function makeMoves(
		fromMs: number,
		toMs: number,
		stepMs: number,
		cx = 0.5,
		cy = 0.5,
	): CursorTelemetryPoint[] {
		const out: CursorTelemetryPoint[] = [];
		for (let t = fromMs; t <= toMs; t += stepMs) {
			out.push({ timeMs: t, cx, cy, interactionType: "move" });
		}
		return out;
	}

	it("returns default end when there are fewer than 2 post-cluster move samples", () => {
		const samples: CursorTelemetryPoint[] = [
			{ timeMs: 3_000, cx: 0.5, cy: 0.5, interactionType: "click" },
			{ timeMs: 20_000, cx: 0.5, cy: 0.5, interactionType: "move" },
		];
		const result = computePostClusterDwellEndMs(samples, FOCUS, 3_000, PAD, MAX_POST_CLUSTER_EXTENSION_MS);
		expect(result).toBe(3_000 + PAD);
	});

	it("extends end when cursor dwells near the cluster focus after the last click", () => {
		const dwellSamples = makeMoves(3_100, 7_000, 100);
		const samples: CursorTelemetryPoint[] = [
			{ timeMs: 3_000, cx: 0.5, cy: 0.5, interactionType: "click" },
			...dwellSamples,
			{ timeMs: 7_500, cx: 0.9, cy: 0.9, interactionType: "move" },
		];
		const result = computePostClusterDwellEndMs(samples, FOCUS, 3_000, PAD, MAX_POST_CLUSTER_EXTENSION_MS);
		expect(result).toBe(7_000 + PAD);
	});

	it("returns default end when cursor moves away immediately after the click", () => {
		const samples: CursorTelemetryPoint[] = [
			{ timeMs: 3_000, cx: 0.5, cy: 0.5, interactionType: "click" },
			{ timeMs: 3_100, cx: 0.9, cy: 0.9, interactionType: "move" },
			{ timeMs: 3_200, cx: 0.9, cy: 0.9, interactionType: "move" },
		];
		const result = computePostClusterDwellEndMs(samples, FOCUS, 3_000, PAD, MAX_POST_CLUSTER_EXTENSION_MS);
		expect(result).toBe(3_000 + PAD);
	});

	it("caps the extension at maxExtensionMs from the cluster last time", () => {
		const dwellSamples = makeMoves(3_100, 3_000 + MAX_POST_CLUSTER_EXTENSION_MS + 3_000, 200);
		const samples: CursorTelemetryPoint[] = [
			{ timeMs: 3_000, cx: 0.5, cy: 0.5, interactionType: "click" },
			...dwellSamples,
		];
		const result = computePostClusterDwellEndMs(samples, FOCUS, 3_000, PAD, MAX_POST_CLUSTER_EXTENSION_MS);
		const maxAllowed = 3_000 + MAX_POST_CLUSTER_EXTENSION_MS + PAD;
		expect(result).toBeLessThanOrEqual(maxAllowed);
	});

	it("tolerates micro-movements within POST_CLUSTER_STAY_RADIUS and still extends", () => {
		const jitterSamples: CursorTelemetryPoint[] = [
			{ timeMs: 3_100, cx: 0.52, cy: 0.48, interactionType: "move" },
			{ timeMs: 3_300, cx: 0.49, cy: 0.51, interactionType: "move" },
			{ timeMs: 3_500, cx: 0.51, cy: 0.53, interactionType: "move" },
			{ timeMs: 3_700, cx: 0.48, cy: 0.50, interactionType: "move" },
			{ timeMs: 3_900, cx: 0.52, cy: 0.49, interactionType: "move" },
			{ timeMs: 5_000, cx: 0.50, cy: 0.50, interactionType: "move" },
		];
		const dist = Math.hypot(0.52 - 0.5, 0.48 - 0.5);
		expect(dist).toBeLessThan(POST_CLUSTER_STAY_RADIUS);

		const samples: CursorTelemetryPoint[] = [
			{ timeMs: 3_000, cx: 0.5, cy: 0.5, interactionType: "click" },
			...jitterSamples,
		];
		const result = computePostClusterDwellEndMs(samples, FOCUS, 3_000, PAD, MAX_POST_CLUSTER_EXTENSION_MS);
		expect(result).toBeGreaterThan(3_000 + PAD);
		expect(result).toBe(5_000 + PAD);
	});
});

describe("buildInteractionZoomSuggestions (dwell extension)", () => {
	it("extends zoom region end when cursor dwells near click focus after the last click", () => {
		const clickMs = 5_000;
		const dwellEndMs = 9_000;
		const telemetry: CursorTelemetryPoint[] = [
			makeMove(0, 0.3, 0.3),
			makeClick(clickMs, 0.5, 0.5),
			...Array.from({ length: 20 }, (_, i) => ({
				timeMs: clickMs + 200 + i * 200,
				cx: 0.5,
				cy: 0.5,
				interactionType: "move" as const,
			})),
			makeMove(dwellEndMs, 0.5, 0.5),
			makeMove(dwellEndMs + 200, 0.9, 0.9),
			makeMove(TOTAL_MS, 0.9, 0.9),
		];

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		expect(result.suggestions).toHaveLength(1);
		const [s] = result.suggestions;
		expect(s.start).toBe(clickMs - CLICK_CLUSTER_PAD_MS);
		expect(s.end).toBe(dwellEndMs + CLICK_CLUSTER_PAD_MS);
	});

	it("does not extend when cursor immediately moves far away after click", () => {
		const clickMs = 5_000;
		const telemetry: CursorTelemetryPoint[] = [
			makeMove(0, 0.3, 0.3),
			makeClick(clickMs, 0.5, 0.5),
			makeMove(clickMs + 100, 0.9, 0.9),
			makeMove(clickMs + 500, 0.9, 0.9),
			makeMove(TOTAL_MS, 0.9, 0.9),
		];

		const result = buildInteractionZoomSuggestions({
			cursorTelemetry: telemetry,
			totalMs: TOTAL_MS,
			defaultDurationMs: 3_000,
		});

		expect(result.status).toBe("ok");
		const [s] = result.suggestions;
		expect(s.end).toBe(clickMs + CLICK_CLUSTER_PAD_MS);
	});
});
