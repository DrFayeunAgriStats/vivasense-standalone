/**
 * Descriptive Statistics v1.0 frontend tests. Fixtures are REAL payloads
 * produced by the backend engine (genetics-module/basic_descriptive_*) for
 * validation/descriptive/datasets/maize_variety_trial.csv — no hand-made numbers.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import preview from "./fixtures/maize_preview.json";
import resultIndep from "./fixtures/maize_result_indep.json";
import resultDefault from "./fixtures/maize_result_default.json";
import {
  analyseDescriptive, descriptiveEnabled, show, summaryCell, type DescriptiveRequest, type DescriptiveResult, type VariableSummary,
} from "@/lib/descriptiveStatistics";
import { explainVariable, matchDescriptiveTopic, DESCRIPTIVE_TOPICS } from "@/lib/descriptiveStatisticsHelp";
import { activityModule } from "@/services/activityService";
import { DescriptiveStatisticsWorkspace } from "../DescriptiveStatisticsWorkspace";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/services/vivasenseApiClient", () => ({ vivaSenseRequest: request }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
vi.mock("@/lib/geneticsUploadApi", () => ({ fileToBase64: vi.fn(async () => "QkFTRTY0") }));

const R_INDEP = resultIndep as unknown as DescriptiveResult;
const R_DEFAULT = resultDefault as unknown as DescriptiveResult;
const yieldOf = (r: DescriptiveResult) => r.numeric.ungrouped.find((s) => s.variable === "GrainYield_t_ha") as VariableSummary;

beforeEach(() => { request.mockReset(); });

async function uploadAndConfigure() {
  request.mockResolvedValueOnce(preview);
  render(<MemoryRouter><DescriptiveStatisticsWorkspace /></MemoryRouter>);
  fireEvent.change(screen.getByTestId("descriptive-file"), { target: { files: [new File(["x"], "maize.csv")] } });
  await screen.findByTestId("descriptive-preview-dims");
  // match the fixture specification: 3 numeric variables, grouped by Variety, StalkLodging frequencies
  for (const c of ["Plot", "Location", "Rep", "EarAspect_score"]) {
    fireEvent.change(screen.getByLabelText(`Type of ${c}`), { target: { value: "ignore" } });
  }
  fireEvent.click(screen.getByLabelText("Group numeric summaries by Variety"));
  fireEvent.click(screen.getByLabelText("Frequency table for Variety"));
}

describe("feature flag", () => {
  it("is disabled unless VITE_DESCRIPTIVE_STATISTICS_V1 is exactly 'true'", () => {
    expect(import.meta.env.VITE_DESCRIPTIVE_STATISTICS_V1).toBeUndefined();
    expect(descriptiveEnabled).toBe(false);
  });
});

describe("workspace", () => {
  it("previews, lets the user confirm types and sends the confirmed specification", async () => {
    await uploadAndConfigure();
    expect(screen.getByTestId("descriptive-preview-dims")).toHaveTextContent("23 data rows × 9 columns");
    // Plot / Variety are text → categorical suggestion; GrainYield numeric
    const yieldRow = screen.getByTestId("descriptive-col-GrainYield_t_ha");
    expect(within(yieldRow).getByLabelText("Type of GrainYield_t_ha")).toHaveValue("numeric");
    // ratio scale is never pre-ticked for an uploaded file
    expect(within(yieldRow).getByLabelText("GrainYield_t_ha is ratio scale")).not.toBeChecked();
    fireEvent.click(within(yieldRow).getByLabelText("GrainYield_t_ha is ratio scale"));
    fireEvent.change(within(yieldRow).getByLabelText("Unit of GrainYield_t_ha"), { target: { value: "t/ha" } });
    // independence is NOT confirmed by default
    expect(screen.getByTestId("descriptive-independent")).not.toBeChecked();
    request.mockResolvedValueOnce(R_DEFAULT);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    await screen.findByTestId("descriptive-scope");
    const sent = request.mock.calls[1];
    expect(sent[0]).toBe("/basic-statistics/descriptive/analyze");
    const body = sent[1].jsonBody as DescriptiveRequest;
    expect(body.numeric_variables).toEqual([
      { name: "GrainYield_t_ha", unit: "t/ha", ratio_scale_confirmed: true },
      { name: "PlantHeight_cm", unit: null, ratio_scale_confirmed: false },
      { name: "DaysToSilking", unit: null, ratio_scale_confirmed: false },
    ]);
    expect(body.categorical_variables).toEqual([{ name: "StalkLodging" }]);
    expect(body.grouping_variables).toEqual(["Variety"]);
    expect(body.options.independent_observations_confirmed).toBe(false);
    expect(Object.keys(body)).not.toContain("design");
    expect(JSON.stringify(body)).not.toMatch(/genotype|replication|dataset_token/i);
  });

  it("shows payload values, SE and CI only with confirmed independence, and reasons otherwise", async () => {
    await uploadAndConfigure();
    request.mockResolvedValueOnce(R_DEFAULT);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    const table = await screen.findByTestId("descriptive-summary");
    const row = within(table).getByText("GrainYield_t_ha (t/ha)").closest("tr")!;
    expect(row).toHaveTextContent(show(yieldOf(R_DEFAULT).stats.mean, 3));          // 4.653
    expect(yieldOf(R_DEFAULT).stats.se).toBeNull();
    expect(within(table).getByText(/INDEPENDENCE_NOT_CONFIRMED/)).toBeInTheDocument();
  });

  it("renders graphs from the payload, and exports with the result digest", async () => {
    await uploadAndConfigure();
    request.mockResolvedValueOnce(R_INDEP);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    await screen.findByTestId("descriptive-summary");
    fireEvent.click(screen.getByTestId("descriptive-tab-graphs"));
    const graphs = screen.getByTestId("descriptive-graphs");
    const imgs = within(graphs).getAllByRole("img");
    const labels = imgs.map((i) => i.getAttribute("aria-label") ?? "");
    const hist = yieldOf(R_INDEP).distribution!.histogram!;
    expect(labels.some((l) => l.includes(`counts ${hist.counts.join(", ")}`))).toBe(true);
    expect(labels.some((l) => l.startsWith("Normal Q–Q plot"))).toBe(true);
    expect(labels.some((l) => l.startsWith("Group means of GrainYield_t_ha with 95% t intervals"))).toBe(true);
    expect(labels.some((l) => l.startsWith("Bar chart of StalkLodging"))).toBe(true);

    request.mockResolvedValueOnce(new Blob(["PK"]));
    const create = vi.fn(() => "blob:x");
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    fireEvent.click(screen.getByTestId("descriptive-export-xlsx"));
    await vi.waitFor(() => expect(create).toHaveBeenCalled());
    const [url, init] = request.mock.calls[2];
    expect(url).toBe("/basic-statistics/descriptive/export/xlsx");
    expect(init.jsonBody.expected_digest).toBe(R_INDEP.result_digest);
    expect(init.responseType).toBe("blob");
  });

  it("surfaces backend validation errors instead of results", async () => {
    await uploadAndConfigure();
    request.mockRejectedValueOnce(new Error(JSON.stringify({ detail: { error: "VARIABLE_NOT_FOUND", message: "Column 'X' is not in the file." } })));
    fireEvent.click(screen.getByTestId("descriptive-run"));
    expect(await screen.findByTestId("descriptive-error")).toHaveTextContent("Column 'X' is not in the file.");
    expect(screen.queryByTestId("descriptive-scope")).not.toBeInTheDocument();
  });

  it("Ask VivaSense quotes this result and never claims precision or normality", async () => {
    await uploadAndConfigure();
    request.mockResolvedValueOnce(R_INDEP);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    await screen.findByTestId("descriptive-summary");
    fireEvent.click(screen.getByTestId("descriptive-tab-ask"));
    fireEvent.click(screen.getByRole("button", { name: "Explain PlantHeight_cm" }));
    const ask = screen.getByTestId("descriptive-ask").querySelector("[aria-live]") as HTMLElement;
    expect(ask).toHaveTextContent("spreadsheet rows 8");
    expect(ask).toHaveTextContent("they were not removed");
    expect(ask.textContent).not.toMatch(/good precision|is normally distributed|ready for/i);
  });
});

describe("client contract and helpers", () => {
  it("rejects a payload that does not match the v1.0 contract or the requested variables", async () => {
    const req = { numeric_variables: [{ name: "GrainYield_t_ha", ratio_scale_confirmed: true }], options: { ungrouped_summary: true } } as unknown as DescriptiveRequest;
    request.mockResolvedValueOnce({ ...R_INDEP, contract_version: "descriptive-v0" });
    await expect(analyseDescriptive(req)).rejects.toThrow(/contract/);
    request.mockResolvedValueOnce(R_INDEP);   // three variables returned, one asked
    await expect(analyseDescriptive(req)).rejects.toThrow(/different variables/);
  });

  it("never invents a value for an unavailable statistic", () => {
    const s = yieldOf(R_DEFAULT);
    expect(summaryCell(s, "se", 3)).toEqual({ text: "—", reason: s.unavailable.se });
    expect(summaryCell(s, "ci", 3).text).toBe("—");
    expect(show(null, 3)).toBe("—");
    expect(show(Number.NaN, 3)).toBe("—");
    expect(summaryCell(s, "n_invalid", 3).text).toBe("1");
  });

  it("descriptive CV answer distinguishes raw CV from experimental-error CV", () => {
    const a = matchDescriptiveTopic("What does CV% tell me?")!;
    expect(a.paragraphs.join(" ")).toMatch(/not the experimental-error CV/);
    for (const t of DESCRIPTIVE_TOPICS) {
      expect(t.answer.paragraphs.join(" ")).not.toMatch(/\b(good|acceptable|excellent) precision\b|\bis normally distributed\b/i);
    }
  });

  it("explainVariable reports only payload values", () => {
    const s = yieldOf(R_INDEP);
    const text = explainVariable(R_INDEP, s, 4).paragraphs.join(" ");
    expect(text).toContain(`${s.counts.n_valid} valid of ${s.counts.n_total}`);
    expect(text).toContain(show(s.stats.sd, 4));
    expect(text).toContain("not experimental-error CV");
  });

  it("usage analytics uses the fixed module label", () => {
    expect(activityModule("https://api.example/basic-statistics/descriptive/analyze")).toBe("descriptive_statistics");
    expect(activityModule("/basic-statistics/descriptive/export/xlsx")).toBe("descriptive_statistics");
  });
});
