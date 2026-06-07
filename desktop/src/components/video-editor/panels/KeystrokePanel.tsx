// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Keystroke display overlay settings panel

import { useState, useEffect, useRef } from "react";
import { Keyboard } from "@phosphor-icons/react";
import { Switch } from "@/components/ui/switch";
import type {
	KeystrokeEvent,
	KeystrokeOverlayConfig,
} from "../videoPlayback/keystrokeOverlay";
import {
	DEFAULT_KEYSTROKE_CONFIG,
	formatKeystrokeLabel,
} from "../videoPlayback/keystrokeOverlay";

interface KeystrokePanelProps {
	config: KeystrokeOverlayConfig;
	onConfigChange: (config: KeystrokeOverlayConfig) => void;
	/** Pass recorded events up to parent for rendering in VideoPlayback */
	onEventsChange?: (events: KeystrokeEvent[]) => void;
}

type Position = KeystrokeOverlayConfig["position"];

const POSITIONS: { id: Position; label: string }[] = [
	{ id: "bottom-left", label: "↙ Bottom Left" },
	{ id: "bottom-right", label: "↘ Bottom Right" },
	{ id: "top-left", label: "↖ Top Left" },
	{ id: "top-right", label: "↗ Top Right" },
];

export function KeystrokePanel({
	config,
	onConfigChange,
	onEventsChange,
}: KeystrokePanelProps) {
	const [events, setEvents] = useState<KeystrokeEvent[]>([]);
	const [isCapturing, setIsCapturing] = useState(false);
	const startTimeRef = useRef<number>(Date.now());

	// Listen for keystrokes when capturing
	useEffect(() => {
		if (!isCapturing) return;
		startTimeRef.current = Date.now();
		setEvents([]);

		function onKeyDown(e: KeyboardEvent) {
			const label = formatKeystrokeLabel(e);
			if (!label) return;
			const timeMs = Date.now() - startTimeRef.current;
			const event: KeystrokeEvent = {
				timeMs,
				keys: [e.key],
				label,
			};
			setEvents((prev) => {
				const next = [...prev, event];
				onEventsChange?.(next);
				return next;
			});
		}

		window.addEventListener("keydown", onKeyDown, { capture: true });
		return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
	}, [isCapturing, onEventsChange]);

	const update = (patch: Partial<KeystrokeOverlayConfig>) =>
		onConfigChange({ ...config, ...patch });

	return (
		<div className="flex flex-col gap-4 text-sm">
			{/* Header */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<Keyboard className="h-4 w-4 text-violet-400" />
					<span className="text-xs font-semibold text-foreground">Keystroke Display</span>
				</div>
				<p className="text-[10px] text-muted-foreground leading-relaxed">
					Show keyboard shortcuts as animated badges over the video — great for tutorials.
				</p>
			</div>

			{/* Enable toggle */}
			<div className="flex items-center justify-between rounded-xl border border-foreground/[0.07] bg-foreground/[0.03] px-3 py-2">
				<div className="flex flex-col gap-0.5">
					<span className="text-[11px] font-medium text-foreground">Show keystrokes</span>
					<span className="text-[10px] text-muted-foreground">Render badges on video</span>
				</div>
				<Switch
					checked={config.enabled}
					onCheckedChange={(v) => update({ enabled: v })}
					className="scale-75 data-[state=checked]:bg-violet-600"
				/>
			</div>

			{config.enabled && (
				<>
					{/* Position picker */}
					<div className="flex flex-col gap-1.5">
						<span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							Position
						</span>
						<div className="grid grid-cols-2 gap-1.5">
							{POSITIONS.map((p) => (
								<button
									key={p.id}
									type="button"
									onClick={() => update({ position: p.id })}
									className={`rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
										config.position === p.id
											? "bg-violet-600/80 text-white"
											: "bg-white/5 text-foreground/60 hover:bg-white/10"
									}`}
								>
									{p.label}
								</button>
							))}
						</div>
					</div>

					{/* Duration */}
					<div className="flex items-center justify-between">
						<span className="text-[11px] text-foreground/70">Display duration</span>
						<div className="flex items-center gap-2">
							<input
								type="range"
								min={500}
								max={3000}
								step={100}
								value={config.displayDurationMs}
								onChange={(e) => update({ displayDurationMs: Number(e.target.value) })}
								className="w-28"
							/>
							<span className="w-12 text-right text-[11px] text-muted-foreground">
								{(config.displayDurationMs / 1000).toFixed(1)}s
							</span>
						</div>
					</div>

					{/* Opacity */}
					<div className="flex items-center justify-between">
						<span className="text-[11px] text-foreground/70">Opacity</span>
						<div className="flex items-center gap-2">
							<input
								type="range"
								min={0.2}
								max={1}
								step={0.05}
								value={config.opacity ?? 0.9}
								onChange={(e) => update({ opacity: Number(e.target.value) })}
								className="w-28"
							/>
							<span className="w-12 text-right text-[11px] text-muted-foreground">
								{Math.round((config.opacity ?? 0.9) * 100)}%
							</span>
						</div>
					</div>

					{/* Capture test */}
					<div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-3 flex flex-col gap-2">
						<div className="flex items-center justify-between">
							<span className="text-[11px] font-medium text-foreground">Live capture</span>
							<button
								type="button"
								onClick={() => setIsCapturing((v) => !v)}
								className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
									isCapturing
										? "bg-rose-600 text-white"
										: "bg-violet-600 text-white hover:bg-violet-500"
								}`}
							>
								{isCapturing ? "Stop" : "Start"}
							</button>
						</div>
						{isCapturing && (
							<p className="text-[10px] text-amber-400">
								Press any shortcut on your keyboard to test…
							</p>
						)}
						{events.length > 0 && (
							<div className="flex flex-wrap gap-1">
								{events.slice(-8).map((ev, i) => (
									<span
										key={i}
										className="rounded-md bg-violet-600/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-300"
									>
										{ev.label}
									</span>
								))}
							</div>
						)}
					</div>
				</>
			)}
		</div>
	);
}

export { DEFAULT_KEYSTROKE_CONFIG };
export type { KeystrokeOverlayConfig, KeystrokeEvent };
