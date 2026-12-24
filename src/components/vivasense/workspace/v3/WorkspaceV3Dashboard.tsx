import { PlatformCitation } from "@/components/PlatformCitation";
/**
 * Workspace V3 dashboard body (no Layout wrapper) — the shared, canonical
 * research overview. Rendered in two places:
 *   • as the default overview inside /workspace (VivaSenseWorkspace "selection")
 *   • by the standalone /workspace-v2 route (thin Layout wrapper)
 *
 * Self-contained: fetches real data (Supabase studies + analysis_history),
 * derives workflow state, and navigates via /workspace's existing ?module=
 * deep-link. Nothing is fabricated.
 */
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, ScatterChart, Sparkles } from "lucide-react";
import { advancedBetaEnabled } from "@/lib/advancedRelease";
import { REGRESSION_PATH, regressionEnabled } from "@/lib/simpleRegression";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { listStudiesWithProgress } from "@/services/dataCapture/dataCaptureService";
import { listRecentAnalyses } from "@/services/history/historyService";
import { dismissOnboarding } from "@/services/preferences";
import { deriveWorkspaceState, type WorkspaceAction } from "@/lib/workspace/workflowState";
import { deriveStageDates } from "@/lib/workspace/stageDates";
import { WorkflowStepper } from "./WorkflowStepper";
import { ActiveStudyPanel } from "./ActiveStudyPanel";
import { OnboardingModules } from "./OnboardingModules";
import { RecentAnalysesV3 } from "./RecentAnalysesV3";
import { WorkspaceFooterMetrics } from "./WorkspaceFooterMetrics";
import { GeneralCorrelationCard } from "./GeneralCorrelationCard";
import { DescriptiveStatisticsCard } from "./DescriptiveStatisticsCard";
import { descriptiveEnabled } from "@/lib/descriptiveStatistics";
import { persistentRcbdAnalysisRunId } from "@/services/history/persistentReport";

/** Stepper stage key → the workspace action it triggers. */
const STAGE_ACTION: Record<string, WorkspaceAction> = {
  study: "create-study",
  "field-layout": "field-layout",
  "field-book": "data-capture",
  "data-collection": "data-capture",
  "dataset-upload": "start-analysis",
  descriptive: "start-analysis",
  anova: "start-analysis",
  "trait-rel": "advanced",
  advanced: "advanced",
  interpretation: "dashboard",
  report: "dashboard",
};

/** WorkspaceActions that map onto /workspace's ?module= deep-link. */
const ACTION_MODULE: Partial<Record<WorkspaceAction, "anova" | "advanced" | "field-layout">> = {
  "start-analysis": "anova",
  advanced: "advanced",
  "field-layout": "field-layout",
};

export function WorkspaceV3Dashboard() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [locallyDismissed, setLocallyDismissed] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["workspace-v3-data"],
    queryFn: async () => {
      const [studies, analyses] = await Promise.all([
        listStudiesWithProgress(),
        listRecentAnalyses(200),
      ]);
      return { studies, analyses };
    },
  });

  const studies = data?.studies ?? [];
  const analyses = data?.analyses ?? [];

  const derived = useMemo(() => {
    const state = deriveWorkspaceState(studies, analyses);
    const doneCount = state.stages.filter((s) => s.status === "done").length;
    const workflowPct = state.stages.length ? Math.round((doneCount / state.stages.length) * 100) : 0;

    const traitSet = new Set<string>();
    for (const a of analyses) for (const t of a.traits ?? []) traitSet.add(t);

    const runtimes = analyses.map((a) => a.execution_time_ms).filter((n): n is number => n != null && Number.isFinite(n));
    const avgRuntimeMs = runtimes.length ? runtimes.reduce((s, n) => s + n, 0) / runtimes.length : null;

    // Success only means the calculation completed; it is not publication approval.
    const successfulAnalyses = analyses.filter((a) => a.analysis_status === "success").length;
    const pending = analyses.length - successfulAnalyses;

    return {
      state,
      workflowPct,
      traitCount: traitSet.size,
      stageDates: deriveStageDates(analyses),
      avgRuntimeMs,
      successfulAnalyses,
      pending,
    };
  }, [studies, analyses]);

  const onboardingDismissed =
    locallyDismissed || Boolean((profile as { onboarding_dismissed?: boolean } | null)?.onboarding_dismissed);

  const handleAction = (action: WorkspaceAction) => {
    if (action === "create-study" || action === "data-capture") {
      navigate("/data-capture");
      return;
    }
    const mod = ACTION_MODULE[action];
    navigate(mod ? `/workspace?module=${mod}` : "/workspace");
  };

  const handleDismissOnboarding = () => {
    setLocallyDismissed(true);
    if (user?.id) void dismissOnboarding(user.id);
  };

  const recent = analyses.slice(0, 5);

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight text-foreground">Research Workspace</h1>
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">
            {isLoading ? (
              <span className="inline-block"><Skeleton className="h-4 w-56" /></span>
            ) : (
              <>
                {derived.state.analysisCount} {derived.state.analysisCount === 1 ? "analysis" : "analyses"} ·{" "}
                {derived.state.uniqueDatasets} {derived.state.uniqueDatasets === 1 ? "dataset" : "datasets"} ·{" "}
                {derived.traitCount} {derived.traitCount === 1 ? "trait" : "traits"}
              </>
            )}
          </p>
        </div>
        <Button size="sm" onClick={() => handleAction("start-analysis")} className="shrink-0">
          <Plus className="mr-1 h-4 w-4" /> New Analysis
        </Button>
      </header>

      {/* Released General Correlation: available on phones and during workspace loading. */}
      <div className="mb-3.5">
        {descriptiveEnabled && <div className="mb-3"><DescriptiveStatisticsCard /></div>}
        <GeneralCorrelationCard />
        {regressionEnabled && (
          <Button asChild variant="outline" className="mt-3 w-full sm:w-auto">
            <Link to={REGRESSION_PATH}>
              <ScatterChart className="h-4 w-4" aria-hidden="true" /> Open Simple Linear Regression
            </Link>
          </Button>
        )}
        {advancedBetaEnabled && (
          <Button asChild variant="outline" className="mt-3 w-full sm:w-auto">
            <Link to="/workspace?module=advanced">
              <Sparkles className="h-4 w-4" aria-hidden="true" /> Advanced Analytics — Experimental Beta
            </Link>
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
      ) : (
        <div className="space-y-3.5">
          <WorkflowStepper
            stages={derived.state.stages}
            stageDates={derived.stageDates}
            onNavigate={(key) => handleAction(STAGE_ACTION[key] ?? "dashboard")}
          />

          <ActiveStudyPanel
            state={derived.state}
            traitCount={derived.traitCount}
            workflowPct={derived.workflowPct}
            onAction={handleAction}
          />

          {!onboardingDismissed && (
            <OnboardingModules onNavigate={handleAction} onDismiss={handleDismissOnboarding} />
          )}

          <RecentAnalysesV3
            rows={recent}
            onOpen={(r) => {
              const runId = persistentRcbdAnalysisRunId(r);
              // A history row without a durable saved run must not open a blank setup form.
              if (!runId) return;
              navigate(`/workspace?resume_run=${encodeURIComponent(runId)}`);
            }}
            onViewAll={() => document.getElementById("research-dashboard")?.scrollIntoView({ behavior: "smooth" })}
          />

          <WorkspaceFooterMetrics
            successfulAnalyses={derived.successfulAnalyses}
            pending={derived.pending}
            studyCount={derived.state.studyCount}
            avgRuntimeMs={derived.avgRuntimeMs}
          />
        </div>
      )}
      <PlatformCitation />
    </div>
  );
}

export default WorkspaceV3Dashboard;
