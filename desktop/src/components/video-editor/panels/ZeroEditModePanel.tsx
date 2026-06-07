// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Zero-Edit Mode: one-click auto-polish and export

import { Lightning, SpinnerGap } from "@phosphor-icons/react";
import { Switch } from "@/components/ui/switch";

export interface ZeroEditConfig {
	enabled: boolean;
	/** Auto-apply smart silence trim before export */
	autoTrim: boolean;
	/** Auto-apply brand kit (background + colors) */
	autoBrand: boolean;
	/** Auto-apply zoom regions suggested by cursor telemetry */
	autoZoom: boolean;
	/** Auto-export to last-used preset immediately after recording stops */
	autoExport: boolean;
}

export const DEFAULT_ZERO_EDIT_CONFIG: ZeroEditConfig = {
	enabled: false,
	autoTrim: true,
	autoBrand: true,
	autoZoom: true,
	autoExport: false,
};

interface ZeroEditModePanelProps {
	config: ZeroEditConfig;
	onConfigChange: (config: ZeroEditConfig) => void;
	/** Called when user clicks "Apply Now" to run the pipeline on the current recording */
	onApplyNow?: () => void;
	isApplying?: boolean;
}

type ToggleRow = {
	key: keyof Omit<ZeroEditConfig, "enabled">;
	label: string;
	description: string;
};

const TOGGLE_ROWS: ToggleRow[] = [
	{
		key: "autoTrim",
		label: "Smart Silence Trim",
		description: "Remove long pauses and dead air automatically",
	},
	{
		key: "autoBrand",
		label: "Apply Brand Kit",
		description: "Use your saved background, colors, and fonts",
	},
	{
		key: "autoZoom",
		label: "Auto-Zoom",
		description: "Add cursor-following zoom regions",
	},
	{
		key: "autoExport",
		label: "Instant Export",
		description: "Export to last-used preset when recording stops",
	},
];

export function ZeroEditModePanel({
	config,
	onConfigChange,
	onApplyNow,
	isApplying = false,
}: ZeroEditModePanelProps) {
	const update = (patch: Partial<ZeroEditConfig>) =>
		onConfigChange({ ...config, ...patch });

	return (
		<div className="flex flex-col gap-4 text-sm">
			{/* Header */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<Lightning className="h-4 w-4 text-amber-400" weight="fill" />
					<span className="text-xs font-semibold text-foreground">Zero-Edit Mode</span>
				</div>
				<p className="text-[10px] text-muted-foreground leading-relaxed">
					Automatically polish and export recordings with one click. Competes directly with Loom's speed while looking 10× better.
				</p>
			</div>

			{/* Master toggle */}
			<div className="flex items-center justify-between rounded-xl border border-foreground/[0.07] bg-foreground/[0.03] px-3 py-2">
				<div className="flex flex-col gap-0.5">
					<span className="text-[11px] font-medium text-foreground">Enable Zero-Edit Mode</span>
					<span className="text-[10px] text-muted-foreground">Auto-run selected steps on every recording</span>
				</div>
				<Switch
					checked={config.enabled}
					onCheckedChange={(v) => update({ enabled: v })}
					className="scale-75 data-[state=checked]:bg-amber-500"
				/>
			</div>

			{/* Step toggles */}
			{config.enabled && (
				<div className="flex flex-col gap-2">
					{TOGGLE_ROWS.map((row) => (
						<div
							key={row.key}
							className="flex items-center justify-between rounded-xl border border-foreground/[0.07] bg-foreground/[0.03] px-3 py-2"
						>
							<div className="flex flex-col gap-0.5">
								<span className="text-[11px] font-medium text-foreground">{row.label}</span>
								<span className="text-[10px] text-muted-foreground">{row.description}</span>
							</div>
							<Switch
								checked={!!config[row.key]}
								onCheckedChange={(v) => update({ [row.key]: v })}
								className="scale-75 data-[state=checked]:bg-amber-500"
							/>
						</div>
					))}
				</div>
			)}

			{/* Apply Now button */}
			<button
				type="button"
				onClick={onApplyNow}
				disabled={isApplying}
				className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-[12px] font-semibold text-white shadow-sm transition-all hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed"
			>
				{isApplying ? (
					<SpinnerGap className="h-4 w-4 animate-spin" />
				) : (
					<Lightning className="h-4 w-4" weight="fill" />
				)}
				{isApplying ? "Applying…" : "Apply to Current Recording"}
			</button>
		</div>
	);
}
