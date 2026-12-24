import { PLATFORM_CITATION } from "@/lib/platformCitation";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { recordActivity } from "@/services/activityService";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { VivaSenseAuthGuard } from "@/components/vivasense/VivaSenseAuthGuard";
import VivaSenseAuth from "@/pages/VivaSenseAuth";
import VivaSenseWorkspace from "@/pages/VivaSenseWorkspace";
import GeneralCorrelationAnalysis from "@/pages/GeneralCorrelationAnalysis";
import SimpleRegressionAnalysis from "@/pages/SimpleRegressionAnalysis";
import { REGRESSION_PATH, regressionEnabled } from "@/lib/simpleRegression";
import DescriptiveStatisticsAnalysis from "@/pages/DescriptiveStatisticsAnalysis";
import { DESCRIPTIVE_PATH, descriptiveEnabled } from "@/lib/descriptiveStatistics";
import DataCapture from "@/pages/DataCapture";
import HelpLearning from "@/pages/HelpLearning";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "sonner";

import { AskVivaSense } from "@/components/help/AskVivaSense";

const queryClient = new QueryClient();

function SupportPilot() {
  const { user, loading } = useAuth();
  return user && !loading ? <AskVivaSense key={user.id} /> : null;
}

function UsageVisit() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const previous = useRef("");
  useEffect(() => {
    if (!user) { previous.current = ""; return; }
    const key = `${user.id}:${pathname}`;
    if (previous.current === key) return;
    previous.current = key;
    const module = pathname.startsWith("/relationship-analysis/general") ? "correlation"
      : pathname.startsWith("/relationship-analysis/regression") ? "regression"
      : pathname.startsWith("/basic-statistics/descriptive") ? "descriptive_statistics"
      : pathname.startsWith("/data-capture") ? "data_capture" : "workspace";
    void recordActivity(module, "visit", crypto.randomUUID());
  }, [user?.id, pathname]);
  return null;
}

function PrintCitation() {
  const { pathname } = useLocation();
  if (!/^\/(workspace|relationship-analysis|basic-statistics)(\/|$)/.test(pathname)) return null;
  return (
    <footer className="hidden print:block break-inside-avoid border-t mt-6 pt-3 text-sm">
      <strong>Cite VivaSense</strong>
      <p>{PLATFORM_CITATION}</p>
    </footer>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <UsageVisit />
          <Routes>
            <Route path="/auth" element={<VivaSenseAuth />} />
            <Route
              path="/workspace"
              element={
                <VivaSenseAuthGuard>
                  <VivaSenseWorkspace />
                </VivaSenseAuthGuard>
              }
            />
            <Route
              path="/relationship-analysis/general"
              element={
                <VivaSenseAuthGuard>
                  <GeneralCorrelationAnalysis />
                </VivaSenseAuthGuard>
              }
            />
            {regressionEnabled && (
              <Route path={REGRESSION_PATH} element={<VivaSenseAuthGuard><SimpleRegressionAnalysis /></VivaSenseAuthGuard>} />
            )}
            {descriptiveEnabled && (
              <Route path={DESCRIPTIVE_PATH} element={<VivaSenseAuthGuard><DescriptiveStatisticsAnalysis /></VivaSenseAuthGuard>} />
            )}
            {/* V3 is now the default /workspace overview; keep this path as a
                redirect so existing /workspace-v2 links/bookmarks still work. */}
            <Route path="/workspace-v2" element={<Navigate to="/workspace" replace />} />
            <Route
              path="/data-capture"
              element={
                <VivaSenseAuthGuard>
                  <DataCapture />
                </VivaSenseAuthGuard>
              }
            />
            <Route
              path="/help"
              element={
                <VivaSenseAuthGuard>
                  <HelpLearning />
                </VivaSenseAuthGuard>
              }
            />
            <Route
              path="/help/:tutorialSlug"
              element={
                <VivaSenseAuthGuard>
                  <HelpLearning />
                </VivaSenseAuthGuard>
              }
            />
            <Route path="/" element={<Navigate to="/workspace" replace />} />
          </Routes>
          <PrintCitation />
          {import.meta.env.VITE_ASK_VIVASENSE !== "false" && (
            <SupportPilot />
          )}
          <Toaster />
          <SonnerToaster richColors position="top-right" />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
