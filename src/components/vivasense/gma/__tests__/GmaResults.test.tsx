import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "@/test/fixtures/gma_summary_result.json";
import experimentalFixture from "@/test/fixtures/gma_summary_result_experimental.json";
import { GmaResults } from "../GmaResults";
import type { GmaResponse } from "@/lib/gma/gmaTypes";

vi.mock("@/lib/gma/gmaApi", () => ({ exportGma: vi.fn(), gmaErrorMessage: (e: Error) => e.message }));
class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal("ResizeObserver", RO);

describe("GmaResults", () => {
  const result = fixture as unknown as GmaResponse;

  it("renders the nine result tabs and four export formats", () => {
    render(<GmaResults result={result} alpha={0.05} />);
    for (const tab of ["Overview", "Generation Statistics", "Scaling Tests", "Genetic Effects", "Model Adequacy",
      "Heterosis", "Visualisations", "Scientific Interpretation", "Methodology and Limitations"]) {
      expect(screen.getByRole("tab", { name: tab })).toBeInTheDocument();
    }
    for (const label of ["Word report", "XLSX", "CSV", "JSON"]) expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    expect(screen.getByText("Research Preview — Scientific Validation in Progress")).toBeInTheDocument();
  });

  it("states that the saturated six-parameter fit is not evidence of adequacy", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Genetic Effects" }));
    expect(screen.getByText(/Saturated: residual df = 0/)).toBeInTheDocument();
  });

  it("shows the implemented coefficient matrix with [j] = ±0.25 for backcrosses", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Methodology and Limitations" }));
    const rows = screen.getAllByRole("row");
    const bc2 = rows.find((r) => r.textContent?.startsWith("BC2"));
    expect(bc2?.textContent).toBe("BC21-0.50.50.25-0.250.25");
  });

  it("names the heatmap as test statistics, not standardised biological effect sizes", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Visualisations" }));
    expect(screen.getByText("Genetic effect test statistics (estimate/SE)")).toBeInTheDocument();
    expect(screen.getByText(/not standardised biological\s+effect sizes/)).toBeInTheDocument();
    expect(screen.queryByText(/Standardised genetic effects/)).not.toBeInTheDocument();
    expect(screen.getByTestId("gma-heatmap")).toBeInTheDocument();
  });

  it("shows unadjusted and Holm family-wise scale results side by side", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    expect(screen.getByText(/Scales significant after Holm adjustment \(family of four scales/)).toBeInTheDocument();
    expect(screen.getByText(/Scales significant individually \(unadjusted\)/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Scaling Tests" }));
    for (const h of ["p (unadjusted)", "p (Holm)", "Significant (Holm)", "95% CI"]) {
      expect(screen.getByRole("columnheader", { name: h })).toBeInTheDocument();
    }
    const tests = result.results[0].scaling_tests!.tests;
    const rows = screen.getAllByRole("row");
    for (const t of tests.filter((x) => x.available)) {
      const row = rows.find((r) => r.textContent?.startsWith(t.scale));
      expect(row?.textContent).toContain(t.significant_holm ? "Yes" : "No");
    }
  });

  it("labels residuals as residual / SE rather than standardised", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Model Adequacy" }));
    expect(screen.queryByText("Standardised residual")).not.toBeInTheDocument();
  });

  it("uses the selected confidence level in CI column labels", async () => {
    const r90 = JSON.parse(JSON.stringify(result));
    r90.analysis_metadata.options.confidence_level = 0.9;
    render(<GmaResults result={r90} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Scaling Tests" }));
    expect(screen.getByRole("columnheader", { name: "90% CI" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "95% CI" })).not.toBeInTheDocument();
  });

  it("shows a horizontal-scroll cue above wide tables (visible on small screens)", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Generation Statistics" }));
    const cue = screen.getAllByTestId("gma-scroll-cue")[0];
    expect(cue).toHaveTextContent("Swipe sideways to see all columns");
    expect(cue.className).toContain("md:hidden");
  });

  it("warns explicitly when the classical joint test is used in inflated type I conditions", () => {
    const r = structuredClone(result);
    r.results[0].joint_scaling_test!.small_sample_warning = "Classical chi-square reference may be liberal (inflated type I error) here.";
    render(<GmaResults result={r} alpha={0.05} />);
    expect(screen.getByTestId("gma-small-sample-warning")).toHaveTextContent("inflated type I error");
  });

  it("no experimental comparison unless it was requested", () => {
    render(<GmaResults result={result} alpha={0.05} />);
    expect(screen.queryByTestId("gma-experimental-comparison")).toBeNull();
  });

  it("renders F = Q/q with (q, nu) df when the engine used the pooled-residual F reference (post-GMA-03 review)", async () => {
    const asF = JSON.parse(JSON.stringify(result));
    const js = asF.results[0].joint_scaling_test;
    const q = js.df;
    js.df2 = 12;
    js.F = js.statistic / q;
    js.reference_distribution = "F(" + q + ", 12): Q/q with the common residual df of the pooled residual variance (exact under normality)";
    render(<GmaResults result={asF as unknown as GmaResponse} alpha={0.05} />);
    // Overview tab
    const panel = screen.getByRole("tabpanel");
    expect(panel.textContent).toMatch(/F = Q\/q = [0-9]/);
    expect(panel.textContent).toMatch(new RegExp(`\\(${q}, 12\\) df`));
    // Model adequacy tab
    await userEvent.click(screen.getByRole("tab", { name: "Model Adequacy" }));
    const adequacy = await screen.findByTestId("gma-joint-model-adequacy");
    expect(adequacy).toHaveTextContent(/pooled residual variance/);
    expect(adequacy).toHaveTextContent(/F = Q\/q =/);
    expect(adequacy).not.toHaveTextContent(/χ² =/);
  });

  it("heterosis tab renders the intersection-union test row and labels better-parent heterosis as descriptive (Phase IV, GMA-05)", async () => {
    const withIUT = JSON.parse(JSON.stringify(result));
    const bph = withIUT.results[0].heterosis.better_parent_heterosis;
    bph.selection = "data_dependent_descriptive";
    delete bph.test;
    bph.superiority_over_both_parents = { available: true,
      method: "Intersection-union test (Berger, 1982)", direction: "higher",
      null_hypothesis: "F1 is not higher than at least one parent",
      p_value: 0.123, significant: false,
      components: [
        { contrast: "F1 - P1", estimate: 2, se: 1, statistic: 2, df: 18, p_value_one_sided: 0.03, reference_distribution: "t" },
        { contrast: "F1 - P2", estimate: 1, se: 1, statistic: 1, df: 18, p_value_one_sided: 0.123, reference_distribution: "t" },
      ],
    };
    render(<GmaResults result={withIUT as unknown as GmaResponse} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Heterosis" }));
    const iut = await screen.findByTestId("gma-iut-row");
    expect(iut).toHaveTextContent(/Intersection-union/);
    expect(iut).toHaveTextContent(/F1 higher than both parents/);
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent(/Better-parent heterosis.*descriptive/);
  });

  it("heterosis tab shows descriptive values when no uncertainty was supplied (Phase IV, GMA-08)", async () => {
    const desc = JSON.parse(JSON.stringify(result));
    desc.results[0].heterosis.mid_parent_heterosis.test = { available: false, reason: "No uncertainty supplied" };
    desc.results[0].heterosis.inbreeding_depression.test = { available: false, reason: "No uncertainty supplied" };
    render(<GmaResults result={desc as unknown as GmaResponse} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Heterosis" }));
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("descriptive only");
  });

  it("compares classical, Welch-James and bootstrap with method, statistic, df, p and experimental status", () => {
    render(<GmaResults result={experimentalFixture as unknown as GmaResponse} alpha={0.05} />);
    const panel = screen.getByTestId("gma-experimental-comparison");
    for (const t of ["Cavalli joint scaling test (classical)", "Classical reference method — primary comparison; approximate inference.", "Welch-James", "Parametric bootstrap",
      "EXPERIMENTAL — comparison only", "B = 499", "never applied to correlated or design-adjusted means", "Small-sample limitation"]) {
      expect(panel).toHaveTextContent(t);
    }
    expect(panel.textContent).toMatch(/F = \d/);
  });
});
