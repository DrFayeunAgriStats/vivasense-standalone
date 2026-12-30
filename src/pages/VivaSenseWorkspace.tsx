import { useAuth } from "@/contexts/AuthContext";
import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { advancedBetaEnabled, advancedBetaNotice } from "@/lib/advancedRelease";
import { ArrowLeft, AlertCircle, LayoutGrid, Sigma, Dna, Sparkles, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Layout } from "@/components/layout/Layout";
import { type AnalysisType } from "@/components/vivasense/VivaSenseForm";
import { VivaSenseGeneticsForm, type GeneticsAnalysisType } from "@/components/vivasense/VivaSenseGeneticsForm";
import VivaSenseResultsDisplay from "@/components/vivasense/VivaSenseResultsDisplay";
import { AdvancedAnalysisDashboard } from "@/components/vivasense/advanced/AdvancedAnalysisDashboard";
import { DatasetUpload } from "@/components/vivasense/genetics-params/DatasetUpload";
import { AnovaModulePanel } from "@/components/vivasense/genetics-params/AnovaModulePanel";
import { AnovaUploadResults } from "@/components/vivasense/genetics-params/AnovaUploadResults";
import { RestoredRcbdResults } from "@/components/vivasense/genetics-params/RestoredRcbdResults";
import { computeCorrelation, computeGeneticParameters, computeRegression, fileToBase64 } from "@/lib/geneticsUploadApi";
import { analyzeUpload, type UploadAnalysisResponse } from "@/services/geneticsUploadApi";
import { useToast } from "@/hooks/use-toast";
import { resolveEnvironmentMode } from "@/lib/environmentValidation";
import { recordAnalysis, recordAnalysisFailure } from "@/services/history/historyService";
import { AnalysisHistoryList } from "@/components/vivasense/history/AnalysisHistoryList";
import { StudyGrid } from "@/components/vivasense/studies/StudyGrid";
import { FieldLayoutGenerator } from "@/components/vivasense/FieldLayoutGenerator";
import { gmaReadinessBanner, useGmaAccess } from "@/lib/gma/gmaRelease";
import { GmaAccessGate } from "@/components/vivasense/gma/GmaAccessGate";
import { CropProtectionDashboard } from "@/components/vivasense/crop-protection/CropProtectionDashboard";
import { WorkspaceV3Dashboard } from "@/components/vivasense/workspace/v3/WorkspaceV3Dashboard";
import type { DatasetContext } from "@/types/geneticsUpload";
import { readPersistentRcbdAnalysis } from "@/services/persistenceRcbdApi";

// Loaded only after the server confirms access, so unauthorised users never download the GMA bundle.
const GenerationMeanAnalysis = lazy(() =>
  import("@/components/vivasense/gma/GenerationMeanAnalysis").then((m) => ({ default: m.GenerationMeanAnalysis })));

type ModuleType = "selection" | "anova" | "genetics" | "crop-protection" | "advanced" | "results" | "field-layout" | "gma";
type WorkspaceSection = "overview" | "anova" | "genetics" | "advanced";

interface AnalysisState {
  type: "anova" | "genetics" | "descriptive";
  analysisType: AnalysisType | GeneticsAnalysisType;
  results: any;
  isDescriptive?: boolean;
}

export default function VivaSenseWorkspace() {
  const { user } = useAuth();
  const gmaAccess = useGmaAccess(user?.id);
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  // Open a module directly when linked from the sidebar (e.g. /workspace?module=genetics).
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("resume_run")) return;
    const m = params.get("module");
    if (m === "anova" || m === "genetics" || (m === "advanced" && advancedBetaEnabled)) {
      setError(null);
      setActiveSection(m);
      setCurrentModule(m);
    } else if (m === "crop-protection") {
      // Crop Protection has its own module screen and no overview section.
      setError(null);
      setCurrentModule("crop-protection");
    } else if (m === "field-layout") {
      setError(null);
      setCurrentModule("field-layout");    } else if (m === "gma") {
      // Direct navigation: the screen below renders GMA only after the server confirms access.
      setError(null);
      setCurrentModule("gma");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);
  const [currentModule, setCurrentModule] = useState<ModuleType>("selection");
  const [activeSection, setActiveSection] = useState<WorkspaceSection>("overview");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisState, setAnalysisState] = useState<AnalysisState | null>(null);
  const [datasetContext, setDatasetContext] = useState<DatasetContext | null>(null);

  // PERSIST-OPEN-01: restore an already-complete governed RCBD AnalysisRun.
  // This deliberately calls the read-only persistence endpoint; it never calls
  // /analysis-runs/execute and therefore cannot rerun R or create a new result.
  useEffect(() => {
    const analysisRunId = new URLSearchParams(location.search).get("resume_run");
    if (!analysisRunId) return;

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    readPersistentRcbdAnalysis(analysisRunId)
      .then((results) => {
        if (cancelled) return;
        setAnalysisState({
          type: "anova",
          analysisType: "anova",
          results,
        });
        setActiveSection("anova");
        setCurrentModule("results");
      })
      .catch((err) => {
        if (cancelled) return;
        setAnalysisState(null);
        setError(err instanceof Error ? err.message : "Saved analysis could not be restored.");
        setCurrentModule("selection");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [location.search]);

  const resolveFileType = (file: File): "csv" | "xlsx" | "xls" => {
    const name = file.name.toLowerCase();
    if (name.endsWith(".csv")) return "csv";
    if (name.endsWith(".xls")) return "xls";
    return "xlsx";
  };

  const sectionMeta: Record<WorkspaceSection, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
    overview: { label: "Overview", icon: LayoutGrid },
    anova: { label: "ANOVA & Mean Separation", icon: Sigma },
    genetics: { label: "Genetics & Breeding", icon: Dna },
    advanced: { label: "Advanced Analytics", icon: Sparkles },
  };


  // ANOVA now runs through the proven /genetics/analyze-upload flow rendered by
  // AnovaModulePanel (design-aware) + AcademicResultsPanel, wired directly into
  // the ANOVA module screen below. The old computeAnova() → /analysis/anova path,
  // which VivaSenseResultsDisplay could not render, has been removed.

  const handleGeneticsSubmit = async (analysisType: GeneticsAnalysisType, formData: FormData) => {
    setIsLoading(true);
    setError(null);
    // Hoisted out of the try so the failure path can report elapsed time and
    // resolve the same history type/endpoint the success path uses.
    const startedAt = performance.now();
    const historyType =
      analysisType === "variance_components" ? "genetic_parameters"
      : analysisType === "correlations" ? "correlation"
      : analysisType === "regression" ? "regression"
      : "anova";
    const historyEndpoint =
      historyType === "anova" ? "/genetics/analyze-upload?module=anova"
      : historyType === "genetic_parameters" ? "/analysis/genetic-parameters"
      : historyType === "correlation" ? "/genetics/correlation"
      : "/analysis/regression";
    try {
      const file = formData.get("file") as File | null;
      const genotypeValue = (formData.get("genotype") as string | null) || "";
      const repValue = (formData.get("rep") as string | null) || "";
      const environmentValue = ((formData.get("location") as string | null) || "").trim() || null;
      // Environment factors (Location x Year). Only meaningful when no explicit
      // environment column was given — the backend enforces that precedence too.
      const envFactorLocation = ((formData.get("env_factor_location") as string | null) || "").trim();
      const envFactorYear = ((formData.get("env_factor_year") as string | null) || "").trim();
      const environmentFactorColumns =
        !environmentValue && envFactorLocation && envFactorYear
          ? [envFactorLocation, envFactorYear]
          : [];
      const traitValues = ((formData.get("traits") as string | null) || "")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

      if (!file) {
        throw new Error("Please upload a dataset file.");
      }

      const base64Content = await fileToBase64(file);
      const fileType = resolveFileType(file);

      // Guard: only treat the run as multi-environment when the selected
      // environment column actually has ≥2 distinct levels. A single-level
      // column cannot support Environment / GxE estimation, and forcing "multi"
      // makes the backend report impossible env/GxE statistics.
      // Shared resolver — the same one DatasetUpload uses. Construction and
      // rep re-nesting live in the backend engine; nothing is reimplemented here.
      const { mode: effectiveMode, downgradeReason } = await resolveEnvironmentMode(
        file,
        environmentValue,
        environmentValue || environmentFactorColumns.length >= 2 ? "multi" : "single",
        environmentFactorColumns
      );
      const effectiveEnvironment = effectiveMode === "multi" ? environmentValue : null;
      if (downgradeReason) {
        toast({ title: "Single-environment analysis", description: downgradeReason });
      }

      let result: unknown;
      let historyTraits: string[] = traitValues;

      if (analysisType === "anova") {
        // RETIRED — this path used to build its own ANOVA payload, inferring the
        // design as `repValue ? "rcbd" : "crd"`. That guess could not express a
        // factorial or split-plot design, never sent an inferential alpha, and
        // produced a payload different from the governed one. AnovaModulePanel
        // is now the single authoritative ANOVA submission path, so this branch
        // constructs nothing and directs the user there.
        //
        // The branch is kept (rather than deleted) because the form's union and
        // stored history still carry "anova"; reaching here means something
        // routed an ANOVA request to the wrong screen, and that should say so
        // rather than silently build a weaker request.
        throw new Error(
          "ANOVA now runs in the ANOVA & Mean Separation module, where the design " +
            "(CRD, RCBD, Factorial CRD, Factorial RCBD, Split-Plot RCBD) and the " +
            "significance level are set explicitly. Open that module to run this analysis."
        );
      } else if (analysisType === "variance_components") {
        if (traitValues.length < 1) {
          throw new Error("Please select at least one trait.");
        }
        result = await computeGeneticParameters({
          dataset_token: (formData.get("dataset_token") as string | null) || null,
          trait_columns: traitValues,
        });
      } else if (analysisType === "regression") {
        const responseVar = ((formData.get("response_col") as string | null) || "").trim();
        const predictors = ((formData.get("predictor_cols") as string | null) || "")
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean);
        const datasetToken = ((formData.get("dataset_token") as string | null) || "").trim();

        if (!datasetToken) {
          throw new Error("Dataset token missing. Please re-upload the dataset.");
        }
        if (!responseVar || predictors.length < 1) {
          throw new Error("Please provide one response variable and at least one predictor.");
        }

        const regression = await computeRegression({
          dataset_token: datasetToken,
          x_variable: predictors[0],
          y_variable: responseVar,
          model_type: "linear",
        });
        historyTraits = [responseVar, ...predictors];
        result = {
          ...regression,
          interpretation:
            (regression.summary_interpretation as string | undefined) ||
            (regression.plain_language_effect as string | undefined) ||
            "Regression completed.",
          requested_predictors: predictors,
          executed_predictor: predictors[0],
        };
      } else if (analysisType === "correlations") {
        if (!genotypeValue || traitValues.length < 2) {
          throw new Error("Please provide genotype and at least two traits.");
        }

        result = await computeCorrelation({
          base64_content: base64Content,
          file_type: fileType,
          genotype_column: genotypeValue,
          environment_column: effectiveEnvironment,
          rep_column: repValue,
          trait_columns: traitValues,
        });
      } else {
        throw new Error(`${analysisType} is not available in the current Railway backend.`);
      }

      setAnalysisState({
        // ANOVA can no longer reach here — the branch above throws — so every
        // result rendered by this screen is a genetics-module result.
        type: "genetics",
        analysisType,
        results: result,
      });

      // Persist to Research Analysis History (best-effort, never blocking).
      // historyType/historyEndpoint are resolved above so the catch branch can
      // record the matching failure row.
      void recordAnalysis({
        analysisType: historyType,
        backendEndpoint: historyEndpoint,
        datasetName: file.name,
        datasetToken: (formData.get("dataset_token") as string | null) || null,
        // Design is a property of an experimental-design analysis; the
        // genetics analyses this screen still runs do not have one.
        designType: null,
        traits: historyTraits,
        startedAt,
        parameters: { module: "genetics", mode: effectiveMode },
        response: result,
      });

      setDatasetContext({
        file,
        base64Content,
        fileType,
        genotypeColumn: genotypeValue,
        repColumn: repValue,
        environmentColumn: effectiveEnvironment,
        availableTraitColumns: traitValues,
        mode: effectiveMode,
        datasetToken: null,
      });

      setCurrentModule("results");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Analysis failed";
      // Failure row mirrors the success row's type/endpoint. Dataset-level
      // fields are not all in scope here (the throw may predate them), so only
      // what is reliably known is recorded — nothing is invented.
      void recordAnalysisFailure(
        {
          analysisType: historyType,
          backendEndpoint: historyEndpoint,
          startedAt,
          parameters: { requested_analysis: analysisType },
        },
        err,
      );
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackToResults = () => {
    setCurrentModule("results");
  };

  const handleBackToModules = () => {
    setActiveSection("overview");
    setCurrentModule("selection");
    setAnalysisState(null);
    setError(null);
    if (new URLSearchParams(location.search).has("resume_run")) {
      navigate("/workspace", { replace: true });
    }
  };

  return (
    <Layout>
      <div className="bg-background flex-1">
        {currentModule === "selection" && (
          <>
            {/* V3 research dashboard — the default overview (also at /workspace-v2) */}
            <WorkspaceV3Dashboard />

            {/* Studies list + full analysis history (not covered by the V3 hero) */}
            <div className="mx-auto w-full max-w-[820px] space-y-6 px-4 pb-12 sm:px-6">
              <StudyGrid />
              <section id="research-dashboard">
                <AnalysisHistoryList />
              </section>
            </div>
          </>
        )}

        {/* ANOVA Form Screen */}
        {currentModule === "anova" && (
          <div className="mx-auto max-w-5xl px-6 py-10 md:px-10">
            <nav className="flex items-center gap-1 text-sm text-muted-foreground">
              <button onClick={handleBackToModules} className="hover:text-foreground">Dashboard</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Modules</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground">ANOVA &amp; Mean Separation</span>
            </nav>
            <div className="mt-4 flex items-start justify-between gap-6">
              <div>
                <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                  Statistical Analysis
                </span>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">
                  ANOVA &amp; Mean Separation
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground md:text-base">
                  Analysis of designed experiments
                </p>
                <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                  Upload a dataset, select the experimental design used in the field, and analyse the response variables with an appropriate model.
                </p>
              </div>
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link to="/help">View Guide</Link>
              </Button>
            </div>
            <div className="mt-8 space-y-6">
              {error && (
                <Alert className="bg-red-50 border-red-200">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800">{error}</AlertDescription>
                </Alert>
              )}
              <DatasetUpload
                onDatasetReady={setDatasetContext}
                datasetContext={datasetContext}
              />
              <AnovaModulePanel
                datasetContext={datasetContext}
              />
            </div>
          </div>
        )}

        {/* Genetics Form Screen */}
        {currentModule === "genetics" && (
          <div className="mx-auto max-w-5xl px-6 py-10 md:px-10">
            <nav className="flex items-center gap-1 text-sm text-muted-foreground">
              <button onClick={handleBackToModules} className="hover:text-foreground">Dashboard</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Modules</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground">Genetics & Breeding</span>
            </nav>
            <div className="mt-4 flex items-start justify-between gap-6">
              <div>
                <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                  Genetics
                </span>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Genetics & Breeding</h1>
                <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground md:text-base">
                  Estimate BLUPs, heritability, and genetic correlations from phenotype and marker data.
                </p>
              </div>
            </div>
            <div className="mt-8 rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              {error && (
                <Alert className="mb-6 bg-red-50 border-red-200">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800">{error}</AlertDescription>
                </Alert>
              )}
              <VivaSenseGeneticsForm
                onSubmit={handleGeneticsSubmit}
                isLoading={isLoading}
              />
            </div>
          </div>
        )}

        {/* Crop Protection Screen */}
        {currentModule === "crop-protection" && (
          <div className="mx-auto max-w-5xl px-6 py-10 md:px-10">
            <nav className="flex items-center gap-1 text-sm text-muted-foreground">
              <button onClick={handleBackToModules} className="hover:text-foreground">Dashboard</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Modules</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground">Crop Protection</span>
            </nav>
            <div className="mt-4">
              <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                Crop Protection
              </span>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">
                Crop Protection Analytics
              </h1>
            </div>
            <div className="mt-8">
              <CropProtectionDashboard
                initialWorkflow={
                  new URLSearchParams(location.search).get("workflow") === "bioassay"
                    ? "bioassay"
                    : "landing"
                }
              />
            </div>
          </div>
        )}

        {/* Advanced Modules Screen */}
        {advancedBetaEnabled && currentModule === "advanced" && (
          <div className="mx-auto max-w-5xl px-6 py-10 md:px-10">
            <nav className="flex items-center gap-1 text-sm text-muted-foreground">
              <button onClick={handleBackToModules} className="hover:text-foreground">Dashboard</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Modules</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground">Advanced Analytics</span>
            </nav>
            <div className="mt-4 flex items-start justify-between gap-6">
              <div>
                <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                  Analytics
                </span>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Advanced Analytics</h1>
                <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground md:text-base">
                  Fit mixed models, run multivariate analyses, and generate AI-assisted interpretations.
                </p>
              </div>
            </div>
            <div role="note" className="mt-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <strong>Experimental Beta — scientific validation in progress.</strong>{" "}
              {advancedBetaNotice}
            </div>
            <div className="mt-6">
              <DatasetUpload onDatasetReady={setDatasetContext} datasetContext={datasetContext} />
            </div>
            <div className="mt-8 rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
              {error && (
                <Alert className="mb-6 bg-red-50 border-red-200">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800">{error}</AlertDescription>
                </Alert>
              )}
              <AdvancedAnalysisDashboard
                datasetContext={datasetContext}
              />
            </div>
          </div>
        )}

        {/* Generation Mean Analysis — restricted research preview; access decided server-side */}
        {currentModule === "gma" && (
          <GmaAccessGate state={gmaAccess.state} onBack={handleBackToModules}>
          <div className="mx-auto max-w-6xl px-6 py-10 md:px-10">
            <nav className="flex items-center gap-1 text-sm text-muted-foreground">
              <button onClick={handleBackToModules} className="hover:text-foreground">Dashboard</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Quantitative Genetics</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground">Generation Mean Analysis</span>
            </nav>
            <div className="mt-4">
              <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                Quantitative Genetics · GMA v1.0
              </span>
              <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                {gmaReadinessBanner}
              </span>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Generation Mean Analysis</h1>
              <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground md:text-base">
                Analyse the mean performance of parental, filial and backcross generations to estimate additive, dominance and
                epistatic genetic effects, assess genetic model adequacy and investigate the inheritance of quantitative traits.
              </p>
            </div>
            <div className="mt-8">
              <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
                <GenerationMeanAnalysis experimentalAvailable={gmaAccess.info?.experimental_small_sample_available === true} />
              </Suspense>
            </div>
          </div>
          </GmaAccessGate>
        )}

        {/* Field Layout Screen */}
        {currentModule === "field-layout" && (
          <div className="mx-auto max-w-5xl px-6 py-10 md:px-10">
            <nav className="flex items-center gap-1 text-sm text-muted-foreground">
              <button onClick={handleBackToModules} className="hover:text-foreground">Dashboard</button>
              <ChevronRight className="h-3.5 w-3.5" />
              <span>Modules</span>
              <ChevronRight className="h-3.5 w-3.5" />
              <span className="text-foreground">Field Layout</span>
            </nav>
            <div className="mt-4">
              <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">
                Design &amp; Planning
              </span>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">Field Layout Generator</h1>
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground md:text-base">
                Randomise and lay out a chosen design. Treatments, replication and experimental units should be decided first.
              </p>
            </div>
            <div className="mt-8">
              <FieldLayoutGenerator />
            </div>
          </div>
        )}

        {/* Results Screen */}
        {currentModule === "results" && analysisState && (
          <div className="mx-auto max-w-5xl px-6 py-12 md:px-10">
            <div className="mb-4">
              <Button
                variant="outline"
                onClick={handleBackToModules}
                className="flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                New Analysis
              </Button>
            </div>
            <div className="rounded-xl border border-border bg-card p-6 md:p-8">
              {analysisState.type === "anova" ? (
                (analysisState.results as UploadAnalysisResponse).persistence?.run_outcome === "RESTORED" ? (
                  <RestoredRcbdResults results={analysisState.results as UploadAnalysisResponse} />
                ) : (
                  <AnovaUploadResults results={analysisState.results as UploadAnalysisResponse} />
                )
              ) : (
                <VivaSenseResultsDisplay result={analysisState.results} />
              )}
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
