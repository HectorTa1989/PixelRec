// Copyright (c) 2025 HectorTa1989. All rights reserved.
// PixelRec Desktop — Project Snapshots panel: named checkpoints for non-destructive editing

import { Camera, ClockCounterClockwise, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ProjectSnapshot } from "../projectPersistence";
import { deleteProjectSnapshot, saveProjectSnapshot, createProjectSnapshot } from "../projectPersistence";
import type { ProjectEditorState } from "../projectPersistence";

interface ProjectSnapshotsPanelProps {
	projectId: string;
	videoPath: string;
	editorState: Partial<ProjectEditorState>;
	snapshots: ProjectSnapshot[];
	onSnapshotsChange: (snapshots: ProjectSnapshot[]) => void;
	onRestoreSnapshot: (snapshot: ProjectSnapshot) => void;
}

export function ProjectSnapshotsPanel({
	projectId,
	videoPath,
	editorState,
	snapshots,
	onSnapshotsChange,
	onRestoreSnapshot,
}: ProjectSnapshotsPanelProps) {
	const [labelDraft, setLabelDraft] = useState("");

	function handleSave() {
		const label = labelDraft.trim() || `Snapshot ${new Date().toLocaleTimeString()}`;
		const snap = createProjectSnapshot(label, videoPath, editorState, projectId);
		saveProjectSnapshot(projectId, snap);
		onSnapshotsChange([snap, ...snapshots].slice(0, 20));
		setLabelDraft("");
	}

	function handleDelete(id: string) {
		deleteProjectSnapshot(projectId, id);
		onSnapshotsChange(snapshots.filter((s) => s.id !== id));
	}

	return (
		<div className="flex flex-col gap-3 text-sm">
			{/* Header */}
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<Camera className="h-4 w-4 text-sky-400" />
					<span className="text-xs font-semibold text-foreground">Project Snapshots</span>
				</div>
				<p className="text-[10px] text-muted-foreground leading-relaxed">
					Save named checkpoints of your current edit. Restore any snapshot instantly — no files duplicated.
				</p>
			</div>

			{/* Save row */}
			<div className="flex gap-2">
				<input
					type="text"
					placeholder="Snapshot name…"
					value={labelDraft}
					onChange={(e) => setLabelDraft(e.target.value)}
					onKeyDown={(e) => e.key === "Enter" && handleSave()}
					className="flex-1 rounded-lg border border-foreground/10 bg-foreground/5 px-2.5 py-1.5 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-sky-500/50"
				/>
				<Button
					type="button"
					onClick={handleSave}
					className="h-auto rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
				>
					Save
				</Button>
			</div>

			{/* Snapshot list */}
			{snapshots.length === 0 ? (
				<div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-foreground/10 py-6 text-center">
					<ClockCounterClockwise className="h-6 w-6 text-muted-foreground/40" />
					<span className="text-[10px] text-muted-foreground">No snapshots yet</span>
				</div>
			) : (
				<div className="flex flex-col gap-1.5">
					{snapshots.map((snap) => (
						<div
							key={snap.id}
							className="flex items-center gap-2 rounded-xl border border-foreground/[0.07] bg-foreground/[0.03] px-3 py-2"
						>
							<div className="flex flex-1 flex-col gap-0.5 min-w-0">
								<span className="truncate text-[11px] font-medium text-foreground">
									{snap.label}
								</span>
								<span className="text-[9px] text-muted-foreground">
									{new Date(snap.createdAt).toLocaleString()}
								</span>
							</div>
							<button
								type="button"
								onClick={() => onRestoreSnapshot(snap)}
								className="rounded-md bg-sky-600/15 px-2 py-1 text-[10px] font-semibold text-sky-400 hover:bg-sky-600/25 transition-colors"
							>
								Restore
							</button>
							<button
								type="button"
								onClick={() => handleDelete(snap.id)}
								className="rounded-md p-1 text-muted-foreground/50 hover:text-rose-400 transition-colors"
								aria-label="Delete snapshot"
							>
								<Trash className="h-3.5 w-3.5" />
							</button>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
