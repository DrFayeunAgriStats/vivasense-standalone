/**
 * Research Workspace — pure derivation of workflow state and the recommended
 * next action from REAL data (studies + analysis_history rows). No guessing:
 * every signal comes from data the caller fetched via existing services.
 */
import type { StudyWithProgress } from "@/types/dataCapture";
import type { AnalysisHistoryRecord } from "@/services/history/historyTypes";

export type StageStatus = "done" | "current" | "upcoming";

export type WorkspaceAction =
  | "choose-method" | "create-study" | "field-layout" | "data-capture" | "start-analysis" | "advanced" | "dashboard";

export interface WorkflowStage {
  key: string;
  label: string;
  status: StageStatus;
}

export interface RecommendedAction {
  title: string;
  description: string;
  cta: string;
  action: WorkspaceAction;
}

/** The canonical research pipeline (labels only; ordering is fixed). */
const PIPELINE: { key: string; label: string }[] = [
  { key: "study", label: "Study" },
  { key: "field-layout", label: "Field Layout" },
  { key: "field-book", label: "Field Book" },
  { key: "data-collection", label: "Data Collection" },
  { key: "dataset-upload", label: "Dataset Upload" },
  { key: "descriptive", label: "Descriptive Stats" },
  { key: "anova", label: "ANOVA" },
  { key: "interpretation", label: "Interpretation" },
  { key: "report", label: "Report" },
];

export interface WorkspaceState {
  activeStudy: StudyWithProgress | null;
  studyCount: number;
  analysisCount: number;
  uniqueDatasets: number;
  stages: WorkflowStage[];
  recommended: RecommendedAction;
}

/** Derive everything the workspace header shows from real fetched data. */
export function deriveWorkspaceState(
  studies: StudyWithProgress[],
  analyses: AnalysisHistoryRecord[],
): WorkspaceState {
  const types = new Set(analyses.filter(a => a.analysis_status === "success").map((a) => a.analysis_type));
  const has = (t: string) => types.has(t);

  const hasStudies = studies.length > 0;
  const hasDatasetEvidence = analyses.some(a => Boolean(a.dataset_name || a.dataset_token));
  const uniqueDatasets = new Set(analyses.map((a) => a.dataset_name).filter(Boolean)).size;

  // Which pipeline stages have real evidence of completion.
  const done = new Set<string>();
  if (hasStudies) done.add("study");
  if (hasDatasetEvidence) done.add("dataset-upload");
  if (has("descriptive") || has("descriptive_statistics")) done.add("descriptive");
  if (has("anova")) done.add("anova");

  // Optional navigation guidance, never a claim that a study is complete.
  const recommended = recommend(hasStudies, types.size > 0);
  const currentKey = recommendedStageKey(recommended.action);

  const stages: WorkflowStage[] = PIPELINE.map((s) => ({
    key: s.key,
    label: s.label,
    status: done.has(s.key) ? "done" : s.key === currentKey ? "current" : "upcoming",
  }));

  return {
    activeStudy: studies[0] ?? null, // listStudiesWithProgress returns newest-first
    studyCount: studies.length,
    analysisCount: analyses.length,
    uniqueDatasets,
    stages,
    recommended,
  };
}

function recommend(hasStudies: boolean, hasSuccessfulAnalyses: boolean): RecommendedAction {
  if (!hasStudies) {
    return { title: "Organize field data (optional)", description: "Create a VivaCollect study if you need to collect plot observations.", cta: "Create Field Study", action: "create-study" };
  }
  if (!hasSuccessfulAnalyses) {
    return { title: "Choose a method", description: "Choose the analysis that fits your research question and design.", cta: "Choose an analysis", action: "choose-method" };
  }
  return { title: "Review recorded results", description: "Check available saved results and reports; a history record is not evidence that a study is complete.", cta: "Review history", action: "dashboard" };
}
function recommendedStageKey(action: WorkspaceAction): string {
  switch (action) {
    case "create-study": return "study";
    case "field-layout": return "field-layout";
    case "data-capture": return "data-collection";
    case "start-analysis": return "anova";
    case "choose-method": return "";
    case "advanced": return "advanced";
    case "dashboard": return "";
    default: return "";
  }
}
