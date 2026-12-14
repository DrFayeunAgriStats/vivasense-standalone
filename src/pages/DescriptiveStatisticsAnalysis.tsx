import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Layout } from "@/components/layout/Layout";
import { DESCRIPTIVE_BETA_LABEL, DESCRIPTIVE_SCOPE } from "@/lib/descriptiveStatistics";
import { DescriptiveStatisticsWorkspace } from "@/components/vivasense/descriptive/DescriptiveStatisticsWorkspace";

export default function DescriptiveStatisticsAnalysis() {
  return (
    <Layout>
      <div className="mx-auto w-full max-w-5xl space-y-5 p-4 md:p-8">
        <Link to="/workspace" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Research Workspace
        </Link>
        <header className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Basic Statistics</p>
          <h1 className="text-2xl font-semibold">Descriptive Statistics</h1>
          <p data-testid="descriptive-beta-label"
            className="inline-block rounded-full border border-border px-2.5 py-0.5 text-[11.5px] text-muted-foreground">
            {DESCRIPTIVE_BETA_LABEL}
          </p>
          <p className="text-sm text-muted-foreground">
            Counts, centre, spread, shape, percentiles, frequencies and cross-tabulations for any dataset, overall or by group.
            No experimental design is required.
          </p>
          <p className="text-sm text-muted-foreground">{DESCRIPTIVE_SCOPE}</p>
        </header>
        <DescriptiveStatisticsWorkspace />
      </div>
    </Layout>
  );
}
