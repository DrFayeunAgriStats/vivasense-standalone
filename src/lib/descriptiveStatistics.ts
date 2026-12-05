/**
 * Basic Statistics — Descriptive Statistics v1.0 (backend Issue #92).
 *
 * Thin typed client for /basic-statistics/descriptive/*. The backend engine is
 * authoritative: this module NEVER recomputes a statistical estimate. The only
 * arithmetic performed here is presentation (rounding for display, chart
 * geometry). Disabled unless VITE_DESCRIPTIVE_STATISTICS_V1 === "true"; the
 * backend refuses every request unless its own flag is set, so this flag is
 * not a security boundary.
 */
import { vivaSenseRequest } from "@/services/vivasenseApiClient";

export const DESCRIPTIVE_PATH = "/basic-statistics/descriptive";
export const descriptiveEnabled = import.meta.env.VITE_DESCRIPTIVE_STATISTICS_V1 === "true";
export const DESCRIPTIVE_CONTRACT = "descriptive-v1.0";
const API = "/basic-statistics/descriptive";
export const DESCRIPTIVE_SCOPE =
  "Descriptive statistics summarise the values in your file. They do not test hypotheses, do not assess experimental precision and do not establish suitability for ANOVA, genetic analysis or any other procedure.";


export type FileType = "csv" | "xlsx";
export type Reason = { code: string; message: string };

export interface PreviewColumn {
  index: number;
  name: string;
  suggested_type: "numeric" | "categorical" | "empty";
  counts: { valid: number; missing: number; invalid: number; nonfinite: number };
  n_distinct: number | null;
  n_distinct_capped: boolean;
  example_values: string[];
}

export interface PreviewResponse {
  file_type: FileType;
  encoding: string | null;
  delimiter: string | null;
  sheet_name: string | null;
  sheet_names: string[];
  n_rows: number;
  n_columns: number;
  columns: PreviewColumn[];
  preview_rows: { row: number; values: (string | null)[] }[];
  notices: { code: string; message: string }[];
  type_suggestion_rule: string;
  missing_tokens: string[];
  nonfinite_tokens: string[];
}

export type StatKey =
  | "mean" | "median" | "minimum" | "maximum" | "range" | "variance" | "sd" | "se"
  | "population_variance" | "population_sd" | "q1" | "q3" | "iqr" | "cv_percent" | "skewness" | "excess_kurtosis";

export interface Histogram { rule: string; edges: number[]; counts: number[] }
export interface Boxplot {
  q1: number; median: number; q3: number; whisker_low: number | null; whisker_high: number | null;
  lower_fence: number; upper_fence: number; outlier_values: number[];
}

export interface VariableSummary {
  variable: string;
  unit: string | null;
  ratio_scale_confirmed: boolean;
  counts: { n_total: number; n_valid: number; n_missing: number; n_invalid: number; n_nonfinite: number; n_zero: number; n_negative: number };
  excluded_cells: { invalid: { row: number; value: string }[]; nonfinite: { row: number; value: string }[]; listed_limit: number };
  stats: Record<StatKey, number | null>;
  unavailable: Partial<Record<StatKey, Reason>>;
  mode: { status: "unimodal" | "multimodal" | "no_repeated_values" | "unavailable"; values: number[]; frequency: number | null; n_modes: number; reason?: Reason } | null;
  percentiles: { p: number; value: number | null; reason?: Reason }[];
  confidence_interval: { level: number; lower: number | null; upper: number | null; df?: number | null; t_critical?: number | null; reason?: Reason } | null;
  normality: { test: string; W: number | null; p_value: number | null; n: number; reason?: Reason } | null;
  outliers: { method: string; lower_fence: number | null; upper_fence: number | null; n_flagged: number | null;
              flagged: { row: number; value: number; side: "below" | "above" }[]; reason?: Reason; note?: string } | null;
  distribution: {
    histogram: Histogram | null; boxplot: Boxplot | null;
    density: { bandwidth: number; x: number[]; y: number[]; bandwidth_rule: string } | null; density_reason?: Reason;
    qq: { theoretical: number[]; sample: number[]; line: { slope: number | null; intercept: number | null } } | null; qq_reason?: Reason;
  } | null;
  boxplot?: Boxplot | null;
}

export interface GroupResult {
  key: { factor: string; level: string; is_missing_level: boolean }[];
  label: string;
  n_rows: number;
  summaries: VariableSummary[];
}

export interface FrequencyTable {
  variable: string; n_total: number; n_valid: number; n_missing: number; missing_percent_total: number | null;
  n_levels_observed: number; level_order: string; ordered: boolean;
  levels: { level: string; count: number; percent_valid: number | null; percent_total?: number | null;
            cumulative_count?: number; cumulative_percent_valid?: number | null }[];
  denominators: Record<string, string>; cumulative_note: string | null;
}

export interface Crosstab {
  row_variable: string; column_variable: string; row_levels: string[]; column_levels: string[];
  counts: number[][]; row_totals: number[]; column_totals: number[]; grand_total: number;
  excluded: { row_missing: number; column_missing: number; both_missing: number; total: number };
  row_percent: (number | null)[][]; column_percent: (number | null)[][]; total_percent: (number | null)[][];
  denominators: Record<string, string>; unavailable: (Reason & { applies_to: string; levels: string[] })[]; inference: string;
}

export interface DescriptiveResult {
  status: "success";
  contract_version: string;
  module: string;
  analysis_context: "general";
  engine: Record<string, string | boolean>;
  dataset: { file_type: FileType; sheet_name: string | null; n_rows: number; n_columns: number; notices: { code: string; message: string }[] };
  options: DescriptiveOptions & { numeric_variables: NumericSpec[]; grouping_variables: string[] };
  data_quality: { variables: { variable: string; n_total: number; n_valid: number; n_missing: number; n_invalid: number; n_nonfinite: number }[] };
  numeric: {
    ungrouped: VariableSummary[];
    grouped: null | {
      grouping_factors: string[]; missing_group_policy: string; rows_excluded_missing_group_key: number;
      n_groups_observed: number; group_sizes_equal: boolean; groups: GroupResult[];
      empty_combinations: { label: string; reason: Reason }[]; n_empty_combinations: number;
    };
  };
  frequencies: FrequencyTable[];
  crosstabs: Crosstab[];
  warnings: { code: string; message: string; variable?: string }[];
  interpretation: { variables: Record<string, string[]>; grouped: string[]; categorical: string[]; general: string[] };
  methods: string[];
  scope_statement: string;
  result_digest: string;
}

export interface NumericSpec { name: string; unit?: string | null; ratio_scale_confirmed: boolean }
export interface CategoricalSpec { name: string; level_order?: string[] | null; ordered?: boolean }
export interface DescriptiveOptions {
  ungrouped_summary: boolean;
  confidence_level: 0.9 | 0.95 | 0.99;
  independent_observations_confirmed: boolean;
  include_population_statistics: boolean;
  percentiles: number[];
  shapiro_wilk: boolean;
  outlier_flags: boolean;
  distributions: boolean;
  missing_group_policy: "exclude" | "separate_level";
  include_empty_combinations: boolean;
  include_total_denominator: boolean;
  level_order: "appearance" | "alphabetical" | "frequency";
}

export interface DescriptiveRequest {
  base64_content: string;
  file_type: FileType;
  sheet_name?: string | null;
  numeric_variables: NumericSpec[];
  grouping_variables: string[];
  categorical_variables: CategoricalSpec[];
  crosstabs: { row_variable: string; column_variable: string }[];
  options: DescriptiveOptions;
}

export const defaultOptions: DescriptiveOptions = {
  ungrouped_summary: true,
  confidence_level: 0.95,
  independent_observations_confirmed: false,
  include_population_statistics: false,
  percentiles: [],
  shapiro_wilk: true,
  outlier_flags: true,
  distributions: true,
  missing_group_policy: "exclude",
  include_empty_combinations: true,
  include_total_denominator: true,
  level_order: "appearance",
};

export function fileTypeOf(name: string): FileType | null {
  const n = name.toLowerCase();
  if (n.endsWith(".csv")) return "csv";
  if (n.endsWith(".xlsx")) return "xlsx";
  return null;
}

export function previewDataset(base64_content: string, file_type: FileType, sheet_name?: string | null) {
  return vivaSenseRequest<PreviewResponse>(`${API}/preview`, {
    method: "POST", jsonBody: { base64_content, file_type, sheet_name: sheet_name ?? null },
  });
}

export async function analyseDescriptive(request: DescriptiveRequest): Promise<DescriptiveResult> {
  const result = await vivaSenseRequest<DescriptiveResult>(`${API}/analyze`, { method: "POST", jsonBody: request });
  if (result.status !== "success" || result.contract_version !== DESCRIPTIVE_CONTRACT
      || result.analysis_context !== "general" || !result.result_digest) {
    throw new Error("The server returned a result that does not match the Descriptive Statistics v1.0 contract.");
  }
  const asked = request.numeric_variables.map((v) => v.name).join("\u0000");
  if (request.options.ungrouped_summary && result.numeric.ungrouped.map((s) => s.variable).join("\u0000") !== asked) {
    throw new Error("The server returned results for different variables than were requested.");
  }
  return result;
}

export type ExportFormat = "csv" | "xlsx" | "docx";
export type CsvTable = "summary" | "grouped" | "frequencies" | "crosstabs" | "outliers" | "data_quality";

export async function exportDescriptive(
  format: ExportFormat, request: DescriptiveRequest, digest: string,
  presentation: { decimals: number; columns?: string[] | null; table?: CsvTable },
): Promise<Blob> {
  return vivaSenseRequest<Blob>(`${API}/export/${format}`, {
    method: "POST", responseType: "blob",
    jsonBody: { analysis: request, expected_digest: digest, presentation },
  });
}

// ── Presentation helpers (no statistical computation) ───────────────────────

/** Display a backend value rounded to `decimals`. Never invents a number for null. */
export function show(value: number | null | undefined, decimals: number): string {
  if (value === null || value === undefined) return "—";
  if (!Number.isFinite(value)) return "—";
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  const a = Math.abs(value);
  if (a !== 0 && (a >= 1e9 || a < 10 ** -decimals)) return value.toExponential(Math.max(decimals - 1, 2));
  return value.toFixed(decimals);
}

export function showP(p: number | null | undefined): string {
  if (p === null || p === undefined) return "—";
  return p < 0.001 ? "< 0.001" : p.toFixed(3);
}

export const SUMMARY_COLUMNS: { key: string; label: string; help: string; group?: "count" | "default" | "optional" }[] = [
  { key: "n_total", label: "N total", help: "Rows in scope, including missing and excluded cells", group: "count" },
  { key: "n_valid", label: "N valid", help: "Cells holding a finite number", group: "count" },
  { key: "n_missing", label: "Missing", help: "Empty cells and missing codes", group: "count" },
  { key: "n_invalid", label: "Non-numeric", help: "Text that is not a number; excluded, listed by row", group: "count" },
  { key: "n_nonfinite", label: "Non-finite", help: "NaN or infinity; excluded, listed by row", group: "count" },
  { key: "mean", label: "Mean", help: "Arithmetic mean of valid values", group: "default" },
  { key: "median", label: "Median", help: "Type 7 50th percentile", group: "default" },
  { key: "mode", label: "Mode", help: "Most frequent value(s); none if no value repeats", group: "optional" },
  { key: "minimum", label: "Min", help: "Smallest valid value", group: "default" },
  { key: "maximum", label: "Max", help: "Largest valid value", group: "default" },
  { key: "range", label: "Range", help: "Max − min", group: "optional" },
  { key: "variance", label: "Variance", help: "Sample variance, divisor n − 1", group: "optional" },
  { key: "sd", label: "SD", help: "Sample standard deviation, divisor n − 1: spread of individual values", group: "default" },
  { key: "se", label: "SE", help: "Standard error of the mean, SD/√n: only with confirmed independent units", group: "default" },
  { key: "population_variance", label: "Pop. variance", help: "Divisor n; only when requested", group: "optional" },
  { key: "population_sd", label: "Pop. SD", help: "Divisor n; only when requested", group: "optional" },
  { key: "q1", label: "Q1", help: "Type 7 25th percentile", group: "default" },
  { key: "q3", label: "Q3", help: "Type 7 75th percentile", group: "default" },
  { key: "iqr", label: "IQR", help: "Q3 − Q1", group: "optional" },
  { key: "cv_percent", label: "CV %", help: "100 × SD / mean, ratio-scale variables only. Observed relative dispersion, not experimental precision", group: "default" },
  { key: "skewness", label: "Skewness", help: "Adjusted Fisher–Pearson G1", group: "optional" },
  { key: "excess_kurtosis", label: "Excess kurtosis", help: "Adjusted G2 (0 for a normal distribution)", group: "optional" },
  { key: "ci", label: "CI for mean", help: "Student t interval; only with confirmed independent units", group: "default" },
  { key: "shapiro", label: "Shapiro–Wilk p", help: "Raw values only; not a residual diagnostic", group: "optional" },
  { key: "n_outliers", label: "IQR flags", help: "Values outside 1.5 × IQR fences; flags, not errors", group: "optional" },
];

export const DEFAULT_VISIBLE = new Set(SUMMARY_COLUMNS.filter((c) => c.group !== "optional").map((c) => c.key));

/** Cell text + optional unavailability reason for a summary-table column. */
export function summaryCell(s: VariableSummary, key: string, decimals: number): { text: string; reason?: Reason } {
  const c = s.counts as Record<string, number>;
  if (key in c) return { text: String(c[key]) };
  if (key === "mode") {
    const m = s.mode;
    if (!m || m.status === "unavailable") return { text: "—", reason: m?.reason };
    if (m.status === "no_repeated_values") return { text: "none", reason: m.reason };
    const vals = m.values.map((v) => show(v, decimals)).join(", ");
    return { text: m.n_modes > m.values.length ? `${vals} … (${m.n_modes} modes)` : vals };
  }
  if (key === "ci") {
    const ci = s.confidence_interval;
    if (!ci || ci.lower === null || ci.upper === null) return { text: "—", reason: ci?.reason };
    return { text: `${show(ci.lower, decimals)} to ${show(ci.upper, decimals)}` };
  }
  if (key === "shapiro") {
    const n = s.normality;
    if (!n || n.p_value === null) return { text: "—", reason: n?.reason };
    return { text: showP(n.p_value) };
  }
  if (key === "n_outliers") {
    const o = s.outliers;
    return o && o.n_flagged !== null ? { text: String(o.n_flagged) } : { text: "—", reason: o?.reason };
  }
  const k = key as StatKey;
  const v = s.stats[k];
  return v === null ? { text: "—", reason: s.unavailable[k] } : { text: show(v, decimals) };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SAMPLE_DATASETS = [
  { id: "maize", file: "maize_variety_trial.csv", title: "Maize variety trial (agricultural)",
    description: "Synthetic: 2 locations × 4 varieties × 3 plots, one plot lost, a missing location, an invalid yield entry and an unusual plant height.",
    numeric: [{ name: "GrainYield_t_ha", unit: "t/ha", ratio: true }, { name: "PlantHeight_cm", unit: "cm", ratio: true }, { name: "DaysToSilking", unit: "days", ratio: true }],
    grouping: ["Variety"], categorical: ["StalkLodging"] },
  { id: "survey", file: "farmer_survey.csv", title: "Farmer survey (general)",
    description: "Synthetic: 40 respondents with region, gender, education, farm size and adoption of improved seed.",
    numeric: [{ name: "FarmSize_ha", unit: "ha", ratio: true }, { name: "Age_years", unit: "years", ratio: true }],
    grouping: ["Region"], categorical: ["Education", "AdoptedImprovedSeed"] },
  { id: "soil", file: "soil_laboratory.csv", title: "Soil laboratory results",
    description: "Synthetic: pH, organic carbon, total N and soil temperature for two sites and depths. pH and temperature are not ratio-scale.",
    numeric: [{ name: "pH", unit: "", ratio: false }, { name: "OrganicCarbon_pct", unit: "%", ratio: true }, { name: "SoilTemp_C", unit: "°C", ratio: false }],
    grouping: ["Site"], categorical: [] },
  { id: "iris", file: "iris.csv", title: "Fisher's iris (public teaching data)",
    description: "Anderson (1935) / Fisher (1936): 150 flowers, four measurements, three species.",
    numeric: [{ name: "Sepal.Length", unit: "cm", ratio: true }, { name: "Petal.Length", unit: "cm", ratio: true }],
    grouping: ["Species"], categorical: ["Species"] },
] as const;
