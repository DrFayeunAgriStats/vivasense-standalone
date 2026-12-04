import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "@/test/fixtures/gma_summary_result.json";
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
    expect(screen.getByText(/scientific validation in progress/i)).toBeInTheDocument();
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

  it("labels the heatmap as standardised and unitless", async () => {
    render(<GmaResults result={result} alpha={0.05} />);
    await userEvent.click(screen.getByRole("tab", { name: "Visualisations" }));
    expect(screen.getByText(/z = estimate \/ SE \(unitless\)/)).toBeInTheDocument();
    expect(screen.getByTestId("gma-heatmap")).toBeInTheDocument();
  });
});
