/**
 * Descriptive Statistics v1.0 frontend tests. Fixtures are REAL payloads
 * produced by the backend engine (genetics-module/basic_descriptive_*) for
 * validation/descriptive/datasets/maize_variety_trial.csv — no hand-made numbers.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import preview from "./fixtures/maize_preview.json";
import resultIndep from "./fixtures/maize_result_indep.json";
import resultDefault from "./fixtures/maize_result_default.json";
import {
  analyseDescriptive, descriptiveEnabled, show, summaryCell, type DescriptiveRequest, type DescriptiveResult, type VariableSummary,
} from "@/lib/descriptiveStatistics";
import { explainVariable, matchDescriptiveTopic, DESCRIPTIVE_TOPICS } from "@/lib/descriptiveStatisticsHelp";
import { activityModule } from "@/services/activityService";
import { DescriptiveStatisticsWorkspace } from "../DescriptiveStatisticsWorkspace";

const { request, auth } = vi.hoisted(() => ({
  request: vi.fn(),
  auth: {
    session: { access_token: "session-token-1", user: { id: "u1" } } as null | { access_token: string; user: { id: string } },
    refreshTo: null as null | string, signOut: vi.fn(),
  },
}));
vi.mock("@/services/vivasenseApiClient", () => ({ vivaSenseRequest: request }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    getSession: async () => ({ data: { session: auth.session }, error: null }),
    refreshSession: async () => ({ data: { session: auth.refreshTo ? { access_token: auth.refreshTo } : null } }),
    signOut: auth.signOut,
  } },
}));
vi.mock("@/lib/geneticsUploadApi", () => ({ fileToBase64: vi.fn(async () => "QkFTRTY0") }));

afterEach(() => vi.unstubAllGlobals());

const R_INDEP = resultIndep as unknown as DescriptiveResult;
const R_DEFAULT = resultDefault as unknown as DescriptiveResult;
const yieldOf = (r: DescriptiveResult) => r.numeric.ungrouped.find((s) => s.variable === "GrainYield_t_ha") as VariableSummary;

beforeEach(() => {
  request.mockReset();
  auth.session = { access_token: "session-token-1", user: { id: "u1" } };
  auth.refreshTo = null;
  auth.signOut.mockReset();
});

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
  it("loads the exact public Episode 01 dataset only on request and keeps independence unconfirmed", async () => {
    // Mock only the transport; this test checks source and mapping, not numerical results.
    const weeklyPreview = {
      ...preview, n_rows: 12, n_columns: 4, preview_rows: [],
      columns: [
        { ...preview.columns[0], index: 0, name: "Plot" },
        { ...preview.columns[0], index: 1, name: "Genotype" },
        { ...preview.columns[0], index: 2, name: "Replication" },
        { ...preview.columns.find(c => c.name === "GrainYield_t_ha")!, index: 3, name: "GrainYield_t_ha" },
      ],
    };
    const mockFetch = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([80, 108, 111, 116]).buffer });
    vi.stubGlobal("fetch", mockFetch);
    request.mockResolvedValueOnce(weeklyPreview);
    render(<MemoryRouter><DescriptiveStatisticsWorkspace /></MemoryRouter>);
    expect(mockFetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Load Episode 01 sample" }));
    await screen.findByText("12 data rows × 4 columns", { exact: false });
    expect(mockFetch).toHaveBeenCalledWith("/learning/datasets/episode-01/VivaSense_Weekly_01_Maize_Yield.csv");
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Type of Plot")).toHaveValue("ignore");
    expect(screen.getByLabelText("Type of Replication")).toHaveValue("ignore");
    expect(screen.getByLabelText("Type of Genotype")).toHaveValue("categorical");
    expect(screen.getByLabelText("Group numeric summaries by Genotype")).toBeChecked();
    expect(screen.getByLabelText("Type of GrainYield_t_ha")).toHaveValue("numeric");
    expect(screen.getByLabelText("Unit of GrainYield_t_ha")).toHaveValue("t/ha");
    expect(screen.getByTestId("descriptive-independent")).not.toBeChecked();
  });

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
    // every request carries the signed-in user's token; the server verifies it
    expect(request.mock.calls[0][1].authToken).toBe("session-token-1");
    expect(sent[1].authToken).toBe("session-token-1");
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
    expect(init.authToken).toBe("session-token-1");
    // the export column vocabulary: every on-screen column maps to backend export keys, nothing is dropped
    const BACKEND_EXPORT_KEYS = ["n_total", "n_valid", "n_missing", "n_invalid", "n_nonfinite", "mean", "median", "mode",
      "minimum", "maximum", "range", "variance", "sd", "se", "population_variance", "population_sd", "q1", "q3", "iqr",
      "cv_percent", "skewness", "excess_kurtosis", "ci_lower", "ci_upper", "shapiro_w", "shapiro_p", "n_outliers"];
    expect(init.jsonBody.presentation.columns.every((k: string) => BACKEND_EXPORT_KEYS.includes(k))).toBe(true);
    expect(init.jsonBody.presentation.columns).toEqual(expect.arrayContaining(["ci_lower", "ci_upper"]));
  });

  it("sends nothing without a session and asks the user to sign in", async () => {
    await uploadAndConfigure();
    auth.session = null;                          // session lost after the preview
    const before = request.mock.calls.length;
    fireEvent.click(screen.getByTestId("descriptive-run"));
    expect(await screen.findByTestId("descriptive-error")).toHaveTextContent(/Sign in again/);
    expect(request.mock.calls.length).toBe(before);
    expect(screen.queryByTestId("descriptive-scope")).not.toBeInTheDocument();
  });

  it("an expired session is refreshed once and the request retried with the new token", async () => {
    await uploadAndConfigure();
    auth.refreshTo = "session-token-2";
    request.mockRejectedValueOnce(new Error("Your VivaSense session is invalid or has expired. Please sign in again."));
    request.mockResolvedValueOnce(R_DEFAULT);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    await screen.findByTestId("descriptive-scope");
    expect(request.mock.calls.at(-1)![1].authToken).toBe("session-token-2");
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("a revoked session that cannot be refreshed signs the user out (the guard then shows sign-in)", async () => {
    await uploadAndConfigure();
    request.mockRejectedValueOnce(new Error("Your VivaSense session is invalid or has expired. Please sign in again."));
    fireEvent.click(screen.getByTestId("descriptive-run"));
    expect(await screen.findByTestId("descriptive-error")).toHaveTextContent(/expired/);
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });

  it("other server errors do not touch the session", async () => {
    await uploadAndConfigure();
    request.mockRejectedValueOnce(new Error("The cross-tabulation r × c would have 25000000 cells; the limit is 10000."));
    fireEvent.click(screen.getByTestId("descriptive-run"));
    expect(await screen.findByTestId("descriptive-error")).toHaveTextContent(/limit is 10000/);
    expect(auth.signOut).not.toHaveBeenCalled();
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
