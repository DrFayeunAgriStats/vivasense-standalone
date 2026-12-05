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

  it("compares classical, Welch-James and bootstrap with method, statistic, df, p and experimental status", () => {
    render(<GmaResults result={experimentalFixture as unknown as GmaResponse} alpha={0.05} />);
    const panel = screen.getByTestId("gma-experimental-comparison");
    for (const t of ["Cavalli joint scaling test (classical)", "Primary test (used in conclusions)", "Welch-James", "Parametric bootstrap",
      "EXPERIMENTAL — comparison only", "B = 499", "never applied to correlated or design-adjusted means", "Small-sample limitation"]) {
      expect(panel).toHaveTextContent(t);
    }
    expect(panel.textContent).toMatch(/F = \d/);
  });
});
