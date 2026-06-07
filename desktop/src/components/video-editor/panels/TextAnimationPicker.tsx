// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Text animation preset picker for annotation regions

import type React from "react";
import { cn } from "@/lib/utils";
import type { AnnotationTextAnimation } from "../types";

interface TextAnimationPickerProps {
	value: AnnotationTextAnimation;
	onChange: (anim: AnnotationTextAnimation) => void;
}

const ANIMATIONS: {
	id: AnnotationTextAnimation;
	label: string;
	preview: string;
}[] = [
	{ id: "none", label: "None", preview: "—" },
	{ id: "fade", label: "Fade", preview: "α→" },
	{ id: "rise", label: "Rise", preview: "↑" },
	{ id: "pop", label: "Pop", preview: "✦" },
	{ id: "slide-left", label: "Slide", preview: "←" },
	{ id: "typewriter", label: "Type", preview: "|_" },
	{ id: "pulse", label: "Pulse", preview: "◉" },
];

export function TextAnimationPicker({ value, onChange }: TextAnimationPickerProps) {
	return (
		<div className="flex flex-col gap-1.5">
			<span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
				Entrance Animation
			</span>
			<div className="grid grid-cols-4 gap-1">
				{ANIMATIONS.map((anim) => (
					<button
						key={anim.id}
						type="button"
						onClick={() => onChange(anim.id)}
						title={anim.label}
						className={cn(
							"flex flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-center transition-colors",
							value === anim.id
								? "bg-violet-600 text-white"
								: "bg-foreground/5 text-foreground/60 hover:bg-foreground/10",
						)}
					>
						<span className="text-base leading-none">{anim.preview}</span>
						<span className="text-[9px] font-medium">{anim.label}</span>
					</button>
				))}
			</div>
		</div>
	);
}

/** Returns a CSS animation string for the given preset, applied to the annotation DOM element. */
export function getTextAnimationCSS(
	anim: AnnotationTextAnimation,
	durationMs = 400,
): React.CSSProperties {
	if (anim === "none") return {};
	const dur = `${durationMs}ms`;
	switch (anim) {
		case "fade":
			return { animation: `pixelrec-fade-in ${dur} ease-out both` };
		case "rise":
			return { animation: `pixelrec-rise ${dur} ease-out both` };
		case "pop":
			return { animation: `pixelrec-pop ${dur} cubic-bezier(0.175, 0.885, 0.32, 1.275) both` };
		case "slide-left":
			return { animation: `pixelrec-slide-left ${dur} ease-out both` };
		case "typewriter":
			return { animation: `pixelrec-typewriter ${dur} steps(20, end) both` };
		case "pulse":
			return { animation: `pixelrec-pulse ${durationMs * 2}ms ease-in-out infinite alternate` };
		default:
			return {};
	}
}

