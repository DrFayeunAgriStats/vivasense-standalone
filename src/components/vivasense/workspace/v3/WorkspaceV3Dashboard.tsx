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
import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus, ScatterChart, Sparkles, FlaskConical, LayoutGrid, BookOpen, ClipboardList, ArrowRight } from "lucide-react";
import { advancedBetaEnabled } from "@/lib/advancedRelease";
import { REGRESSION_PATH, regressionEnabled } from "@/lib/simpleRegression";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listStudiesWithProgress } from "@/services/dataCapture/dataCaptureService";
import { listRecentAnalyses } from "@/services/history/historyService";
import { deriveWorkspaceState, type WorkspaceAction } from "@/lib/workspace/workflowState";
import { deriveStageDates } from "@/lib/workspace/stageDates";
import { WorkflowStepper } from "./WorkflowStepper";
import { ActiveStudyPanel } from "./ActiveStudyPanel";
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
  "dataset-upload": "choose-method",
  descriptive: "choose-method",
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

    const traitSet = new Set<string>();
    for (const a of analyses) for (const t of a.traits ?? []) traitSet.add(t);

    const runtimes = analyses.map((a) => a.execution_time_ms).filter((n): n is number => n != null && Number.isFinite(n));
    const avgRuntimeMs = runtimes.length ? runtimes.reduce((s, n) => s + n, 0) / runtimes.length : null;

    // Success only means the calculation completed; it is not publication approval.
    const successfulAnalyses = analyses.filter((a) => a.analysis_status === "success").length;
    const failed = analyses.filter((a) => a.analysis_status === "failure").length;

    return {
      state,
      traitCount: traitSet.size,
      stageDates: deriveStageDates(analyses.filter(a => a.analysis_status === "success")),
      avgRuntimeMs,
      successfulAnalyses,
      failed,
    };
  }, [studies, analyses]);

  const openMethodGuide = () => {
    const guide = document.getElementById("analysis-method-guide");
    guide?.focus();
    guide?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  };
  const handleAction = (action: WorkspaceAction) => {
    if (action === "choose-method") { openMethodGuide(); return; }
    if (action === "create-study" || action === "data-capture") {
      navigate("/data-capture");
      return;
    }
    const mod = ACTION_MODULE[action];
    navigate(mod ? `/workspace?module=${mod}` : "/workspace");
  };

  const recent = analyses.slice(0, 5);

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1000px] px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight text-foreground">Research Workspace</h1>
          <div className="mt-0.5 text-[12.5px] text-muted-foreground">
            {isLoading ? (
              <Skeleton className="h-4 w-56" />
            ) : (
              <>
                Recent account history (up to 200 runs): {derived.state.analysisCount} {derived.state.analysisCount === 1 ? "run" : "runs"} ·{" "}
                {derived.state.uniqueDatasets} distinct dataset {derived.state.uniqueDatasets === 1 ? "name" : "names"} ·{" "}
                {derived.traitCount} distinct trait {derived.traitCount === 1 ? "name" : "names"}
              </>
            )}
          </div>
        </div>
        <Button size="sm" onClick={openMethodGuide} className="shrink-0">
          <Plus className="mr-1 h-4 w-4" /> New Analysis
        </Button>
      </header>

      <section id="analysis-method-guide" tabIndex={-1} aria-labelledby="method-guide-title" className="mb-4 scroll-mt-4 space-y-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div>
          <h2 id="method-guide-title" className="text-base font-semibold text-foreground">What would you like to investigate?</h2>
          <p className="text-xs text-muted-foreground">Choose a starting point by research question. Confirm the design and assumptions in the selected module; these links do not recommend a statistical model.</p>
        </div>
        {descriptiveEnabled && <DescriptiveStatisticsCard />}
        <GeneralCorrelationCard />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <MethodLink icon={FlaskConical} to="/workspace?module=anova" title="Compare treatments or genotypes" detail="ANOVA & mean separation · select the actual experimental design." status="Early access" />
          <MethodLink icon={LayoutGrid} to="/workspace?module=field-layout" title="Design an experiment" detail="Field layout and randomisation for a planned experiment." status="Available" />
          <MethodLink icon={ClipboardList} to="/data-capture" title="Collect field data" detail="VivaCollect · record observations by study and plot." status="Available" />
          {regressionEnabled && <MethodLink icon={ScatterChart} to={REGRESSION_PATH} title="Model a relationship" detail="Simple linear regression · one predictor and one response." status="Available" />}
          {advancedBetaEnabled && <MethodLink icon={Sparkles} to="/workspace?module=advanced" title="Explore advanced methods" detail="Multivariate and genotype-by-environment methods, subject to release controls." status="Experimental Beta — scientific validation in progress" />}
          <a href="/learning/weekly" className={methodLinkClass}>
            <BookOpen className="h-5 w-5 shrink-0 text-primary" aria-hidden="true"/>
            <span className="min-w-0 flex-1"><strong className="block text-sm">Learn and practise</strong><span className="block text-xs text-muted-foreground">VivaSense Weekly · tutorials and practice datasets.</span></span>
            <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true"/>
          </a>
        </div>
        <p className="text-[11px] text-muted-foreground">Availability describes access, not scientific certification. Review each module’s scope and validation notice.</p>
      </section>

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
            onAction={handleAction}
          />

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
            failed={derived.failed}
            studyCount={derived.state.studyCount}
            avgRuntimeMs={derived.avgRuntimeMs}
          />
        </div>
      )}
    </div>
  );
}

const methodLinkClass = "flex min-w-0 items-start gap-3 rounded-lg border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
function MethodLink({ icon: Icon, to, title, detail, status }: { icon: typeof FlaskConical; to: string; title: string; detail: string; status: string }) {
  return (
    <Link to={to} className={methodLinkClass}>
      <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden="true"/>
      <span className="min-w-0 flex-1"><strong className="block text-sm">{title}</strong><span className="block text-xs text-muted-foreground">{detail}</span><span className="mt-1 block text-[11px] font-medium text-muted-foreground">{status}</span></span>
      <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true"/>
    </Link>
  );
}

export default WorkspaceV3Dashboard;
