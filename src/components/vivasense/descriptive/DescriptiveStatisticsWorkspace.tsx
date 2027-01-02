/**
 * Descriptive Statistics v1.0 workspace (Basic Statistics). Standalone: it
 * needs no experimental design, genotype or replication column and never calls
 * the design workflow. Every statistic, chart mark and export comes from the
 * single authoritative backend engine; this component only collects choices
 * and presents the payload.
 */
import { useMemo, useState, type ChangeEvent } from "react";
import { AlertTriangle, Download, FileSpreadsheet, HelpCircle, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  analyseDescriptive, defaultOptions, DEFAULT_VISIBLE, downloadBlob, exportDescriptive, fileTypeOf, previewDataset,
  SAMPLE_DATASETS, show, showP, summaryCell, SUMMARY_COLUMNS, exportColumns, matchVariables,
  type CategoricalSpec, type CsvTable, type Delimiter, type DescriptiveOptions, type DescriptiveRequest,
  type DescriptiveResult, type ExportFormat, type FileType, type PreviewChoice, type PreviewResponse, type VariableSummary,
} from "@/lib/descriptiveStatistics";
import { DESCRIPTIVE_TOPICS, explainVariable, matchDescriptiveTopic, type HelpAnswer } from "@/lib/descriptiveStatisticsHelp";
import { PRACTICE_CSV } from "@/pages/public/weeklyContent";
import { fileToBase64 } from "@/lib/geneticsUploadApi";
import { BoxplotChart, DensityChart, FrequencyBars, HistogramChart, MeanCIChart, QQChart } from "./DescriptiveCharts";
import { CrosstabTable, GroupedPercentiles, LevelOrderEditor, type PctView } from "./DescriptiveTables";

type Role = "numeric" | "categorical" | "ignore";
interface ColumnChoice {
  role: Role; unit: string; ratio: boolean; grouping: boolean; frequency: boolean;
  /** UI-05: explicit level order (null = use the selected category order) and whether the scale is ordered */
  levelOrder: string[] | null; ordered: boolean;
}

const control = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
// Use the very same public CSV as the lesson (not the larger maize demo).
// The sample only sets editable presentation choices. It never runs analysis
// or assumes independence of the plot observations.
const WEEKLY_SAMPLE = {
  id: "weekly-01",
  file: "VivaSense_Weekly_01_Maize_Yield.csv",
  title: "VivaSense Weekly 01 — maize yield (12 plots)",
  numeric: [{ name: "GrainYield_t_ha", unit: "t/ha", ratio: true }],
  grouping: ["Genotype"],
  categorical: [],
} as const;
const WORKSPACE_SAMPLES = [WEEKLY_SAMPLE, ...SAMPLE_DATASETS] as const;
type WorkspaceSample = (typeof WORKSPACE_SAMPLES)[number];
const TABS = ["quality", "summary", "grouped", "frequencies", "crosstabs", "graphs", "interpretation", "ask"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = {
  quality: "Data quality", summary: "Summary", grouped: "Grouped", frequencies: "Frequencies",
  crosstabs: "Cross-tabs", graphs: "Graphs", interpretation: "Interpretation & methods", ask: "Ask VivaSense",
};

function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    const d = parsed.detail ?? parsed;
    if (typeof d === "string") return d;
    if (d?.message) return d.message;
    if (Array.isArray(d)) return d.map((e: { msg?: string }) => e.msg).filter(Boolean).join("; ");
  } catch { /* plain text */ }
  return raw || "The request failed.";
}

function Section({ title, children, step }: { title: string; children: React.ReactNode; step?: number }) {
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold">{step ? `${step}. ` : ""}{title}</h2>
      {children}
    </section>
  );
}

function ReasonNote({ reason }: { reason?: { code: string; message: string } }) {
  if (!reason) return null;
  return <span className="sr-only">{` (${reason.message})`}</span>;
}

function SummaryTable({ rows, columns, decimals, caption }:
  { rows: { label?: string; s: VariableSummary }[]; columns: string[]; decimals: number; caption: string }) {
  const cols = SUMMARY_COLUMNS.filter((c) => columns.includes(c.key));
  return (
    <div className="relative overflow-x-auto rounded-md border border-border">
      <table className="w-full min-w-max text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/60 text-left">
          <tr>
            {rows.some((r) => r.label) && <th scope="col" className="px-3 py-2 font-medium">Group</th>}
            <th scope="col" className="px-3 py-2 font-medium">Variable</th>
            {cols.map((c) => <th key={c.key} scope="col" title={c.help} className="px-3 py-2 text-right font-medium">{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, s }, i) => (
            <tr key={`${label ?? ""}-${s.variable}-${i}`} className="border-t border-border">
              {rows.some((r) => r.label) && <th scope="row" className="px-3 py-2 text-left font-normal">{label}</th>}
              <th scope="row" className="px-3 py-2 text-left font-medium">{s.variable}{s.unit ? ` (${s.unit})` : ""}</th>
              {cols.map((c) => {
                const cell = summaryCell(s, c.key, decimals);
                return (
                  <td key={c.key} className="px-3 py-2 text-right tabular-nums" title={cell.reason?.message}>
                    {cell.text}{cell.reason && cell.text === "—" && <sup aria-hidden="true" className="ml-0.5 text-muted-foreground">†</sup>}
                    <ReasonNote reason={cell.reason} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReasonList({ summaries }: { summaries: VariableSummary[] }) {
  const items = new Map<string, string>();
  for (const s of summaries) {
    for (const r of Object.values(s.unavailable)) if (r) items.set(r.code, r.message);
    for (const r of [s.confidence_interval?.reason, s.normality?.reason, s.outliers?.reason, s.mode?.reason]) if (r) items.set(r.code, r.message);
  }
  if (!items.size) return null;
  return (
    <div className="rounded-md bg-muted/40 p-3 text-xs">
      <p className="font-medium">† Not reported, and why</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {[...items].map(([code, msg]) => <li key={code}><span className="font-mono">{code}</span>: {msg}</li>)}
      </ul>
    </div>
  );
}

function AnswerCard({ answer }: { answer: HelpAnswer }) {
  return (
    <div className="space-y-2 rounded-md border border-border bg-muted/30 p-4 text-sm" aria-live="polite">
      <p className="font-semibold">{answer.title}</p>
      {answer.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

export function DescriptiveStatisticsWorkspace() {
  const [fileName, setFileName] = useState("");
  const [content, setContent] = useState<{ base64: string; type: FileType } | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | null>(null);
  const [hiddenConfirmed, setHiddenConfirmed] = useState(false);
  /** ING-02: a hidden worksheet the user picked, awaiting explicit confirmation */
  const [pendingHidden, setPendingHidden] = useState<string | null>(null);
  const [pctView, setPctView] = useState<PctView>("row");
  const [choices, setChoices] = useState<Record<string, ColumnChoice>>({});
  const [crosstabs, setCrosstabs] = useState<{ row_variable: string; column_variable: string }[]>([]);
  const [ctRow, setCtRow] = useState("");
  const [ctCol, setCtCol] = useState("");
  const [options, setOptions] = useState<DescriptiveOptions>(defaultOptions);
  const [percentileText, setPercentileText] = useState("");
  const [busy, setBusy] = useState<null | "preview" | "analysis" | ExportFormat>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DescriptiveResult | null>(null);
  const [request, setRequest] = useState<DescriptiveRequest | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [decimals, setDecimals] = useState(3);
  const [visible, setVisible] = useState<Set<string>>(new Set(DEFAULT_VISIBLE));
  const [graphVar, setGraphVar] = useState("");
  const [csvTable, setCsvTable] = useState<CsvTable>("summary");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<HelpAnswer | null>(null);

  const columns = preview?.columns ?? [];
  const numericCols = columns.filter((c) => choices[c.name]?.role === "numeric").map((c) => c.name);
  const categoricalCols = columns.filter((c) => choices[c.name]?.role === "categorical").map((c) => c.name);
  const groupingCols = categoricalCols.filter((n) => choices[n]?.grouping);
  const frequencyCols = categoricalCols.filter((n) => choices[n]?.frequency);

  function resetResult() { setResult(null); setRequest(null); setError(null); setAnswer(null); }

  function applyPreview(p: PreviewResponse, sample?: WorkspaceSample) {
    setPreview(p);
    const next: Record<string, ColumnChoice> = {};
    for (const c of p.columns) {
      const sn = sample?.numeric.find((v) => v.name === c.name);
      const role: Role = sample
        ? sn ? "numeric" : (sample.grouping as readonly string[]).includes(c.name) || (sample.categorical as readonly string[]).includes(c.name) ? "categorical" : "ignore"
        : c.suggested_type === "numeric" ? "numeric" : c.suggested_type === "categorical" ? "categorical" : "ignore";
      next[c.name] = {
        role, unit: sn?.unit ?? "", ratio: sn ? sn.ratio : false,
        grouping: sample ? (sample.grouping as readonly string[]).includes(c.name) : false,
        frequency: sample ? (sample.categorical as readonly string[]).includes(c.name) : role === "categorical",
        levelOrder: null, ordered: false,
      };
    }
    setChoices(next);
    setCrosstabs([]);
  }

  async function loadPreview(base64: string, type: FileType, choice: PreviewChoice, sample?: WorkspaceSample) {
    setBusy("preview");
    resetResult();
    setPendingHidden(null);
    setContent({ base64, type });       // kept on refusal so that a separator can be chosen (ING-01)
    setDelimiter(type === "csv" ? choice.delimiter ?? null : null);
    try {
      const p = await previewDataset(base64, type, choice);
      setSheet(p.sheet_name);
      setHiddenConfirmed(type === "xlsx" && !!choice.confirm_hidden_sheet
        && (p.sheets ?? []).some((x) => x.name === p.sheet_name && x.state !== "visible"));
      applyPreview(p, sample);
    } catch (err) {
      setPreview(null);
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const type = fileTypeOf(file.name);
    if (!type) { setError("Choose a .csv or .xlsx file."); return; }
    if (file.size > MAX_FILE_BYTES) { setError("The file is larger than 10 MB."); return; }
    setFileName(file.name);
    await loadPreview(await fileToBase64(file), type, {});
  }

  async function onSample(id: string) {
    const sample = WORKSPACE_SAMPLES.find((s) => s.id === id);
    if (!sample || busy) return;
    setError(null);
    setBusy("preview");
    try {
      const res = await fetch(sample.id === "weekly-01" ? PRACTICE_CSV : `/samples/descriptive/${sample.file}`);
      if (!res.ok) throw new Error("The sample dataset could not be loaded.");
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      if (sample.id === "weekly-01") { setOptions({ ...defaultOptions, independent_observations_confirmed: false }); setPercentileText(""); }
      setFileName(`${sample.file} (sample)`);
      await loadPreview(btoa(bin), "csv", {}, sample);
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(null); }
  }

  function setChoice(name: string, patch: Partial<ColumnChoice>) {
    setChoices((c) => ({ ...c, [name]: { ...c[name], ...patch } }));
    resetResult();
  }

  function parsePercentiles(): number[] | string {
    const parts = percentileText.split(/[,\s]+/).filter(Boolean);
    const out: number[] = [];
    for (const p of parts) {
      const v = Number(p);
      if (!Number.isFinite(v) || v <= 0 || v >= 100) return `Percentile "${p}" must be a number strictly between 0 and 100.`;
      if (!out.includes(v)) out.push(v);
    }
    if (out.length > 20) return "At most 20 percentiles can be requested.";
    return out;
  }

  const buildRequest = (): DescriptiveRequest | string => {
    if (!content) return "Upload a dataset or choose a sample first.";
    if (!numericCols.length && !frequencyCols.length && !crosstabs.length) return "Select at least one numeric variable, categorical variable or cross-tabulation.";
    if (groupingCols.length && !numericCols.length) return "Grouping summarises numeric variables: select at least one numeric variable.";
    const percentiles = parsePercentiles();
    if (typeof percentiles === "string") return percentiles;
    // UI-05: a declared order is sent for every categorical variable that has one (frequency tables, cross-tabs and
    // group order all follow it); a variable with a declared order is listed even if only used for grouping.
    const catSpec = (n: string): CategoricalSpec => (choices[n].levelOrder
      ? { name: n, level_order: choices[n].levelOrder, ordered: choices[n].ordered } : { name: n });
    const catNames = categoricalCols.filter((n) => choices[n].frequency || choices[n].levelOrder);
    return {
      base64_content: content.base64, file_type: content.type, sheet_name: content.type === "xlsx" ? sheet : null,
      delimiter: content.type === "csv" ? delimiter : null,
      confirm_hidden_sheet: content.type === "xlsx" ? hiddenConfirmed : false,
      numeric_variables: numericCols.map((n) => ({ name: n, unit: choices[n].unit.trim() || null, ratio_scale_confirmed: choices[n].ratio })),
      grouping_variables: groupingCols,
      categorical_variables: catNames.map(catSpec),
      crosstabs,
      options: { ...options, ungrouped_summary: options.ungrouped_summary || !groupingCols.length, percentiles },
    };
  };

  async function run() {
    const req = buildRequest();
    if (typeof req === "string") { setError(req); return; }
    setBusy("analysis");
    resetResult();
    try {
      const r = await analyseDescriptive(req);
      setResult(r);
      setRequest(req);
      setGraphVar(req.numeric_variables[0]?.name ?? "");
      setTab(r.numeric.ungrouped.length ? "summary" : r.numeric.grouped ? "grouped" : r.frequencies.length ? "frequencies" : "crosstabs");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function doExport(fmt: ExportFormat) {
    if (!result || !request) return;
    setBusy(fmt);
    setError(null);
    try {
      const blob = await exportDescriptive(fmt, request, result.result_digest,
        { decimals, columns: exportColumns(SUMMARY_COLUMNS.filter((c) => visible.has(c.key)).map((c) => c.key)), table: csvTable });
      const suffix = fmt === "csv" ? `_${csvTable}.csv` : fmt === "xlsx" ? ".xlsx" : ".docx";
      downloadBlob(blob, `VivaSense_Descriptive_Statistics${suffix}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  function ask(q: string, variable?: string) {
    setQuestion(q);
    const base = matchDescriptiveTopic(q);
    // ASK-01: whole-name matching (never a substring of another word); an explicit button names the variable exactly
    const names = result?.numeric.ungrouped.map((v) => v.variable) ?? [];
    const hits = variable ? [variable] : matchVariables(q, names);
    if (hits.length > 1) {
      setAnswer({ title: "Which variable do you mean?", paragraphs: [
        `Your question names more than one variable (${hits.join(", ")}). Use one of the “Explain …” buttons, or ask about one variable at a time.`,
      ] });
      return;
    }
    const s = hits.length === 1 ? result?.numeric.ungrouped.find((v) => v.variable === hits[0]) : undefined;
    if (s && result) setAnswer(explainVariable(result, s, decimals));
    else setAnswer(base ?? { title: "No matching explanation", paragraphs: [
      "This assistant answers questions about the descriptive statistics on this page: SD and SE, sample versus population variance, missing values, CV, outlier flags, Shapiro–Wilk, independence and what descriptive statistics cannot decide.",
      "Name a variable from your results (for example its column name) to get an explanation of its own values.",
    ] });
  }

  const graphSummary = result?.numeric.ungrouped.find((s) => s.variable === graphVar) ?? null;
  const groupedBoxes = useMemo(() => {
    const g = result?.numeric.grouped;
    if (!g || !graphVar) return [];
    return g.groups.flatMap((grp) => {
      const s = grp.summaries.find((x) => x.variable === graphVar);
      const box = s?.boxplot ?? s?.distribution?.boxplot ?? null;
      return s && box ? [{ label: grp.label, n: s.counts.n_valid, box }] : [];
    });
  }, [result, graphVar]);
  const groupedCIs = useMemo(() => {
    const g = result?.numeric.grouped;
    if (!g || !graphVar) return [];
    return g.groups.flatMap((grp) => {
      const s = grp.summaries.find((x) => x.variable === graphVar);
      const ci = s?.confidence_interval;
      return s && ci && ci.lower !== null && ci.upper !== null && s.stats.mean !== null
        ? [{ label: grp.label, n: s.counts.n_valid, mean: s.stats.mean, lower: ci.lower, upper: ci.upper }] : [];
    });
  }, [result, graphVar]);

  const availableTabs = TABS.filter((t) => {
    if (!result) return false;
    if (t === "summary") return result.numeric.ungrouped.length > 0;
    if (t === "grouped") return !!result.numeric.grouped;
    if (t === "frequencies") return result.frequencies.length > 0;
    if (t === "crosstabs") return result.crosstabs.length > 0;
    if (t === "graphs") return result.numeric.ungrouped.length > 0 || !!result.numeric.grouped || result.frequencies.length > 0;
    return true;
  });

  return (
    <div className="space-y-5" data-testid="descriptive-workspace">
      <Section step={1} title="Data">
        <p className="text-sm text-muted-foreground">
          Upload a CSV or Excel (.xlsx) file with one row per observation and variable names in the first row, or start from a sample dataset.
          No experimental design, genotype or replication column is needed.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 space-y-1 text-sm">
            <span className="font-medium">Upload file</span>
            <span className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-dashed border-input px-3 text-muted-foreground hover:bg-muted">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{fileName || "Choose a .csv or .xlsx file (max 10 MB)"}</span>
              <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={busy !== null} onChange={onFile} data-testid="descriptive-file" aria-label="Upload CSV or XLSX file" />
            </span>
          </label>
          <label className="flex-1 space-y-1 text-sm">
            <span className="font-medium">or load a sample</span>
            <select className={control} value="" disabled={busy !== null} onChange={(e) => void onSample(e.target.value)} data-testid="descriptive-sample" aria-label="Sample dataset">
              <option value="">Choose a sample dataset…</option>
              {WORKSPACE_SAMPLES.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-col gap-2 rounded-md border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium">Practise with VivaSense Weekly</p>
            <p className="text-xs text-muted-foreground">Episode 01 · 12 simulated maize plots. Load the lesson dataset, then review your variable choices.</p>
          </div>
          <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void onSample("weekly-01")} className="shrink-0">Load Episode 01 sample</Button>
        </div>
        {content?.type === "csv" && (
              <label className="block max-w-xs space-y-1 text-sm">
                <span className="font-medium">Column separator</span>
                <select className={control} value={delimiter ?? "auto"} data-testid="descriptive-delimiter"
                  onChange={(e) => void loadPreview(content.base64, "csv", { delimiter: e.target.value === "auto" ? null : e.target.value as Delimiter })}>
                  <option value="auto">Detect automatically (refused if ambiguous)</option>
                  <option value="comma">Comma ( , )</option><option value="semicolon">Semicolon ( ; )</option><option value="tab">Tab</option>
                </select>
              </label>
            )}
        {busy === "preview" && <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Reading file…</p>}
        {preview && (
          <div className="space-y-2">
            <p className="text-sm" data-testid="descriptive-preview-dims">
              {preview.n_rows} data rows × {preview.n_columns} columns
              {preview.delimiter ? ` · ${preview.delimiter}-delimited` : ""}
              {preview.encoding ? ` · ${preview.encoding}` : ""}
            </p>
            {(preview.sheets?.length ?? preview.sheet_names.length) > 1 && content && (
              <label className="block max-w-sm space-y-1 text-sm">
                <span className="font-medium">Worksheet</span>
                <select className={control} value={pendingHidden ?? sheet ?? ""} data-testid="descriptive-sheet"
                  onChange={(e) => {
                    const target = (preview.sheets ?? []).find((x) => x.name === e.target.value);
                    if (target && target.state !== "visible") setPendingHidden(target.name);
                    else void loadPreview(content.base64, content.type, { sheet_name: e.target.value });
                  }}>
                  {(preview.sheets ?? preview.sheet_names.map((n, i) => ({ name: n, state: "visible" as const, position: i + 1 }))).map((x) => (
                    <option key={x.name} value={x.name}>{x.name}{x.state === "visible" ? "" : x.state === "hidden" ? " (hidden)" : " (very hidden)"}</option>
                  ))}
                </select>
              </label>
            )}
            {pendingHidden && content && (
              <div role="alertdialog" aria-labelledby="hidden-sheet-title" className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950" data-testid="descriptive-hidden-confirm">
                <p id="hidden-sheet-title" className="font-medium">“{pendingHidden}” is a hidden worksheet.</p>
                <p>Hidden worksheets often hold old, draft or lookup data that the workbook’s author did not intend to show. Analyse it only if you are sure it holds the observations you want.</p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={() => void loadPreview(content.base64, content.type, { sheet_name: pendingHidden, confirm_hidden_sheet: true })}>Analyse the hidden worksheet</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setPendingHidden(null)}>Cancel</Button>
                </div>
              </div>
            )}
            {hiddenConfirmed && <p className="text-xs font-medium text-amber-900" data-testid="descriptive-hidden-active">You are analysing the hidden worksheet “{sheet}”.</p>}
            {preview.notices.map((n) => (
              <p key={n.code} className="flex gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />{n.message}</p>
            ))}
            <div role="region" aria-label="Dataset preview (scrollable)" tabIndex={0} className="relative max-h-48 overflow-auto rounded-md border border-border focus-visible:ring-2 focus-visible:ring-ring sm:max-h-64">
              <table className="w-full min-w-max text-xs">
                <caption className="sr-only">First rows of the uploaded data</caption>
                <thead className="sticky top-0 bg-muted text-left">
                  <tr><th scope="col" className="px-2 py-1">Row</th>{preview.columns.map((c) => <th key={c.index} scope="col" className="px-2 py-1">{c.name}</th>)}</tr>
                </thead>
                <tbody>
                  {preview.preview_rows.map((r) => (
                    <tr key={r.row} className="border-t border-border">
                      <td className="px-2 py-1 text-muted-foreground">{r.row}</td>
                      {r.values.map((v, i) => <td key={i} className="px-2 py-1">{v === null || v === "" ? <span className="text-muted-foreground">·</span> : v}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Row numbers are spreadsheet rows (the header is row 1).</p>
          </div>
        )}
      </Section>

      {preview && (
        <Section step={2} title="Confirm variable types">
          <p className="text-sm text-muted-foreground">
            Suggested types are only a starting point ({preview.type_suggestion_rule}). Confirm each column. Tick “ratio scale” only for
            measurements with a true zero and no negative values (yield, mass, counts); this is required before a CV is reported.
          </p>
          <div className="relative overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-max text-sm">
              <caption className="sr-only">Variable types and roles</caption>
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th scope="col" className="px-3 py-2">Column</th>
                  <th scope="col" className="px-3 py-2">Type</th><th scope="col" className="px-3 py-2">Unit</th>
                  <th scope="col" className="px-3 py-2 text-center">Ratio scale</th><th scope="col" className="px-3 py-2 text-center">Group by</th>
                  <th scope="col" className="px-3 py-2 text-center">Frequencies</th>
                  <th scope="col" className="px-3 py-2">Level order</th>
                </tr>
              </thead>
              <tbody>
                {preview.columns.map((c) => {
                  const ch = choices[c.name];
                  if (!ch) return null;
                  return (
                    <tr key={c.index} className="border-t border-border" data-testid={`descriptive-col-${c.name}`}>
                      <th scope="row" className="px-3 py-2 text-left font-medium">
                        {c.name}
                        <span className="block text-xs font-normal text-muted-foreground">e.g. {c.example_values.slice(0, 3).join(", ") || "—"}</span>
                        <span className="block text-xs font-normal text-muted-foreground">
                          {c.counts.valid} numeric · {c.counts.missing} missing · {c.counts.invalid} text{c.counts.nonfinite ? ` · ${c.counts.nonfinite} non-finite` : ""}
                        </span>
                      </th>
                      <td className="px-3 py-2">
                        <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={ch.role} aria-label={`Type of ${c.name}`}
                          onChange={(e) => setChoice(c.name, { role: e.target.value as Role })}>
                          <option value="numeric">Numeric</option><option value="categorical">Categorical</option><option value="ignore">Ignore</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        {ch.role === "numeric" && <Input className="h-9 w-24" value={ch.unit} maxLength={40} aria-label={`Unit of ${c.name}`}
                          onChange={(e) => setChoice(c.name, { unit: e.target.value })} placeholder="unit" />}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ch.role === "numeric" && <input type="checkbox" className="h-4 w-4" checked={ch.ratio} aria-label={`${c.name} is ratio scale`}
                          onChange={(e) => setChoice(c.name, { ratio: e.target.checked })} />}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ch.role === "categorical" && <input type="checkbox" className="h-4 w-4" checked={ch.grouping} aria-label={`Group numeric summaries by ${c.name}`}
                          onChange={(e) => setChoice(c.name, { grouping: e.target.checked })} />}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ch.role === "categorical" && <input type="checkbox" className="h-4 w-4" checked={ch.frequency} aria-label={`Frequency table for ${c.name}`}
                          onChange={(e) => setChoice(c.name, { frequency: e.target.checked })} />}
                      </td>
                      <td className="px-3 py-2 align-top">
                        {ch.role === "categorical" && <LevelOrderEditor name={c.name} levels={c.levels} order={ch.levelOrder} ordered={ch.ordered}
                          onChange={(order, ordered) => setChoice(c.name, { levelOrder: order, ordered: ordered && !!order })} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {categoricalCols.length >= 2 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Two-way cross-tabulations (optional)</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select className={control} value={ctRow} onChange={(e) => setCtRow(e.target.value)} aria-label="Cross-tab rows">
                  <option value="">Rows…</option>{categoricalCols.map((n) => <option key={n}>{n}</option>)}
                </select>
                <select className={control} value={ctCol} onChange={(e) => setCtCol(e.target.value)} aria-label="Cross-tab columns">
                  <option value="">Columns…</option>{categoricalCols.filter((n) => n !== ctRow).map((n) => <option key={n}>{n}</option>)}
                </select>
                <Button type="button" variant="outline" disabled={!ctRow || !ctCol || ctRow === ctCol}
                  onClick={() => { if (!crosstabs.some((c) => c.row_variable === ctRow && c.column_variable === ctCol)) setCrosstabs([...crosstabs, { row_variable: ctRow, column_variable: ctCol }]); resetResult(); }}>
                  Add
                </Button>
              </div>
              {crosstabs.map((c, i) => (
                <p key={i} className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-1 text-sm">
                  {c.row_variable} × {c.column_variable}
                  <button type="button" className="text-xs underline" onClick={() => { setCrosstabs(crosstabs.filter((_, k) => k !== i)); resetResult(); }}>remove</button>
                </p>
              ))}
            </div>
          )}
        </Section>
      )}

      {preview && (
        <Section step={3} title="Options">
          <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={options.independent_observations_confirmed} data-testid="descriptive-independent"
              onChange={(e) => { setOptions({ ...options, independent_observations_confirmed: e.target.checked }); resetResult(); }} />
            <span>
              <span className="font-medium">Each row is an independent observational unit.</span> Tick only if true. Several plants from one plot,
              repeated measurements of one animal or technical replicates are <em>not</em> independent. Standard errors and confidence intervals are
              reported only when this is confirmed.
            </span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-sm"><span className="font-medium">Confidence level</span>
              <select className={control} value={options.confidence_level}
                onChange={(e) => { setOptions({ ...options, confidence_level: Number(e.target.value) as 0.9 | 0.95 | 0.99 }); resetResult(); }}>
                <option value={0.9}>90%</option><option value={0.95}>95%</option><option value={0.99}>99%</option>
              </select>
            </label>
            <label className="space-y-1 text-sm"><span className="font-medium">Extra percentiles (e.g. 5, 10, 90, 95)</span>
              <Input value={percentileText} onChange={(e) => { setPercentileText(e.target.value); resetResult(); }} placeholder="optional" />
            </label>
            {groupingCols.length > 0 && (
              <label className="space-y-1 text-sm"><span className="font-medium">Rows with a missing group label</span>
                <select className={control} value={options.missing_group_policy}
                  onChange={(e) => { setOptions({ ...options, missing_group_policy: e.target.value as "exclude" | "separate_level" }); resetResult(); }}>
                  <option value="exclude">Exclude from grouped summaries (counted)</option>
                  <option value="separate_level">Show as a separate “(missing)” group</option>
                </select>
              </label>
            )}
            <label className="space-y-1 text-sm"><span className="font-medium">Order of categories</span>
              <select className={control} value={options.level_order}
                onChange={(e) => { setOptions({ ...options, level_order: e.target.value as DescriptiveOptions["level_order"] }); resetResult(); }}>
                <option value="appearance">As they appear in the file</option><option value="alphabetical">Alphabetical</option><option value="frequency">Most frequent first</option>
              </select>
            </label>
          </div>
          <fieldset className="grid gap-2 text-sm sm:grid-cols-2">
            <legend className="sr-only">Additional output</legend>
            {([
              ["shapiro_wilk", "Shapiro–Wilk test on raw values (3 ≤ n ≤ 5000)"],
              ["outlier_flags", "Flag values outside 1.5 × IQR fences"],
              ["distributions", "Graph data (histogram, boxplot, density, Q–Q)"],
              ["include_population_statistics", "Also report population variance and SD (divisor n)"],
            ] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={options[k]} onChange={(e) => { setOptions({ ...options, [k]: e.target.checked }); resetResult(); }} />
                {label}
              </label>
            ))}
            {groupingCols.length > 0 && (
              <label className="flex items-center gap-2">
                <input type="checkbox" className="h-4 w-4" checked={options.ungrouped_summary} onChange={(e) => { setOptions({ ...options, ungrouped_summary: e.target.checked }); resetResult(); }} />
                Also summarise all rows together
              </label>
            )}
          </fieldset>
          <Button type="button" onClick={() => void run()} disabled={busy !== null} data-testid="descriptive-run" className="w-full sm:w-auto">
            {busy === "analysis" ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Computing…</> : "Compute descriptive statistics"}
          </Button>
        </Section>
      )}

      {error && (
        <div role="alert" className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" data-testid="descriptive-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}

      {result && (
        <Section title="Results">
          <p className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground" data-testid="descriptive-scope">{result.scope_statement}</p>
          {result.warnings.length > 0 && (
            <ul className="space-y-1" data-testid="descriptive-warnings">
              {result.warnings.map((w, i) => (
                <li key={i} className="flex gap-2 rounded-md bg-amber-50 p-2 text-xs text-amber-900"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />{w.message}</li>
              ))}
            </ul>
          )}
          <div role="tablist" aria-label="Result views" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
            {availableTabs.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} type="button" data-testid={`descriptive-tab-${t}`}
                className={`shrink-0 rounded-md px-3 py-1.5 text-sm ${tab === t ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                onClick={() => setTab(t)}>{TAB_LABEL[t]}</button>
            ))}
          </div>

          {(tab === "summary" || tab === "grouped") && (
            <div className="flex flex-wrap items-end gap-3 text-sm">
              <label className="space-y-1"><span className="font-medium">Decimals</span>
                <select className="h-9 rounded-md border border-input bg-background px-2" value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} aria-label="Decimals shown">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d}>{d}</option>)}
                </select>
              </label>
              <details className="relative">
                <summary className="cursor-pointer rounded-md border border-input px-3 py-1.5">Columns ({visible.size})</summary>
                <div className="absolute left-0 z-10 mt-1 grid max-h-72 w-64 max-w-[calc(100vw-2rem)] gap-1 overflow-auto rounded-md border border-border bg-background p-2 shadow-md">
                  {SUMMARY_COLUMNS.map((c) => (
                    <label key={c.key} className="flex items-center gap-2 text-xs" title={c.help}>
                      <input type="checkbox" checked={visible.has(c.key)} onChange={(e) => {
                        const n = new Set(visible); if (e.target.checked) n.add(c.key); else n.delete(c.key); setVisible(n);
                      }} />{c.label}
                    </label>
                  ))}
                </div>
              </details>
              <p className="text-xs text-muted-foreground">Display rounding only; exports carry full precision in Excel.</p>
            </div>
          )}

          {tab === "quality" && (
            <div className="space-y-3" data-testid="descriptive-quality">
              <div className="relative overflow-x-auto rounded-md border border-border">
                <table className="w-full min-w-max text-sm">
                  <caption className="sr-only">Cell classification per numeric variable</caption>
                  <thead className="bg-muted/60 text-left"><tr>
                    <th scope="col" className="px-3 py-2">Variable</th><th scope="col" className="px-3 py-2 text-right">Total</th>
                    <th scope="col" className="px-3 py-2 text-right">Valid</th><th scope="col" className="px-3 py-2 text-right">Missing</th>
                    <th scope="col" className="px-3 py-2 text-right">Non-numeric</th><th scope="col" className="px-3 py-2 text-right">Non-finite</th>
                  </tr></thead>
                  <tbody>
                    {result.data_quality.variables.map((v) => (
                      <tr key={v.variable} className="border-t border-border">
                        <th scope="row" className="px-3 py-2 text-left font-medium">{v.variable}</th>
                        {[v.n_total, v.n_valid, v.n_missing, v.n_invalid, v.n_nonfinite].map((n, i) => <td key={i} className="px-3 py-2 text-right tabular-nums">{n}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {result.numeric.ungrouped.filter((s) => s.excluded_cells.invalid.length + s.excluded_cells.nonfinite.length > 0).map((s) => (
                <div key={s.variable} className="text-sm">
                  <p className="font-medium">{s.variable}: excluded cells (not converted, not imputed)</p>
                  <ul className="list-disc pl-5 text-xs">
                    {[...s.excluded_cells.invalid.map((c) => ({ ...c, kind: "non-numeric" })), ...s.excluded_cells.nonfinite.map((c) => ({ ...c, kind: "non-finite" }))]
                      .sort((a, b) => a.row - b.row).map((c) => <li key={`${c.kind}-${c.row}`}>Row {c.row}: “{c.value}” ({c.kind})</li>)}
                  </ul>
                </div>
              ))}
              {result.numeric.ungrouped.filter((s) => s.outliers && s.outliers.n_flagged).map((s) => (
                <div key={s.variable} className="text-sm">
                  <p className="font-medium">{s.variable}: {s.outliers!.n_flagged} value(s) outside the 1.5 × IQR fences ({show(s.outliers!.lower_fence, decimals)} to {show(s.outliers!.upper_fence, decimals)})</p>
                  {s.outliers!.flagged.length < (s.outliers!.n_flagged ?? 0) && (
                    <p className="text-xs font-medium text-amber-900" data-testid="outlier-list-truncated">
                      The first {s.outliers!.flagged.length} of {s.outliers!.n_flagged} flagged values are listed; all are counted, retained and exported in the IQR flags count.
                    </p>
                  )}
                  <ul className="list-disc pl-5 text-xs">
                    {s.outliers!.flagged.map((f) => <li key={f.row}>Row {f.row}: {show(f.value, decimals)} ({f.side} fence)</li>)}
                  </ul>
                  <p className="text-xs text-muted-foreground">Flags are prompts to check records. The values were kept in every statistic.</p>
                </div>
              ))}
            </div>
          )}

          {tab === "summary" && (
            <div className="space-y-3" data-testid="descriptive-summary">
              <SummaryTable rows={result.numeric.ungrouped.map((s) => ({ s }))} columns={[...visible]} decimals={decimals} caption="Summary statistics for all rows" />
              <ReasonList summaries={result.numeric.ungrouped} />
              {result.numeric.ungrouped.some((s) => s.percentiles.length > 0) && (
                <div className="relative overflow-x-auto rounded-md border border-border">
                  <table className="w-full min-w-max text-sm">
                    <caption className="px-3 py-2 text-left text-sm font-medium">Percentiles (type 7)</caption>
                    <thead className="bg-muted/60"><tr><th scope="col" className="px-3 py-2 text-left">Variable</th>
                      {result.numeric.ungrouped[0].percentiles.map((p) => <th key={p.p} scope="col" className="px-3 py-2 text-right">P{p.p}</th>)}</tr></thead>
                    <tbody>{result.numeric.ungrouped.map((s) => (
                      <tr key={s.variable} className="border-t border-border"><th scope="row" className="px-3 py-2 text-left font-medium">{s.variable}</th>
                        {s.percentiles.map((p) => <td key={p.p} className="px-3 py-2 text-right tabular-nums" title={p.reason?.message}>{show(p.value, decimals)}</td>)}</tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === "grouped" && result.numeric.grouped && (
            <div className="space-y-3" data-testid="descriptive-grouped">
              <p className="text-sm text-muted-foreground">
                Grouped by {result.numeric.grouped.grouping_factors.join(" × ")}: {result.numeric.grouped.n_groups_observed} observed group(s)
                {result.numeric.grouped.rows_excluded_missing_group_key ? `; ${result.numeric.grouped.rows_excluded_missing_group_key} row(s) with a missing group label excluded` : ""}
                {result.numeric.grouped.group_sizes_equal ? "" : "; group sizes are unequal"}.
              </p>
              <SummaryTable rows={result.numeric.grouped.groups.flatMap((g) => g.summaries.map((s) => ({ label: g.label, s })))}
                columns={[...visible]} decimals={decimals} caption="Summary statistics by group" />
              <ReasonList summaries={result.numeric.grouped.groups.flatMap((g) => g.summaries)} />
              {result.numeric.grouped.group_order && <p className="text-xs text-muted-foreground">{result.numeric.grouped.group_order.rule}</p>}
              <GroupedPercentiles result={result} decimals={decimals} />
              {result.numeric.grouped.empty_combinations.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Combinations with no rows (no statistics are reported for them): {result.numeric.grouped.empty_combinations.map((e) => e.label).join("; ")}.
                </p>
              )}
            </div>
          )}

          {tab === "frequencies" && (
            <div className="space-y-4" data-testid="descriptive-frequencies">
              {result.frequencies.map((f) => (
                <div key={f.variable} className="relative overflow-x-auto rounded-md border border-border">
                  <table className="w-full min-w-max text-sm">
                    <caption className="px-3 py-2 text-left text-sm font-medium">
                      {f.variable}: {f.n_valid} non-missing of {f.n_total} rows ({f.n_missing} missing)
                      <span className="block text-xs font-normal text-muted-foreground">
                        Level order: {f.level_order === "explicit" ? `declared${f.ordered ? " (ordered scale)" : ""}` : f.level_order}
                      </span>
                    </caption>
                    <thead className="bg-muted/60"><tr>
                      <th scope="col" className="px-3 py-2 text-left">Level</th><th scope="col" className="px-3 py-2 text-right">Count</th>
                      <th scope="col" className="px-3 py-2 text-right" title={f.denominators.percent_valid}>% of non-missing</th>
                      {f.levels.some((l) => l.percent_total !== undefined) && <th scope="col" className="px-3 py-2 text-right" title={f.denominators.percent_total}>% of all rows</th>}
                      {f.ordered && <th scope="col" className="px-3 py-2 text-right">Cumulative count</th>}
                      {f.ordered && <th scope="col" className="px-3 py-2 text-right" title={f.denominators.cumulative_percent_valid}>Cumulative % of non-missing</th>}
                    </tr></thead>
                    <tbody>{f.levels.map((l) => (
                      <tr key={l.level} className="border-t border-border">
                        <th scope="row" className="px-3 py-2 text-left font-normal">{l.level}</th>
                        <td className="px-3 py-2 text-right tabular-nums">{l.count}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{show(l.percent_valid, 1)}</td>
                        {l.percent_total !== undefined && <td className="px-3 py-2 text-right tabular-nums">{show(l.percent_total, 1)}</td>}
                        {f.ordered && <td className="px-3 py-2 text-right tabular-nums">{l.cumulative_count}</td>}
                        {f.ordered && <td className="px-3 py-2 text-right tabular-nums">{show(l.cumulative_percent_valid, 1)}</td>}
                      </tr>
                    ))}</tbody>
                  </table>
                  <p className="px-3 pb-2 text-xs text-muted-foreground">{Object.values(f.denominators).join(" ")}{f.cumulative_note ? ` ${f.cumulative_note}` : ""}</p>
                </div>
              ))}
            </div>
          )}

          {tab === "crosstabs" && (
            <div className="space-y-4" data-testid="descriptive-crosstabs">
              <label className="flex max-w-xs items-center gap-2 text-sm"><span className="font-medium">Percentages</span>
                <select className="h-9 rounded-md border border-input bg-background px-2" value={pctView} data-testid="descriptive-crosstab-pct"
                  onChange={(e) => setPctView(e.target.value as PctView)} aria-label="Percentage shown in cross-tabulations">
                  <option value="row">Row % (within each row)</option><option value="column">Column % (within each column)</option>
                  <option value="overall">Overall % (of all complete pairs)</option>
                </select>
              </label>
              {result.crosstabs.map((c) => (
                <div key={`${c.row_variable}-${c.column_variable}`} className="space-y-1">
                  <CrosstabTable c={c} view={pctView} />
                  <p className="text-xs text-muted-foreground">
                    {c.excluded.total} row(s) excluded because a label was missing. {Object.values(c.denominators).join(" ")} {c.inference}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === "graphs" && (
            <div className="space-y-5" data-testid="descriptive-graphs">
              {(result.numeric.ungrouped.length > 0 || result.numeric.grouped) && request && request.numeric_variables.length > 0 && (
                <label className="block max-w-xs space-y-1 text-sm"><span className="font-medium">Variable</span>
                  <select className={control} value={graphVar} onChange={(e) => setGraphVar(e.target.value)} aria-label="Variable to plot">
                    {request.numeric_variables.map((v) => <option key={v.name}>{v.name}</option>)}
                  </select>
                </label>
              )}
              {graphSummary?.distribution && (
                <div className="grid gap-5 lg:grid-cols-2">
                  {graphSummary.distribution.histogram && <HistogramChart hist={graphSummary.distribution.histogram} variable={graphSummary.variable} unit={graphSummary.unit} />}
                  {graphSummary.distribution.boxplot && <BoxplotChart boxes={[{ label: "All rows", n: graphSummary.counts.n_valid, box: graphSummary.distribution.boxplot }]} variable={graphSummary.variable} unit={graphSummary.unit} />}
                  {graphSummary.distribution.density
                    ? <DensityChart {...graphSummary.distribution.density} variable={graphSummary.variable} unit={graphSummary.unit} />
                    : graphSummary.distribution.density_reason && <p className="text-sm text-muted-foreground">Density not drawn: {graphSummary.distribution.density_reason.message}</p>}
                  {graphSummary.distribution.qq
                    ? <QQChart theoretical={graphSummary.distribution.qq.theoretical} sample={graphSummary.distribution.qq.sample}
                        slope={graphSummary.distribution.qq.line.slope} intercept={graphSummary.distribution.qq.line.intercept} variable={graphSummary.variable} unit={graphSummary.unit} />
                    : graphSummary.distribution.qq_reason && <p className="text-sm text-muted-foreground">Q–Q plot not drawn: {graphSummary.distribution.qq_reason.message}</p>}
                </div>
              )}
              {graphSummary && !graphSummary.distribution && result.options.distributions && (
                <p className="text-sm text-muted-foreground">No graph: {graphSummary.unavailable.mean?.message ?? "no valid values."}</p>
              )}
              {groupedBoxes.length > 0 && (
                <BoxplotChart boxes={groupedBoxes} variable={graphVar} unit={graphSummary?.unit ?? request?.numeric_variables.find((v) => v.name === graphVar)?.unit}
                  title={`Boxplot of ${graphVar} by ${result.numeric.grouped!.grouping_factors.join(" × ")}`} />
              )}
              {groupedCIs.length > 0 && (
                <MeanCIChart points={groupedCIs} variable={graphVar} unit={request?.numeric_variables.find((v) => v.name === graphVar)?.unit} level={result.options.confidence_level} />
              )}
              {result.numeric.grouped && groupedCIs.length === 0 && !result.options.independent_observations_confirmed && (
                <p className="text-sm text-muted-foreground">Group mean ± confidence-interval plots are drawn only when independence of rows is confirmed.</p>
              )}
              {result.frequencies.map((f) => <FrequencyBars key={f.variable} variable={f.variable} levels={f.levels} nValid={f.n_valid} />)}
            </div>
          )}

          {tab === "interpretation" && (
            <div className="space-y-4 text-sm" data-testid="descriptive-interpretation">
              {Object.entries(result.interpretation.variables).map(([v, sentences]) => (
                <div key={v}><p className="font-medium">{v}</p><ul className="list-disc space-y-1 pl-5">{sentences.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
              ))}
              {[["Groups", result.interpretation.grouped], ["Categorical variables", result.interpretation.categorical], ["General", result.interpretation.general]].map(([t, list]) =>
                (list as string[]).length ? <div key={t as string}><p className="font-medium">{t as string}</p><ul className="list-disc space-y-1 pl-5">{(list as string[]).map((s, i) => <li key={i}>{s}</li>)}</ul></div> : null)}
              <div><p className="font-medium">Methods</p><ul className="list-disc space-y-1 pl-5">{result.methods.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
              <p className="text-xs text-muted-foreground">Engine {String(result.engine.name ?? "")} {String(result.engine.version ?? "")} · contract {result.contract_version} · result digest <span className="font-mono">{result.result_digest.slice(0, 16)}…</span></p>
            </div>
          )}

          {tab === "ask" && (
            <div className="space-y-3" data-testid="descriptive-ask">
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><HelpCircle className="h-4 w-4" aria-hidden="true" />
                Verified explanations for this module. Answers about your variables quote the computed results; nothing is recalculated.</p>
              <div className="flex flex-wrap gap-2">
                {DESCRIPTIVE_TOPICS.map((t) => (
                  <button key={t.id} type="button" className="rounded-full border border-border px-3 py-1 text-xs hover:bg-muted" onClick={() => ask(t.question)}>{t.question}</button>
                ))}
                {result.numeric.ungrouped.map((s) => (
                  <button key={s.variable} type="button" className="rounded-full border border-primary/40 px-3 py-1 text-xs text-primary hover:bg-primary/10" onClick={() => ask(`Explain ${s.variable}`, s.variable)}>Explain {s.variable}</button>
                ))}
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (question.trim()) ask(question); }}>
                <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about SD, CV, outliers, normality…" aria-label="Question" maxLength={300} />
                <Button type="submit" variant="outline">Ask</Button>
              </form>
              {answer && <AnswerCard answer={answer} />}
            </div>
          )}

          <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center" data-testid="descriptive-exports">
            <span className="text-sm font-medium">Export (recomputed on the server and checked against this result):</span>
            <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void doExport("xlsx")} data-testid="descriptive-export-xlsx">
              {busy === "xlsx" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}Excel
            </Button>
            <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void doExport("docx")} data-testid="descriptive-export-docx">
              {busy === "docx" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}Word
            </Button>
            <div className="flex gap-2">
              <select className="h-10 rounded-md border border-input bg-background px-2 text-sm" value={csvTable} onChange={(e) => setCsvTable(e.target.value as CsvTable)} aria-label="Table for CSV export">
                <option value="summary">Summary</option><option value="grouped">Grouped</option><option value="frequencies">Frequencies</option>
                <option value="crosstabs">Cross-tabs</option><option value="outliers">IQR flags</option><option value="data_quality">Data quality</option>
                {result.options.percentiles.length > 0 && <option value="percentiles">Percentiles</option>}
                {result.options.percentiles.length > 0 && result.numeric.grouped && <option value="grouped_percentiles">Grouped percentiles</option>}
              </select>
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void doExport("csv")} data-testid="descriptive-export-csv">
                {busy === "csv" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}CSV
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Normality p-values are shown as {showP(0.0004)} below 0.001.</p>
        </Section>
      )}
    </div>
  );
}
