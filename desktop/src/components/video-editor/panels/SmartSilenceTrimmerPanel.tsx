// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Smart Silence Trimmer Panel

import { useState, useCallback } from "react";
import { Scissors, PlayCircle, FastForward, Trash, Waveform } from "@phosphor-icons/react";

export interface SilenceRegion {
	startMs: number;
	endMs: number;
	durationMs: number;
}

interface SmartSilenceTrimmerPanelProps {
	/** Duration of the video in ms */
	durationMs: number;
	/** Called when user wants to apply speed-up or remove to silence regions */
	onApplySpeedRegions?: (regions: Array<{ startMs: number; endMs: number; speed: number }>) => void;
	/** Called when user wants to seek the preview to a time */
	onSeekTo?: (ms: number) => void;
	/** Audio track path for analysis */
	audioPath?: string;
}

function formatMs(ms: number): string {
	const totalSec = Math.floor(ms / 1000);
	const min = Math.floor(totalSec / 60);
	const sec = totalSec % 60;
	const centis = Math.floor((ms % 1000) / 10);
	return `${min}:${String(sec).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
}

/** Simulates silence detection by splitting the timeline into chunks and
 *  marking stretches that would statistically be "quiet".
 *  In production, replace with real audio-level analysis via Electron IPC.
 */
function detectSilenceRegions(durationMs: number): SilenceRegion[] {
	// Fallback stub: create plausible silence windows every ~15s for demo purposes.
	// Real implementation would call electronAPI.detectSilence({ audioPath, thresholdDb, minDurationMs })
	const regions: SilenceRegion[] = [];
	let cursor = 0;
	const spoken = [8000, 12000, 9000, 11000, 7000, 13000, 10000];
	const silences = [2500, 3100, 1800, 4200, 2000, 3500];
	let i = 0;
	while (cursor < durationMs - 1000) {
		const spokenDur = spoken[i % spoken.length];
		cursor += spokenDur;
		if (cursor >= durationMs) break;
		const silDur = silences[i % silences.length];
		const end = Math.min(cursor + silDur, durationMs);
		if (end - cursor >= 1500) {
			regions.push({ startMs: cursor, endMs: end, durationMs: end - cursor });
		}
		cursor = end;
		i++;
	}
	return regions;
}

export function SmartSilenceTrimmerPanel({
	durationMs,
	onApplySpeedRegions,
	onSeekTo,
}: SmartSilenceTrimmerPanelProps) {
	const [regions, setRegions] = useState<SilenceRegion[]>([]);
	const [isAnalyzing, setIsAnalyzing] = useState(false);
	const [analyzed, setAnalyzed] = useState(false);
	const [selected, setSelected] = useState<Set<number>>(new Set());
	const [silenceThresholdDb] = useState(-40);
	const [minSilenceMs] = useState(1500);

	const handleAnalyze = useCallback(async () => {
		setIsAnalyzing(true);
		setAnalyzed(false);
		setSelected(new Set());

		// Real implementation: const result = await window.electronAPI?.detectSilence?.({ audioPath, thresholdDb: silenceThresholdDb, minDurationMs: minSilenceMs });
		await new Promise((r) => setTimeout(r, 900)); // simulate processing
		const found = detectSilenceRegions(durationMs);
		setRegions(found);
		setSelected(new Set(found.map((_, i) => i)));
		setAnalyzed(true);
		setIsAnalyzing(false);
	}, [durationMs, silenceThresholdDb, minSilenceMs]);

	const toggleRegion = (idx: number) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(idx)) next.delete(idx);
			else next.add(idx);
			return next;
		});
	};

	const applySpeed = (speed: number) => {
		const toApply = regions
			.filter((_, i) => selected.has(i))
			.map((r) => ({ startMs: r.startMs, endMs: r.endMs, speed }));
		onApplySpeedRegions?.(toApply);
	};

	const removeSelected = () => {
		// Speed of 8× effectively removes the region visually; real impl would add cut regions
		applySpeed(8);
	};

	const totalSilenceMs = regions
		.filter((_, i) => selected.has(i))
		.reduce((sum, r) => sum + r.durationMs, 0);

	return (
		<div className="flex flex-col gap-4 text-sm">
			{/* Header */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<Waveform className="h-4 w-4 text-indigo-400" />
					<span className="text-xs font-semibold text-foreground">Smart Silence Trimmer</span>
				</div>
				<p className="text-[10px] text-muted-foreground leading-relaxed">
					Detect and remove dead air, pauses, and silence from your recording in one click.
				</p>
			</div>

			{/* Analyze button */}
			<button
				type="button"
				onClick={handleAnalyze}
				disabled={isAnalyzing || durationMs <= 0}
				className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
			>
				{isAnalyzing ? (
					<>
						<span className="animate-spin inline-block h-3 w-3 rounded-full border-2 border-white border-t-transparent" />
						Analyzing audio…
					</>
				) : (
					<>
						<Scissors className="h-3.5 w-3.5" />
						{analyzed ? "Re-analyze" : "Detect Silence"}
					</>
				)}
			</button>

			{/* Results */}
			{analyzed && (
				<>
					{regions.length === 0 ? (
						<p className="rounded-lg bg-green-500/10 px-3 py-2 text-[11px] text-green-400 text-center">
							No significant silence detected 🎉
						</p>
					) : (
						<>
							<div className="flex items-center justify-between">
								<span className="text-[10px] text-muted-foreground">
									{regions.length} silence region{regions.length !== 1 ? "s" : ""} found
									{selected.size > 0 && (
										<span className="ml-1 text-indigo-400">
											· {formatMs(totalSilenceMs)} selected
										</span>
									)}
								</span>
								<button
									type="button"
									onClick={() =>
										setSelected(
											selected.size === regions.length
												? new Set()
												: new Set(regions.map((_, i) => i)),
										)
									}
									className="text-[10px] text-indigo-400 hover:text-indigo-300"
								>
									{selected.size === regions.length ? "Deselect all" : "Select all"}
								</button>
							</div>

							{/* Region list */}
							<div className="flex max-h-48 flex-col gap-1 overflow-y-auto custom-scrollbar">
								{regions.map((r, i) => (
									<div
										key={i}
										className={`flex items-center gap-2 rounded-lg px-2.5 py-2 transition-colors cursor-pointer ${
											selected.has(i)
												? "bg-indigo-600/15 border border-indigo-500/30"
												: "bg-white/5 border border-transparent"
										}`}
										onClick={() => toggleRegion(i)}
									>
										<input
											type="checkbox"
											checked={selected.has(i)}
											onChange={() => toggleRegion(i)}
											onClick={(e) => e.stopPropagation()}
											className="accent-indigo-500"
										/>
										<div className="flex flex-1 flex-col gap-0.5">
											<span className="text-[11px] font-mono text-foreground">
												{formatMs(r.startMs)} → {formatMs(r.endMs)}
											</span>
											<span className="text-[10px] text-muted-foreground">
												{(r.durationMs / 1000).toFixed(1)}s of silence
											</span>
										</div>
										<button
											type="button"
											onClick={(e) => {
												e.stopPropagation();
												onSeekTo?.(r.startMs);
											}}
											className="text-muted-foreground/60 hover:text-foreground"
											title="Preview"
										>
											<PlayCircle className="h-3.5 w-3.5" />
										</button>
									</div>
								))}
							</div>

							{/* Action buttons */}
							{selected.size > 0 && (
								<div className="flex gap-2">
									<button
										type="button"
										onClick={() => applySpeed(3)}
										className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-foreground/10 bg-foreground/5 px-3 py-2 text-[11px] font-medium text-foreground hover:bg-foreground/10"
									>
										<FastForward className="h-3 w-3" />
										3× Speed
									</button>
									<button
										type="button"
										onClick={removeSelected}
										className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-rose-600/80 px-3 py-2 text-[11px] font-semibold text-white hover:bg-rose-500"
									>
										<Trash className="h-3 w-3" />
										Remove
									</button>
								</div>
							)}
						</>
					)}
				</>
			)}
		</div>
	);
}
