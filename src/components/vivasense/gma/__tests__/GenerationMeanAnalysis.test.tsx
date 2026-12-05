import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import example from "@/test/fixtures/gma_summary_example.json";
import { GenerationMeanAnalysis } from "../GenerationMeanAnalysis";

const validateGma = vi.fn();
vi.mock("@/lib/gma/gmaApi", () => ({
  listGmaExamples: () => Promise.resolve({ examples: [{ id: example.id, title: example.title }] }),
  getGmaExample: () => Promise.resolve(example),
  validateGma: (b: unknown) => validateGma(b),
  runGma: vi.fn(),
  downloadGmaTemplate: vi.fn(() => Promise.resolve()),
  gmaErrorMessage: (e: Error) => e.message,
}));
class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal("ResizeObserver", RO);

describe("GenerationMeanAnalysis form — Phase II safeguards", () => {
  beforeEach(() => validateGma.mockReset().mockResolvedValue({ status: "ok", issues: [], structure: [] }));

  it("sends the example's uncertainty source and the Holm default; no confirmations are pre-ticked", async () => {
    render(<GenerationMeanAnalysis />);
    await userEvent.click(await screen.findByRole("button", { name: example.title }));
    await userEvent.click(await screen.findByRole("button", { name: /Review structure/ }));
    await waitFor(() => expect(validateGma).toHaveBeenCalledTimes(1));
    const body = validateGma.mock.calls[0][0];
    expect(body.uncertainty_source).toBe("per_generation_sample");
    expect(body.scale_multiplicity).toBe("holm");
    expect(body.design_independence_confirmed).toBe(false);
    expect(body.rows_are_independent_units_confirmed).toBe(false);
    expect(body.experimental_small_sample).toBe(false); // Welch-James / bootstrap are never the default
  });

  it("the experimental comparison is opt-in, and absent when the server does not offer it", async () => {
    const { unmount } = render(<GenerationMeanAnalysis />);
    expect(screen.queryByTestId("gma-experimental-config")).toBeNull();
    unmount();
    render(<GenerationMeanAnalysis experimentalAvailable />);
    expect(screen.queryByTestId("gma-experimental-config")).toBeNull(); // only on the configure step
    await userEvent.click(await screen.findByRole("button", { name: example.title }));
    await userEvent.click(await screen.findByRole("button", { name: /Review structure/ }));
    await waitFor(() => expect(validateGma).toHaveBeenCalledTimes(1));
    expect(validateGma.mock.calls[0][0].experimental_small_sample).toBe(false);
  });

  it("does not treat design-adjusted summaries as independent without explicit confirmation", async () => {
    render(<GenerationMeanAnalysis />);
    await userEvent.click(await screen.findByRole("button", { name: example.title }));
    await userEvent.click(screen.getByRole("combobox", { name: "Uncertainty source" }));
    await userEvent.click(await screen.findByRole("option", { name: /Design-adjusted means/ }));
    expect(screen.getByTestId("gma-independence-confirm")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Review structure/ }));
    await waitFor(() => expect(validateGma).toHaveBeenCalledTimes(1));
    expect(validateGma.mock.calls[0][0]).toMatchObject({ uncertainty_source: "design_adjusted", design_independence_confirmed: false });
  });
});
