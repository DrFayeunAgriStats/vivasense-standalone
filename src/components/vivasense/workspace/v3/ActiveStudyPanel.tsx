/**
 * Workspace V3 — latest VivaCollect study and its field-plot progress.
 * Account-level analysis history has no durable link to these study records,
 * so global run and dataset counts must not be attributed to this study.
 */
import { Lightbulb, ArrowRight, FolderKanban, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorkspaceState, WorkspaceAction } from "@/lib/workspace/workflowState";

interface Props {
  state: WorkspaceState;
  onAction: (action: WorkspaceAction) => void;
}

function ProgressRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const dash = `${(clamped / 100) * 100.5} 100.5`;
  return (
    <svg width="44" height="44" viewBox="0 0 40 40" className="shrink-0" role="img" aria-label={`${clamped}% of field plots completed`}>
      <circle cx="20" cy="20" r="16" fill="none" className="stroke-border" strokeWidth="3" />
      <circle
        cx="20" cy="20" r="16" fill="none"
        className="stroke-primary" strokeWidth="3" strokeLinecap="round"
        strokeDasharray={dash} transform="rotate(-90 20 20)"
      />
      <text x="20" y="21.5" textAnchor="middle" className="fill-foreground font-mono" fontSize="10" fontWeight={700}>
        {clamped}%
      </text>
    </svg>
  );
}

function Dot() {
  return <span className="text-border" aria-hidden>·</span>;
}

export function ActiveStudyPanel({ state, onAction }: Props) {
  const study = state.activeStudy;

  // Empty state — field collection is optional for existing datasets.
  if (!study) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/70 bg-amber-50 px-4 py-3 dark:border-amber-800/60 dark:bg-amber-950/30">
        <div className="flex items-center gap-2">
          <Zap className="h-3.5 w-3.5 text-amber-600 dark:text-amber-500" />
          <span className="text-sm text-amber-900 dark:text-amber-200">
            <><strong>No VivaCollect study yet.</strong> Create one if you need to collect field observations. Existing analysis history is separate.</>
          </span>
        </div>
        <Button size="sm" variant="outline" onClick={() => onAction("create-study")} className="border-amber-300 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:text-amber-200">
          Create Field Study
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center">
      <div className="flex flex-1 items-center gap-4">
        <ProgressRing pct={study.progress} />
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-primary">Latest VivaCollect study</p>
          <p className="flex items-center gap-1.5 text-[15px] font-bold tracking-tight text-foreground">
            <FolderKanban className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">{study.title}</span>
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
            {study.crop && <><span className="capitalize">{study.crop}</span><Dot /></>}
            <span><strong className="text-foreground">{study.completed_plots}/{study.total_plots}</strong> plots completed</span>
            <span>Field-data progress only; analysis history is separate.</span>
          </div>
        </div>
      </div>

      {/* Open the existing field-data workspace. */}
      <button
        type="button"
        onClick={() => onAction("data-capture")}
        className="flex shrink-0 items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3.5 py-2 text-left outline-none transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-primary" />
        <span className="min-w-0">
          <span className="block text-[9px] font-semibold uppercase tracking-[0.05em] text-primary">Field data</span>
          <span className="block truncate text-[12px] font-semibold text-foreground">Open VivaCollect</span>
        </span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-primary" />
      </button>
    </div>
  );
}
