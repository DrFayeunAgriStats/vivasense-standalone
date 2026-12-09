/**
 * Research Workspace entry for Basic Statistics → Descriptive Statistics v1.0.
 * Rendered only when VITE_DESCRIPTIVE_STATISTICS_V1 === "true". Visible at
 * every screen size, because the desktop sidebar is hidden on phones.
 */
import { Link } from "react-router-dom";
import { ArrowRight, BarChart3 } from "lucide-react";
import { DESCRIPTIVE_BETA_LABEL, DESCRIPTIVE_PATH } from "@/lib/descriptiveStatistics";

export function DescriptiveStatisticsCard() {
  return (
    <section aria-labelledby="descriptive-card-title" className="rounded-lg border border-border bg-card p-4" data-testid="workspace-descriptive-statistics">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <BarChart3 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 id="descriptive-card-title" className="text-[14px] font-semibold text-foreground">Descriptive Statistics</h2>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Summaries, frequencies, cross-tabs and graphs for any CSV or Excel file, overall or by group. No experimental design required.
            </p>
            <p data-testid="workspace-descriptive-beta-label" className="mt-1 text-[11.5px] text-muted-foreground">{DESCRIPTIVE_BETA_LABEL}</p>
          </div>
        </div>
        <Link to={DESCRIPTIVE_PATH} data-testid="workspace-descriptive-open"
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted sm:w-auto sm:shrink-0">
          Open Descriptive Statistics <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}

export default DescriptiveStatisticsCard;
