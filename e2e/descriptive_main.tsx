// TEST-ONLY harness (not part of the production build): mounts the REAL Descriptive Statistics
// workspace against a REAL backend (VITE_API_URL) without the auth/Supabase shell.
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { DescriptiveStatisticsWorkspace } from "@/components/vivasense/descriptive/DescriptiveStatisticsWorkspace";
import { DESCRIPTIVE_SCOPE } from "@/lib/descriptiveStatistics";
import "@/index.css";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <div className="mx-auto w-full max-w-5xl space-y-5 p-4 md:p-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Basic Statistics</p>
        <h1 className="text-2xl font-semibold">Descriptive Statistics</h1>
        <p className="text-sm text-muted-foreground">{DESCRIPTIVE_SCOPE}</p>
      </header>
      <DescriptiveStatisticsWorkspace />
    </div>
  </BrowserRouter>,
);
