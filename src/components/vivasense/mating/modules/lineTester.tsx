/**
 * Line × Tester analysis (Genetic Analysis → Mating Designs).
 * Visible only when VITE_LINE_TESTER_V1 === "true" and the backend
 * /genetics/line-tester/status reports enabled. All statistics come from the
 * backend; exports re-run the analysis server-side and are tied to the
 * result digest the user saw.
 */
import { useEffect, useState } from "react";
import type { DatasetContext } from "@/types/geneticsUpload";
import { Button } from "@/components/ui/button";
import {
  ADJUST_OPTIONS, ChartFrame, DataTable, Diagnostics, EffectBars, Heatmap, Notes, Scatter, SourcePicker, Step,
  apiRequest, control, downloadBlob, fmt, type ExampleDataset, type MatingModule, type Row, type Source,
} from "../matingShared";

const PATH = "/genetics/line-tester";
export const lineTesterFrontendEnabled = import.meta.env.VITE_LINE_TESTER_V1 === "true";

export const LT_EXAMPLES: ExampleDataset[] = [
  { id: "LT01", file: "LT01_5x3_rcbd.csv", title: "5 lines × 3 testers × 3 reps", note: "Crosses only, RCBD, two traits." },
  { id: "LT02", file: "LT02_10x4_rcbd.csv", title: "10 lines × 4 testers × 3 reps", note: "Crosses only, three traits." },
  { id: "LT03", file: "LT03_parents_crosses_checks.csv", title: "Parents, crosses and two checks", note: "Entry type and entry columns; heterosis." },
  { id: "LT04", file: "LT04_four_environments.csv", title: "Four environments × 3 reps", note: "Combined analysis across sites." },
  { id: "LT05", file: "LT05_contrasting_directions.csv", title: "Traits with contrasting directions", note: "Yield (higher) with flowering, disease and height (lower)." },
  { id: "LT06", file: "LT06_random_parents.csv", title: "Random-parent example", note: "12 lines × 4 testers for variance components." },
];

const ROLES = [
  ["environment", "Environment (multi-environment only)"], ["replication", "Replication / block"], ["line", "Line (female)"],
  ["tester", "Tester (male)"], ["entry_type", "Entry type (cross, line, tester, check)"], ["entry", "Entry identifier (needed for checks)"],
] as const;
const GUESS: Record<string, RegExp> = { environment: /^(env|environment|site|location|loc)$/i, replication: /^(rep|replication|block)$/i,
  line: /^(line|female|lines)$/i, tester: /^(tester|male|testers)$/i, entry_type: /^(entry ?type|type)$/i, entry: /^(entry|genotype|entry ?id)$/i };
const LOWER = /(day|flower|silk|disease|severity|height|lodging)/i;
const MODELS = [
  ["fixed", "Fixed lines and testers (default): inference about these parents"],
  ["random", "Random lines and testers: variance components and genetic parameters"],
  ["lines_fixed_testers_random", "Fixed lines, random testers"],
  ["lines_random_testers_fixed", "Random lines, fixed testers"],
] as const;
const TABS = ["Overview", "Design Summary", "ANOVA", "GCA", "SCA", "Variance Components", "Genetic Parameters", "Heterosis",
  "Diagnostics", "Graphs", "Interpretation", "Methodology", "Download Report"] as const;

function LineTesterPanel({ datasetContext }: { datasetContext: DatasetContext | null }) {
  const [source, setSource] = useState<Source | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [traits, setTraits] = useState<Record<string, "higher" | "lower">>({});
  const [design, setDesign] = useState("rcbd");
  const [model, setModel] = useState("fixed");
  const [envModel, setEnvModel] = useState("fixed");
  const [alpha, setAlpha] = useState("0.05");
  const [adjust, setAdjust] = useState({ line_gca: "none", tester_gca: "none", sca: "none", heterosis: "holm" });
  const [standard, setStandard] = useState("");
  const [ga, setGa] = useState({ use: false, F: "1", same: false, epistasis: false });
  const [structure, setStructure] = useState<Row | null>(null);
  const [result, setResult] = useState<{ input: Row; output: Row } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!source) return;
    const ac = new AbortController();
    setBusy(true); setError(""); setColumns([]); setStructure(null); setResult(null);
    apiRequest(PATH, "/preview", { base64_content: source.base64Content, file_type: source.fileType }, ac.signal)
      .then((r: { columns: string[] }) => {
        if (ac.signal.aborted) return;
        setColumns(r.columns);
        const g: Record<string, string> = {};
        for (const [k] of ROLES) { const c = r.columns.find(x => GUESS[k].test(x.trim())); if (c) g[k] = c; }
        setRoles(g);
        const used = new Set(Object.values(g));
        const t: Record<string, "higher" | "lower"> = {};
        r.columns.filter(c => !used.has(c)).forEach(c => { t[c] = LOWER.test(c) ? "lower" : "higher"; });
        setTraits(t);
        setDesign(g.replication ? "rcbd" : "crd");
      })
      .catch(e => { if (!ac.signal.aborted) setError(e.message); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [source]);

  const chosenTraits = Object.entries(traits).filter(([c]) => !Object.values(roles).includes(c));
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const traitList = chosenTraits.filter(([c]) => selected[c] !== false);
  const multi = !!roles.environment;

  function body(): Row {
    if (!source) return {};
    const cols = Object.fromEntries(Object.entries(roles).filter(([, v]) => v));
    const b: Row = {
      base64_content: source.base64Content, file_type: source.fileType, columns: cols,
      traits: traitList.map(([column, direction]) => ({ column, direction })), design, model, alpha: Number(alpha), p_adjust: adjust,
    };
    if (multi) b.environment_model = envModel;
    const sc = standard.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
    if (sc.length) b.standard_checks = sc;
    if (ga.use) b.genetic_assumptions = { inbreeding_coefficient: Number(ga.F), same_reference_population: ga.same, no_epistasis: ga.epistasis };
    return b;
  }
  const valid = !!roles.line && !!roles.tester && (design === "crd" || !!roles.replication) && traitList.length > 0 &&
    new Set(Object.values(roles).filter(Boolean)).size === Object.values(roles).filter(Boolean).length;

  async function review() {
    setBusy(true); setError(""); setStructure(null); setResult(null);
    try { setStructure(await apiRequest(PATH, "/structure", body())); } catch (e) { setError(e instanceof Error ? e.message : "Please retry."); }
    finally { setBusy(false); }
  }
  async function run() {
    if (busy) return;
    setBusy(true); setError(""); setResult(null);
    try {
      const input = body();
      const output = await apiRequest(PATH, "/analyze", input);
      if (!output?.result_digest) throw new Error("Incomplete response. Please rerun the analysis.");
      setResult({ input, output });
    } catch (e) { setError(e instanceof Error ? e.message : "Please retry."); } finally { setBusy(false); }
  }
  async function exportAs(fmtName: "docx" | "xlsx") {
    if (!result) return;
    setBusy(true); setError("");
    try {
      const blob = await apiRequest(PATH, "/export/" + fmtName, { analysis: result.input, expected_digest: result.output.result_digest });
      downloadBlob(blob as Blob, "VivaSense_Line_x_Tester." + fmtName);
    } catch (e) { setError(e instanceof Error ? e.message : "Please retry."); } finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <Step n={1} title="Analysis" done><p className="text-sm">Line × Tester analysis of balanced crosses (Kempthorne 1957), with optional parents, checks and several environments.</p></Step>
    <Step n={2} title="Upload or select a dataset" done={!!source}>
      <SourcePicker datasetContext={datasetContext} examples={LT_EXAMPLES} folder="mating" onSource={s => setSource(s)} />
      {source && <p className="text-sm">Using <strong>{source.name}</strong>.</p>}
    </Step>
    {columns.length > 0 && <fieldset disabled={busy} className="space-y-4" onChange={() => { setStructure(null); setResult(null); }}>
      <Step n={3} title="Map columns">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">{ROLES.map(([k, lab]) => <label key={k}>{lab}
          <select className={control} value={roles[k] ?? ""} onChange={e => setRoles({ ...roles, [k]: e.target.value })}>
            <option value="">Not used</option>{columns.map(c => <option key={c} value={c}>{c}</option>)}</select></label>)}</div>
        <div className="text-sm"><p className="font-medium">Traits and preferred direction</p>
          {chosenTraits.length === 0 && <p className="text-muted-foreground">No unmapped columns remain for traits.</p>}
          <div className="grid gap-2 sm:grid-cols-2">{chosenTraits.map(([c, d]) => <div key={c} className="flex items-center gap-2">
            <input type="checkbox" aria-label={"Analyse " + c} checked={selected[c] !== false} onChange={e => setSelected({ ...selected, [c]: e.target.checked })} />
            <span className="flex-1 truncate">{c}</span>
            <select aria-label={"Preferred direction for " + c} className="rounded border p-1" value={d} onChange={e => setTraits({ ...traits, [c]: e.target.value as "higher" | "lower" })}>
              <option value="higher">Higher is better</option><option value="lower">Lower is better</option></select></div>)}</div></div>
      </Step>
      <Step n={4} title="Specify the experimental model">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <label>Field design<select className={control} value={design} onChange={e => setDesign(e.target.value)}>
            <option value="rcbd">Randomised complete block (RCBD)</option><option value="crd">Completely randomised (CRD, one environment)</option></select></label>
          <label>Parental model<select className={control} value={model} onChange={e => setModel(e.target.value)}>
            {MODELS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          {multi && <label>Environments<select className={control} value={envModel} onChange={e => setEnvModel(e.target.value)}>
            <option value="fixed">Fixed (inference about these environments)</option><option value="random">Random (a sample of target environments)</option></select></label>}
          <label>Significance level (α)<select className={control} value={alpha} onChange={e => setAlpha(e.target.value)}>
            {["0.01", "0.05", "0.1"].map(x => <option key={x}>{x}</option>)}</select></label>
          {(["line_gca", "tester_gca", "sca", "heterosis"] as const).map(k => <label key={k}>Multiple testing: {k.replace("_", " ").replace("gca", "GCA").replace("sca", "SCA")}
            <select className={control} value={adjust[k]} onChange={e => setAdjust({ ...adjust, [k]: e.target.value })}>
              {ADJUST_OPTIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>)}
          {roles.entry && <label className="sm:col-span-2">Standard checks for standard heterosis (comma separated; blank = every check)
            <input className={control} value={standard} onChange={e => setStandard(e.target.value)} /></label>}
        </div>
        <p className="text-xs text-muted-foreground">{model === "fixed" ? "Fixed parents: GCA and SCA are tested against the experimental error; no heritability is estimated." :
          "Random parents: Lines and Testers are tested against Lines × Testers; individual effects are not significance-tested. Genetic variances need the assumptions below."}</p>
        {model === "random" && <div className="rounded-md border p-3 text-sm space-y-2">
          <label className="flex gap-2 items-center"><input type="checkbox" checked={ga.use} onChange={e => setGa({ ...ga, use: e.target.checked })} />
            State genetic assumptions to see additive and dominance variances</label>
          {ga.use && <div className="grid gap-2 sm:grid-cols-3">
            <label>Parental inbreeding F (0–1)<input className={control} type="number" min="0" max="1" step="0.05" value={ga.F} onChange={e => setGa({ ...ga, F: e.target.value })} /></label>
            <label className="flex gap-2 items-center"><input type="checkbox" checked={ga.same} onChange={e => setGa({ ...ga, same: e.target.checked })} />Lines and testers sampled from one reference population</label>
            <label className="flex gap-2 items-center"><input type="checkbox" checked={ga.epistasis} onChange={e => setGa({ ...ga, epistasis: e.target.checked })} />No epistasis assumed</label>
          </div>}
        </div>}
      </Step>
      <Step n={5} title="Review the experimental structure" done={!!structure?.eligible}>
        <Button variant="outline" disabled={!valid || busy} onClick={() => void review()}>Check design</Button>
        {structure && <div className="text-sm space-y-2">
          <div className="grid gap-2 sm:grid-cols-4">{["lines", "testers", "crosses_expected", "crosses_observed", "line_parents", "tester_parents", "checks",
            "environments", "duplicate_combinations", "missing_plots", "labels_trimmed"].map(k => <div key={k} className="rounded bg-muted p-2">
              <span className="text-xs">{k.replace(/_/g, " ")}</span><div className="font-semibold">{fmt(structure[k])}</div></div>)}
            <div className="rounded bg-muted p-2"><span className="text-xs">replications</span><div className="font-semibold">{String(structure.replications_per_environment)}</div></div></div>
          <DataTable rows={(structure.traits as Row[]) ?? []} />
          <Notes title="Problems to correct" items={structure.problems} />
          <p className={structure.eligible ? "text-green-700" : "text-destructive"}>{structure.eligible ? "Eligible for analysis." : "Not eligible: correct the problems listed above."}</p>
        </div>}
      </Step>
      <Step n={6} title="Run the analysis">
        <Button disabled={!valid || busy || !structure?.eligible} onClick={() => void run()}>{busy ? "Working…" : "Run Line × Tester analysis"}</Button>
      </Step>
    </fieldset>}
    {busy && <p role="status" className="text-sm">Processing…</p>}
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    {result && <LineTesterResults output={result.output} onExport={exportAs} busy={busy} />}
  </div>;
}

export function LineTesterResults({ output, onExport, busy }: { output: Row; onExport: (f: "docx" | "xlsx") => void; busy: boolean }) {
  const traits = (output.traits as Row[]) ?? [];
  const [ti, setTi] = useState(0);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const tr = traits[ti] ?? {};
  const ok = tr.status === "analysed";
  const design = output.design as Row;
  const lines = (design.line_labels as string[]) ?? [], testers = (design.tester_labels as string[]) ?? [];
  const sca = ((tr.sca as Row)?.rows as Row[]) ?? [];
  const cell = (k: string) => lines.map(a => testers.map(b => { const r = sca.find(s => s.line === a && s.tester === b); return r ? (r[k] as number) : null; }));
  const het = tr.heterosis as Row | null;
  const avail = TABS.filter(t => {
    if (!ok) return ["Overview", "Design Summary", "Methodology", "Download Report"].includes(t);
    if (t === "Variance Components") return !!tr.variance_components;
    if (t === "Genetic Parameters") return !!tr.genetic_parameters;
    if (t === "Heterosis") return !!het;
    return true;
  });
  return <section className="space-y-3" aria-label="Line × Tester results">
    <div className="flex flex-wrap items-center gap-2">
      <label className="text-sm">Trait <select className="rounded border p-1" value={ti} onChange={e => setTi(Number(e.target.value))}>
        {traits.map((t, i) => <option key={i} value={i}>{String(t.trait)}{t.status !== "analysed" ? " (not analysed)" : ""}</option>)}</select></label>
      <span className="text-xs text-muted-foreground">Result SHA-256 {String(output.result_digest).slice(0, 12)}…</span>
    </div>
    <div className="flex flex-wrap gap-1" role="tablist">{avail.map(t => <Button key={t} role="tab" aria-selected={tab === t} size="sm" variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)}>{t}</Button>)}</div>
    {!avail.includes(tab) && <p className="text-sm">This tab does not apply to the selected trait or model.</p>}
    {tab === "Overview" && <div className="text-sm space-y-2">
      {!ok && <p className="text-destructive">Not analysed: {String(tr.message)}</p>}
      {ok && <div className="grid gap-2 sm:grid-cols-4">{["grand_mean", "cross_mean", "mse", "error_df", "residual_sd", "cv_percent", "n_observations", "n_excluded"].map(k =>
        <div key={k} className="rounded bg-muted p-2"><span className="text-xs">{k.replace(/_/g, " ")}</span><div className="font-semibold">{fmt(tr[k])}</div></div>)}</div>}
      <Notes title="Warnings" items={tr.warnings} /><Notes title="Limitations" items={tr.limitations} /><Notes title="Design notes" items={output.structure_notes} />
    </div>}
    {tab === "Design Summary" && <DataTable rows={Object.entries(design).filter(([, v]) => typeof v !== "object" || v === null).map(([item, value]) => ({ item, value }))} />}
    {ok && tab === "ANOVA" && <div className="space-y-2"><DataTable rows={tr.anova as Row[]} columns={["source", "df", "ss", "ms", "f", "df_num", "df_den", "p_value", "significance", "error_term"]} />
      <p className="text-xs text-muted-foreground">Indented rows partition the bold subtotal above them and are not added again to the total. Exact p-values are in the cell tooltips and exports.</p>
      <DataTable rows={(tr.anova as Row[]).filter(a => a.expected_mean_square)} columns={["source", "expected_mean_square"]} /></div>}
    {ok && tab === "GCA" && <div className="space-y-3">{(["gca_lines", "gca_testers"] as const).map(k => { const g = tr[k] as Row; return <div key={k} className="space-y-1">
      <p className="text-sm font-medium">{k === "gca_lines" ? "Lines" : "Testers"}: SE(effect) {fmt(g.se_effect)}, SE(difference) {fmt(g.se_difference)}, error term {String(g.error_term)}, inference {String(g.inference)}, adjustment {String(g.p_adjust_method)} over {String(g.family_size)} tests.</p>
      <DataTable rows={g.rows as Row[]} /></div>; })}</div>}
    {ok && tab === "SCA" && <div className="space-y-2"><p className="text-sm">SE(SCA) {fmt((tr.sca as Row).se_effect)}; inference {String((tr.sca as Row).inference)}. The largest SCA is not necessarily the best cross; sort by mean or SCA.</p>
      <DataTable rows={sca} columns={["cross", "mean", "gca_line", "gca_tester", "additive_expectation", "sca", "se", "ci_lower", "ci_upper", "p_value", "p_adjusted", "significance", "rank_sca", "rank_mean"]} /></div>}
    {ok && tab === "Variance Components" && <div className="space-y-2"><p className="text-sm">{String((tr.variance_components as Row).method)}.</p>
      <DataTable rows={(tr.variance_components as Row).rows as Row[]} columns={["component", "estimate", "negative", "formula"]} />
      {(tr.reml as Row)?.status === "estimated" && <><p className="text-sm">{String((tr.reml as Row).method)}{(tr.reml as Row).singular ? " — singular fit (a component at zero)" : ""}.</p>
        <DataTable rows={(tr.reml as Row).rows as Row[]} /></>}</div>}
    {ok && tab === "Genetic Parameters" && <GeneticTab gp={tr.genetic_parameters as Row} />}
    {ok && tab === "Heterosis" && het && <div className="space-y-3">{(["mid_parent", "better_parent", "standard"] as const).map(k => (het[k] as Row[])?.length ? <div key={k}>
      <p className="text-sm font-medium">{k.replace("_", "-")} heterosis ({(het[k] as Row[]).length} contrasts, adjustment {String(het.p_adjust_method)})</p>
      <DataTable rows={het[k] as Row[]} columns={["cross", "reference", "f1_mean", "reference_mean", "difference", "se", "ci_lower", "ci_upper", "p_value", "p_adjusted", "significance", "percent", "favourable"]} /></div> : null)}
      <Notes title="Notes" items={het.notes} /></div>}
    {ok && tab === "Diagnostics" && <Diagnostics d={tr.diagnostics as Row} />}
    {ok && tab === "Graphs" && <div className="grid gap-3 lg:grid-cols-2">
      {(["gca_lines", "gca_testers"] as const).map(k => <ChartFrame key={k} title={`GCA of ${k === "gca_lines" ? "lines" : "testers"} — ${tr.trait}`} fileName={`${k}_${tr.trait}`}
        caption="Bars are GCA effects; lines are confidence intervals (fixed models only); * marks adjusted significance.">
        <EffectBars xLabel="GCA effect" items={((tr[k] as Row).rows as Row[]).map(r => ({ label: String(r.parent), value: r.gca as number, lo: r.ci_lower as number, hi: r.ci_upper as number, sig: r.significance as string }))} /></ChartFrame>)}
      <ChartFrame title={`SCA effects — ${tr.trait}`} fileName={`sca_${tr.trait}`}><Heatmap rows={lines} cols={testers} values={cell("sca")} signed rowTitle="Line" colTitle="Tester" /></ChartFrame>
      <ChartFrame title={`Cross means — ${tr.trait}`} fileName={`cross_means_${tr.trait}`}><Heatmap rows={lines} cols={testers} values={cell("mean")} signed={false} rowTitle="Line" colTitle="Tester" /></ChartFrame>
      {!!tr.proportional_contribution && <ChartFrame title="Proportional contributions to the crosses SS" fileName={`contributions_${tr.trait}`} caption="Shares of the crosses sum of squares; not estimates of additive or dominance variance.">
        <EffectBars xLabel="% of crosses SS" items={Object.entries(tr.proportional_contribution as Row).map(([k, v]) => ({ label: k.replace(/_x_/g, " × ").replace(/^./, c => c.toUpperCase()), value: v as number }))} /></ChartFrame>}
      {het && (het.mid_parent as Row[])?.length > 0 && <ChartFrame title="Mid-parent heterosis (%)" fileName={`heterosis_${tr.trait}`} caption="Percentages are point estimates; hatched cells are withheld or lack a parent.">
        <Heatmap rows={lines} cols={testers} signed rowTitle="Line" colTitle="Tester" values={lines.map(a => testers.map(b => {
          const h = (het.mid_parent as Row[]).find(x => x.cross === `${a} × ${b}`); return h && h.percent != null ? (h.percent as number) : null; }))} /></ChartFrame>}
      <ChartFrame title="Cross performance versus SCA" fileName={`performance_vs_sca_${tr.trait}`} caption="High SCA and high performance need not coincide.">
        <Scatter xLabel="SCA effect" yLabel="Cross mean" points={sca.map(s => ({ x: s.sca as number, y: s.mean as number, label: String(s.cross) }))} /></ChartFrame>
      {!!tr.environment_specific && <EnvCharts env={tr.environment_specific as Row} lines={lines} testers={testers} trait={String(tr.trait)} />}
    </div>}
    {ok && tab === "Interpretation" && <Notes title="Interpretation (deterministic, rule-based)" items={tr.interpretation} />}
    {tab === "Methodology" && <Methodology />}
    {tab === "Download Report" && <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => onExport("docx")}>Download Word report</Button>
      <Button variant="outline" disabled={busy} onClick={() => onExport("xlsx")}>Download Excel workbook</Button>
      <p className="text-xs text-muted-foreground w-full">Reports are generated on the server from your data and must match this result digest; nothing displayed here is sent back as statistics.</p></div>}
  </section>;
}

function GeneticTab({ gp }: { gp: Row }) {
  const stat = Object.entries((gp.statistical as Row) ?? {}).map(([quantity, value]) => ({ quantity, value }));
  const gen = gp.genetic ? Object.entries(gp.genetic as Row).map(([quantity, value]) => ({ quantity, value })) : [];
  return <div className="space-y-2 text-sm"><p>Status: {String(gp.status)}</p><DataTable rows={stat} />{gen.length > 0 && <DataTable rows={gen} />}
    <Notes title="Withheld because" items={gp.reasons} /></div>;
}

function EnvCharts({ env, lines, testers, trait }: { env: Row; lines: string[]; testers: string[]; trait: string }) {
  const envs = (env.environments as Row[]) ?? [];
  const names = envs.map(e => String(e.environment));
  const crosses = lines.flatMap(a => testers.map(b => `${a} × ${b}`));
  return <>
    <ChartFrame title={`Environment-specific line GCA — ${trait}`} fileName={`env_gca_${trait}`} caption={`Sign changes across environments: ${(env.line_gca_sign_changes as string[])?.join(", ") || "none"}.`}>
      <Heatmap rows={lines} cols={names} signed rowTitle="Line" colTitle="Environment" values={lines.map(a => envs.map(e => ((e.gca_lines as Row)[a] as number) ?? null))} /></ChartFrame>
    <ChartFrame title={`Environment-specific SCA — ${trait}`} fileName={`env_sca_${trait}`}>
      <Heatmap rows={crosses} cols={names} signed rowTitle="Cross" colTitle="Environment" values={crosses.map(c => envs.map(e => ((e.sca as Row[]).find(s => s.cross === c)?.sca as number) ?? null))} /></ChartFrame>
  </>;
}

function Methodology() {
  return <div className="text-sm space-y-2 max-w-3xl">
    <p>Model (one environment): Y = μ + R + L + T + LT + ε; across environments the model adds E, R(E), LE, TE and LTE. Balanced, complete designs only; unbalanced data are refused rather than analysed with balanced formulas.</p>
    <p>Sums of squares are orthogonal partitions of the entry means; Crosses is a subtotal partitioned into Lines, Testers and Lines × Testers. With parents and checks, Entries are partitioned into Parents (lines, testers, lines vs testers), Parents vs Crosses, Crosses, Checks and Checks vs others; checks never enter GCA or SCA.</p>
    <p>GCA: ĝ(L) = Ȳi.. − Ȳ..., ĝ(T) = Ȳ.j. − Ȳ...; SCA: ŝ = Ȳij. − Ȳi.. − Ȳ.j. + Ȳ.... Standard errors are those of the constrained effects (for example Var ĝ(L) = MS(l−1)/(r·l·t)), distinct from the SE of a mean or of a difference.</p>
    <p>Denominators follow the unrestricted expected mean squares of the chosen model: fixed parents use Error; random parents test Lines and Testers against Lines × Testers; where no single mean square fits, a Satterthwaite synthetic denominator is used. Variance components are method-of-moments estimates with negative values kept; REML (lme4) is reported separately.</p>
    <p>Heterosis is tested on the absolute contrast (F1 minus reference) using the model error; percentages are point estimates and are withheld when the reference mean is zero, negative or unstable. The favourable direction follows your trait preference.</p>
    <p>References: Kempthorne (1957); Singh & Chaudhary (1985); Searle, Casella & McCulloch (1992); Satterthwaite (1946); Baker (1978).</p>
  </div>;
}

export const matingModule: MatingModule = {
  id: "line-tester", order: 1, title: "Line × Tester Analysis",
  description: "GCA of lines and testers, SCA of crosses, heterosis and combining ability × environment for balanced line × tester trials.",
  frontendEnabled: lineTesterFrontendEnabled, statusPath: PATH, Panel: LineTesterPanel,
};

