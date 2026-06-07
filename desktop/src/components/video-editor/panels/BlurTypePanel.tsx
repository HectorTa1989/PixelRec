// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Extended blur settings: mosaic mode, oval shape, freehand draw toggle

import { cn } from "@/lib/utils";
import type { BlurData, BlurFillColor, BlurShape, BlurType } from "../types";

interface BlurTypePanelProps {
	blurData: BlurData;
	onChange: (data: BlurData) => void;
}

const BLUR_TYPES: { id: BlurType; label: string; icon: string }[] = [
	{ id: "blur", label: "Blur", icon: "◈" },
	{ id: "mosaic", label: "Mosaic", icon: "⊞" },
];

const BLUR_SHAPES: { id: BlurShape; label: string }[] = [
	{ id: "rectangle", label: "Rect" },
	{ id: "oval", label: "Oval" },
	{ id: "freehand", label: "Free" },
];

const FILL_COLORS: { id: BlurFillColor; label: string; swatch: string }[] = [
	{ id: "none", label: "None", swatch: "bg-transparent border border-foreground/20" },
	{ id: "white", label: "White", swatch: "bg-white" },
	{ id: "black", label: "Black", swatch: "bg-black" },
];

export function BlurTypePanel({ blurData, onChange }: BlurTypePanelProps) {
	const type = blurData.type ?? "blur";
	const shape = blurData.shape ?? "rectangle";
	const fillColor = blurData.fillColor ?? "none";
	const intensity = blurData.intensity ?? 12;
	const blockSize = blurData.blockSize ?? 12;

	const update = (patch: Partial<BlurData>) => onChange({ ...blurData, ...patch });

	return (
		<div className="flex flex-col gap-3 text-sm">
			{/* Type */}
			<div className="flex flex-col gap-1">
				<span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
					Type
				</span>
				<div className="flex gap-1.5">
					{BLUR_TYPES.map((t) => (
						<button
							key={t.id}
							type="button"
							onClick={() => update({ type: t.id })}
							className={cn(
								"flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold transition-colors",
								type === t.id
									? "bg-violet-600 text-white"
									: "bg-foreground/5 text-foreground/60 hover:bg-foreground/10",
							)}
						>
							<span>{t.icon}</span>
							{t.label}
						</button>
					))}
				</div>
			</div>

			{/* Shape */}
			<div className="flex flex-col gap-1">
				<span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
					Shape
				</span>
				<div className="grid grid-cols-3 gap-1">
					{BLUR_SHAPES.map((s) => (
						<button
							key={s.id}
							type="button"
							onClick={() => update({ shape: s.id })}
							className={cn(
								"rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
								shape === s.id
									? "bg-violet-600 text-white"
									: "bg-foreground/5 text-foreground/60 hover:bg-foreground/10",
							)}
						>
							{s.label}
						</button>
					))}
				</div>
				{shape === "freehand" && (
					<p className="text-[10px] text-amber-400 mt-0.5">
						Draw on the canvas to define the blur region.
					</p>
				)}
			</div>

			{/* Intensity (gaussian blur) or block size (mosaic) */}
			{type === "blur" ? (
				<div className="flex items-center gap-2">
					<span className="text-[10px] text-muted-foreground w-16 shrink-0">Intensity</span>
					<input
						type="range"
						min={2}
						max={40}
						step={1}
						value={intensity}
						onChange={(e) => update({ intensity: Number(e.target.value) })}
						className="flex-1 accent-violet-500"
					/>
					<span className="w-6 text-right text-[11px] tabular-nums text-muted-foreground">
						{intensity}
					</span>
				</div>
			) : (
				<div className="flex items-center gap-2">
					<span className="text-[10px] text-muted-foreground w-16 shrink-0">Block size</span>
					<input
						type="range"
						min={4}
						max={48}
						step={2}
						value={blockSize}
						onChange={(e) => update({ blockSize: Number(e.target.value) })}
						className="flex-1 accent-violet-500"
					/>
					<span className="w-6 text-right text-[11px] tabular-nums text-muted-foreground">
						{blockSize}
					</span>
				</div>
			)}

			{/* Fill color */}
			<div className="flex flex-col gap-1">
				<span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
					Fill
				</span>
				<div className="flex gap-2">
					{FILL_COLORS.map((c) => (
						<button
							key={c.id}
							type="button"
							onClick={() => update({ fillColor: c.id })}
							title={c.label}
							className={cn(
								"flex h-7 w-7 items-center justify-center rounded-full transition-all",
								c.swatch,
								fillColor === c.id
									? "ring-2 ring-violet-500 ring-offset-1 ring-offset-background"
									: "",
							)}
						/>
					))}
				</div>
			</div>
		</div>
	);
}
