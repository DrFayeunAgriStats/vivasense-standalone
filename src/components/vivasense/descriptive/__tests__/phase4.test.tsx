/**
 * Phase IV (Manus audit) frontend regressions: ING-01/02 selection workflow, UI-01..UI-05, ASK-01.
 * Fixtures are REAL backend payloads (validation/descriptive/make_frontend_fixtures.py).
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import preview from "./fixtures/maize_preview.json";
import resultP4 from "./fixtures/maize_result_phase4.json";
import resultIndep from "./fixtures/maize_result_indep.json";
import { matchVariables, type Boxplot, type DescriptiveResult, type PreviewResponse } from "@/lib/descriptiveStatistics";
import { BoxplotChart } from "../DescriptiveCharts";
import { describeBox } from "../descriptiveChartText";
import { CrosstabTable, GroupedPercentiles } from "../DescriptiveTables";
import { DescriptiveStatisticsWorkspace } from "../DescriptiveStatisticsWorkspace";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/services/vivasenseApiClient", () => ({ vivaSenseRequest: request }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    getSession: async () => ({ data: { session: { access_token: "t", user: { id: "u1" } } }, error: null }),
    refreshSession: async () => ({ data: { session: null } }), signOut: vi.fn(),
  } },
}));
vi.mock("@/lib/geneticsUploadApi", () => ({ fileToBase64: vi.fn(async () => "QkFTRTY0") }));

const P4 = resultP4 as unknown as DescriptiveResult;
const PREVIEW = preview as unknown as PreviewResponse;

beforeEach(() => request.mockReset());

/** Roles matching the fixture request: three numeric variables, grouped by Variety. */
function configure() {
  for (const c of ["Plot", "Rep", "EarAspect_score"]) fireEvent.change(screen.getByLabelText(`Type of ${c}`), { target: { value: "ignore" } });
  fireEvent.click(screen.getByLabelText("Group numeric summaries by Variety"));
  fireEvent.click(screen.getByLabelText("Frequency table for Variety"));
}

async function upload(name = "maize.csv", first: unknown = PREVIEW) {
  request.mockResolvedValueOnce(first);
  render(<MemoryRouter><DescriptiveStatisticsWorkspace /></MemoryRouter>);
  fireEvent.change(screen.getByTestId("descriptive-file"), { target: { files: [new File(["x"], name)] } });
}

// ── ASK-01 ────────────────────────────────────────────────────────────────────

describe("ASK-01 variable identification", () => {
  it("does not find pH inside 'What is alpha?' (Manus reproduction) or inside other words", () => {
    expect(matchVariables("What is alpha?", ["pH", "Yield"])).toEqual([]);
    expect(matchVariables("Show the graph", ["pH"])).toEqual([]);
    expect(matchVariables("Phosphorus levels", ["pH"])).toEqual([]);
  });
  it("finds whole names, case-sensitively for short names", () => {
    expect(matchVariables("Explain pH", ["pH", "Yield"])).toEqual(["pH"]);
    expect(matchVariables("what is the PH of soil", ["pH"])).toEqual([]);
    expect(matchVariables("is yield normal?", ["Yield"])).toEqual(["Yield"]);
    expect(matchVariables("Explain GrainYield_t_ha", ["GrainYield_t_ha", "Yield"])).toEqual(["GrainYield_t_ha"]);
    expect(matchVariables("Sepal.Length spread", ["Sepal.Length", "Sepal"])).toEqual(["Sepal.Length"]);
  });
  it("reports ambiguity instead of guessing", () => {
    expect(matchVariables("compare pH and Yield", ["pH", "Yield"]).sort()).toEqual(["Yield", "pH"]);
  });
  it("answers in the workspace without explaining a variable that is only part of another word", async () => {
    await upload();
    await screen.findByTestId("descriptive-preview-dims");
    configure();
    request.mockResolvedValueOnce(resultIndep);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    fireEvent.click(await screen.findByTestId("descriptive-tab-ask"));
    // the base matched "daystosilking" inside "DaysToSilkingRate" (substring); it must not
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Is DaysToSilkingRate reported?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(screen.queryByText("About DaysToSilking")).toBeNull();
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Compare DaysToSilking and PlantHeight_cm" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(await screen.findByText("Which variable do you mean?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Explain DaysToSilking" }));
    expect(await screen.findByText("About DaysToSilking")).toBeInTheDocument();
  });
});

// ── UI-01 ─────────────────────────────────────────────────────────────────────

describe("UI-01 cross-tabulation percentages", () => {
  const c = P4.crosstabs[0];
  it.each([["row", c.row_percent], ["column", c.column_percent], ["overall", c.total_percent]] as const)(
    "shows %s percentages from the payload with their denominator", (view, pct) => {
      render(<CrosstabTable c={c} view={view} />);
      const t = screen.getByTestId(`crosstab-${view}`);
      const rows = within(t).getAllByRole("row");
      c.row_levels.forEach((_, i) => {
        const cells = within(rows[i + 1]).getAllByRole("cell");
        c.column_levels.forEach((_, j) => {
          const v = pct[i][j];
          expect(cells[j]).toHaveTextContent(`${c.counts[i][j]} (${v === null ? "—" : v.toFixed(1)}%)`);
        });
      });
      expect(t).toHaveTextContent(view === "row" ? c.denominators.row_percent : view === "column" ? c.denominators.column_percent : c.denominators.total_percent);
    });
  it("lets the user switch the percentage in the workspace", async () => {
    await upload();
    await screen.findByTestId("descriptive-preview-dims");
    configure();
    request.mockResolvedValueOnce(P4);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    fireEvent.click(await screen.findByTestId("descriptive-tab-crosstabs"));
    expect(screen.getByTestId("crosstab-row")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("descriptive-crosstab-pct"), { target: { value: "column" } });
    expect(screen.getByTestId("crosstab-column")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("descriptive-crosstab-pct"), { target: { value: "overall" } });
    expect(screen.getByTestId("crosstab-overall")).toBeInTheDocument();
  });
});

// ── UI-02 ─────────────────────────────────────────────────────────────────────

describe("UI-02 grouped percentiles", () => {
  it("shows every requested percentile for every group", () => {
    render(<GroupedPercentiles result={P4} decimals={3} />);
    const t = screen.getByTestId("descriptive-grouped-percentiles");
    const n = P4.numeric.grouped!.groups.reduce((a, g) => a + g.summaries.length, 0);
    expect(within(t).getAllByRole("row")).toHaveLength(n + 1);
    expect(t).toHaveTextContent("P10");
    expect(t).toHaveTextContent("P90");
    const g0 = P4.numeric.grouped!.groups[0].summaries[0];
    const p10 = g0.percentiles.find((p) => p.p === 10)!.value!;
    expect(within(within(t).getAllByRole("row")[1]).getAllByRole("cell")[2]).toHaveTextContent(p10.toFixed(3));
  });
});

// ── UI-03 ─────────────────────────────────────────────────────────────────────

describe("UI-03 outlier counts and chart truncation", () => {
  const box: Boxplot = {
    q1: 0, median: 1, q3: 2, whisker_low: -1, whisker_high: 3, lower_fence: -3, upper_fence: 5,
    outlier_values: Array.from({ length: 500 }, (_, i) => (i < 250 ? -60 - i : 60 + i)),
    n_outliers: 800, n_outliers_below: 400, n_outliers_above: 400, outlier_values_truncated: true, outlier_values_listed_limit: 500,
  };
  it("states the true count and the capping in the accessible description and visibly", () => {
    expect(describeBox("All rows", box)).toContain("800 values outside the 1.5 × IQR fences (400 below, 400 above)");
    expect(describeBox("All rows", box)).toContain("500 of them are drawn");
    render(<BoxplotChart boxes={[{ label: "All rows", n: 3800, box }]} variable="v" />);
    expect(screen.getByRole("img")).toHaveAttribute("aria-label", expect.stringContaining("800 values outside"));
    expect(screen.getByTestId("boxplot-truncation")).toHaveTextContent("500 of 800 values outside the fences are drawn");
  });
  it("does not claim truncation when everything is drawn", () => {
    const one = { ...box, outlier_values: [9], n_outliers: 1, n_outliers_below: 0, n_outliers_above: 1, outlier_values_truncated: false };
    expect(describeBox("A", one)).toContain("1 value outside");
    render(<BoxplotChart boxes={[{ label: "A", n: 10, box: one }]} variable="v" />);
    expect(screen.queryByTestId("boxplot-truncation")).toBeNull();
  });
});

// ── UI-05 ─────────────────────────────────────────────────────────────────────

describe("UI-05 ordered categorical levels", () => {
  it("sends a declared order and ordered flag, and shows cumulative frequencies", async () => {
    await upload();
    await screen.findByTestId("descriptive-preview-dims");
    configure();
    const editor = screen.getByTestId("level-order-StalkLodging");
    fireEvent.click(within(editor).getByText("Set level order"));
    fireEvent.click(within(editor).getByLabelText("StalkLodging is an ordered scale"));
    const levels = (PREVIEW.columns.find((c) => c.name === "StalkLodging")!.levels)!;
    // move the last observed level to the top
    for (let k = levels.length - 1; k > 0; k--) fireEvent.click(within(editor).getByLabelText(`Move ${levels[levels.length - 1]} up`));
    request.mockResolvedValueOnce(P4);
    fireEvent.click(screen.getByTestId("descriptive-run"));
    await screen.findByTestId("descriptive-tab-frequencies");
    const body = request.mock.calls.at(-1)![1].jsonBody;
    const spec = body.categorical_variables.find((c: { name: string }) => c.name === "StalkLodging");
    expect(spec.ordered).toBe(true);
    expect(spec.level_order[0]).toBe(levels[levels.length - 1]);
    expect([...spec.level_order].sort()).toEqual([...levels].sort());
    fireEvent.click(screen.getByTestId("descriptive-tab-frequencies"));
    const f = P4.frequencies.find((x) => x.variable === "StalkLodging")!;
    const freq = screen.getByTestId("descriptive-frequencies");
    expect(freq).toHaveTextContent("Cumulative count");
    expect(freq).toHaveTextContent("Level order: declared (ordered scale)");
    expect(f.levels.map((l) => l.cumulative_count)).toEqual([12, 18, 23]);
  });
});

// ── ING-01 / ING-02 selection workflow ───────────────────────────────────────

describe("ING-01 delimiter choice and ING-02 hidden worksheets", () => {
  it("keeps the separator choice available after an ambiguous-delimiter refusal and sends it", async () => {
    await upload("amb.csv", Promise.reject(new Error(JSON.stringify({ detail: { error: "FILE_REJECTED", message: "The delimiter is ambiguous" } }))));
    expect(await screen.findByTestId("descriptive-error")).toHaveTextContent("ambiguous");
    request.mockResolvedValueOnce(PREVIEW);
    fireEvent.change(screen.getByTestId("descriptive-delimiter"), { target: { value: "semicolon" } });
    await screen.findByTestId("descriptive-preview-dims");
    expect(request.mock.calls.at(-1)![1].jsonBody.delimiter).toBe("semicolon");
  });

  it("marks hidden worksheets and requires confirmation before loading one", async () => {
    const xlsxPreview = { ...PREVIEW, file_type: "xlsx", delimiter: null, sheet_name: "Data", sheet_names: ["Old", "Data"],
      sheets: [{ name: "Old", state: "hidden", position: 1 }, { name: "Data", state: "visible", position: 2 }] };
    await upload("book.xlsx", xlsxPreview);
    await screen.findByTestId("descriptive-preview-dims");
    const sel = screen.getByTestId("descriptive-sheet");
    expect(within(sel).getByRole("option", { name: "Old (hidden)" })).toBeInTheDocument();
    fireEvent.change(sel, { target: { value: "Old" } });
    expect(screen.getByTestId("descriptive-hidden-confirm")).toHaveTextContent("hidden worksheet");
    expect(request).toHaveBeenCalledTimes(1);            // nothing loaded before confirmation
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("descriptive-hidden-confirm")).toBeNull();
    fireEvent.change(screen.getByTestId("descriptive-sheet"), { target: { value: "Old" } });
    request.mockResolvedValueOnce({ ...xlsxPreview, sheet_name: "Old" });
    fireEvent.click(screen.getByRole("button", { name: "Analyse the hidden worksheet" }));
    expect(await screen.findByTestId("descriptive-hidden-active")).toHaveTextContent("Old");
    const body = request.mock.calls.at(-1)![1].jsonBody;
    expect(body).toMatchObject({ sheet_name: "Old", confirm_hidden_sheet: true });
  });
});
