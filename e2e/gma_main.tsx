// TEST-ONLY harness (not part of the production build): mounts the REAL Generation Mean Analysis module against a
// REAL backend (VITE_API_URL). Used where an authenticated staging stack is unavailable; it does not exercise the
// Supabase auth guard or usage RPCs (see e2e/gma_release.mjs for what is and is not covered).
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { GenerationMeanAnalysis } from "@/components/vivasense/gma/GenerationMeanAnalysis";
import "@/index.css";

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}><BrowserRouter>
    <div className="mx-auto max-w-6xl p-3 md:p-6"><GenerationMeanAnalysis experimentalAvailable={new URLSearchParams(location.search).get("experimental") === "1"} /></div><Toaster />
  </BrowserRouter></QueryClientProvider>
);
