// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Keystroke overlay renderer (canvas 2D, used in both preview and export)

export interface KeystrokeEvent {
	timeMs: number;
	keys: string[];        // e.g. ["⌘", "C"] or ["Space"]
	label: string;         // display string, e.g. "⌘C" or "Space"
}

export interface KeystrokeOverlayConfig {
	enabled: boolean;
	position: "bottom-left" | "bottom-right" | "top-left" | "top-right";
	displayDurationMs: number;   // how long to show each keystroke (default 1200ms)
	fontSize?: number;           // px, scaled to canvas size
	opacity?: number;            // 0–1
}

export const DEFAULT_KEYSTROKE_CONFIG: KeystrokeOverlayConfig = {
	enabled: false,
	position: "bottom-left",
	displayDurationMs: 1200,
	fontSize: 14,
	opacity: 0.9,
};

/** Returns the keystrokes that should be visible at a given timestamp. */
export function getActiveKeystrokes(
	events: KeystrokeEvent[],
	timeMs: number,
	displayDurationMs: number,
): KeystrokeEvent[] {
	return events.filter(
		(e) => e.timeMs <= timeMs && e.timeMs + displayDurationMs >= timeMs,
	);
}

/**
 * Renders keystroke badges onto a 2D canvas context.
 * Call once per frame during video playback / export rendering.
 */
export function drawKeystrokeOverlay(
	ctx: CanvasRenderingContext2D,
	canvasWidth: number,
	canvasHeight: number,
	events: KeystrokeEvent[],
	timeMs: number,
	config: KeystrokeOverlayConfig,
): void {
	if (!config.enabled || events.length === 0) return;

	const active = getActiveKeystrokes(events, timeMs, config.displayDurationMs);
	if (active.length === 0) return;

	const scale = Math.max(1, canvasWidth / 1920);
	const fontSize = Math.round((config.fontSize ?? 14) * scale);
	const padX = Math.round(12 * scale);
	const padY = Math.round(8 * scale);
	const gap = Math.round(6 * scale);
	const margin = Math.round(20 * scale);
	const borderRadius = Math.round(8 * scale);

	ctx.save();
	ctx.font = `700 ${fontSize}px 'SF Pro Display', 'Helvetica Neue', sans-serif`;
	ctx.textBaseline = "middle";

	// Stack badges from bottom up
	const isBottom = config.position.startsWith("bottom");
	const isRight = config.position.endsWith("right");

	let offsetY = isBottom
		? canvasHeight - margin
		: margin;

	// Render in reverse so newest is closest to edge
	const toRender = [...active].reverse();

	for (const event of toRender) {
		const textW = ctx.measureText(event.label).width;
		const pillW = textW + padX * 2;
		const pillH = fontSize + padY * 2;

		const x = isRight ? canvasWidth - margin - pillW : margin;
		const y = isBottom ? offsetY - pillH : offsetY;

		// Fade in/out within displayDurationMs window
		const elapsed = timeMs - event.timeMs;
		const remaining = event.timeMs + config.displayDurationMs - timeMs;
		const fadeMs = 150;
		const alpha =
			(config.opacity ?? 0.9) *
			Math.min(1, elapsed / fadeMs) *
			Math.min(1, remaining / fadeMs);

		// Pill background (dark)
		ctx.globalAlpha = alpha * 0.8;
		ctx.fillStyle = "#1a1a2e";
		ctx.beginPath();
		ctx.moveTo(x + borderRadius, y);
		ctx.arcTo(x + pillW, y, x + pillW, y + pillH, borderRadius);
		ctx.arcTo(x + pillW, y + pillH, x, y + pillH, borderRadius);
		ctx.arcTo(x, y + pillH, x, y, borderRadius);
		ctx.arcTo(x, y, x + pillW, y, borderRadius);
		ctx.closePath();
		ctx.fill();

		// Pill border (blue tint)
		ctx.globalAlpha = alpha * 0.6;
		ctx.strokeStyle = "#4a6fa5";
		ctx.lineWidth = Math.max(1, scale);
		ctx.stroke();

		// Label text (white)
		ctx.globalAlpha = alpha;
		ctx.fillStyle = "#ffffff";
		ctx.fillText(event.label, x + padX, y + pillH / 2);

		offsetY = isBottom ? y - gap : y + pillH + gap;
	}

	ctx.restore();
}

/** Format a raw key event into a display label. */
export function formatKeystrokeLabel(e: KeyboardEvent): string | null {
	// Ignore lone modifiers
	if (["Control", "Meta", "Alt", "Shift", "CapsLock"].includes(e.key)) {
		return null;
	}

	const parts: string[] = [];
	if (e.metaKey) parts.push("⌘");
	if (e.ctrlKey) parts.push("Ctrl");
	if (e.altKey) parts.push("⌥");
	if (e.shiftKey && e.key.length > 1) parts.push("⇧");

	const key = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
	parts.push(key);

	return parts.join("+");
}
