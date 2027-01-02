import { describe, expect, it } from "vitest";
import { deriveWorkspaceState } from "./workflowState";
import type { AnalysisHistoryRecord } from "@/services/history/historyTypes";
import type { StudyWithProgress } from "@/types/dataCapture";

const study = {id:"study-1", title:"Field trial", progress:25, total_plots:12, completed_plots:3} as StudyWithProgress;
const row = (analysis_type: string, analysis_status: "success" | "failure", dataset_name = "sample.csv") =>
  ({analysis_type, analysis_status, dataset_name} as AnalysisHistoryRecord);

describe("workspace stage evidence", () => {
  it("does not mark descriptive work complete based on ANOVA or failed runs", () => {
    const state = deriveWorkspaceState([study], [row("anova", "success"), row("descriptive_statistics", "failure")]);
    expect(state.stages.find(s => s.key === "anova")?.status).toBe("done");
    expect(state.stages.find(s => s.key === "descriptive")?.status).not.toBe("done");
  });
  it("does not mark a failed ANOVA complete or require a specific method", () => {
    const state = deriveWorkspaceState([study], [row("anova", "failure")]);
    expect(state.stages.find(s => s.key === "anova")?.status).not.toBe("done");
    expect(state.recommended.action).toBe("choose-method");
  });
  it("uses only real descriptive history evidence", () => {
    const state = deriveWorkspaceState([], [row("descriptive_statistics", "success")]);
    expect(state.stages.find(s => s.key === "descriptive")?.status).toBe("done");
    expect(state.stages.find(s => s.key === "anova")?.status).not.toBe("done");
    expect(state.activeStudy).toBeNull();
  });
});
