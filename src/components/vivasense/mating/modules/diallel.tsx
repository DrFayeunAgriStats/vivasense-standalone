/**
 * Diallel analysis — Griffing's Methods I–IV, Models I and II
 * (Genetic Analysis → Mating Designs). Visible only when
 * VITE_DIALLEL_V1 === "true" and the backend /genetics/diallel/status
 * reports enabled. All statistics come from the backend.
 */
import { useEffect, useState } from "react";
import type { DatasetContext } from "@/types/geneticsUpload";
import { Button } from "@/components/ui/button";
import {
  ADJUST_OPTIONS, ChartFrame, DataTable, Diagnostics, EffectBars, Heatmap, Notes, Scatter, SourcePicker, Step,
  apiRequest, control, downloadBlob, fmt, type ExampleDataset, type MatingModule, type Row, type Source,
} from "../matingShared";

const PATH = "/genetics/diallel";
export const diallelFrontendEnabled = import.meta.env.VITE_DIALLEL_V1 === "true";

export const DA_EXAMPLES: ExampleDataset[] = [
  { id: "DA01", file: "DA01_method1_6parents.csv", title: "Method I, 6 parents", note: "Parents, F1s and reciprocals.", defaults: { method: 1 } },
  { id: "DA02", file: "DA02_method2_6parents.csv", title: "Method II, 6 parents", note: "Parents and one set of F1s.", defaults: { method: 2 } },
  { id: "DA03", file: "DA03_method3_6parents.csv", title: "Method III, 6 parents", note: "F1s and reciprocals, no parents.", defaults: { method: 3 } },
  { id: "DA04", file: "DA04_method4_6parents.csv", title: "Method IV, 6 parents", note: "One set of F1s only.", defaults: { method: 4 } },
  { id: "DA05", file: "DA05_multi_environment_method2.csv", title: "Multi-environment (Method II)", note: "Three sites × 2 reps.", defaults: { method: 2 } },
  { id: "DA06", file: "DA06_method1_with_check.csv", title: "Method I with a standard check", note: "Entry type and entry columns; standard heterosis.", defaults: { method: 1 } },
];
const ROLES = [["environment", "Environment (multi-environment only)"], ["replication", "Replication / block"], ["female", "Female parent"],
  ["male", "Male parent"], ["entry_type", "Entry type (cross, parent, check)"], ["entry", "Entry identifier (needed for checks)"]] as const;
const GUESS: Record<string, RegExp> = { environment: /^(env|environment|site|location|loc)$/i, replication: /^(rep|replication|block)$/i,
  female: /^(female|mother|p1|seed ?parent)$/i, male: /^(male|father|p2|pollen ?parent)$/i, entry_type: /^(entry ?type|type)$/i, entry: /^(entry|entry ?id)$/i };
const LOWER = /(day|flower|silk|disease|severity|height|lodging)/i;
const METHODS = [[1, "Method I — parents, F1s and reciprocals (p²)"], [2, "Method II — parents and one set of F1s (p(p+1)/2)"],
  [3, "Method III — F1s and reciprocals (p(p−1))"], [4, "Method IV — one set of F1s (p(p−1)/2)"]] as const;
const TABS = ["Overview", "Design Summary", "ANOVA", "GCA", "SCA", "Reciprocal Effects", "Variance Components", "Genetic Parameters",
  "Heterosis", "Diagnostics", "Graphs", "Interpretation", "Methodology", "Download Report"] as const;

function DiallelPanel({ datasetContext }: { datasetContext: DatasetContext | null }) {
  const [source, setSource] = useState<Source | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [traits, setTraits] = useState<Record<string, "higher" | "lower">>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [method, setMethod] = useState(0);
  const [model, setModel] = useState("fixed");
  const [envModel, setEnvModel] = useState("fixed");
  const [alpha, setAlpha] = useState("0.05");
  const [adjust, setAdjust] = useState({ gca: "none", sca: "none", reciprocal: "none", heterosis: "holm" });
  const [standard, setStandard] = useState("");
  const [ga, setGa] = useState({ use: false, F: "1", sample: false, epistasis: false });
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
        const used = new Set(Object.values(g)), t: Record<string, "higher" | "lower"> = {};
        r.columns.filter(c => !used.has(c)).forEach(c => { t[c] = LOWER.test(c) ? "lower" : "higher"; });
        setTraits(t);
      })
      .catch(e => { if (!ac.signal.aborted) setError(e.message); })
      .finally(() => { if (!ac.signal.aborted) setBusy(false); });
    return () => ac.abort();
  }, [source]);

  const chosen = Object.entries(traits).filter(([c]) => !Object.values(roles).includes(c));
  const traitList = chosen.filter(([c]) => selected[c] !== false);
  const multi = !!roles.environment;
  function body(): Row {
    if (!source) return {};
    const b: Row = { base64_content: source.base64Content, file_type: source.fileType,
      columns: Object.fromEntries(Object.entries(roles).filter(([, v]) => v)),
      traits: traitList.map(([column, direction]) => ({ column, direction })), method, model, alpha: Number(alpha), p_adjust: adjust };
    if (multi) b.environment_model = envModel;
    const sc = standard.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
    if (sc.length) b.standard_checks = sc;
    if (ga.use) b.genetic_assumptions = { inbreeding_coefficient: Number(ga.F), random_sample_of_population: ga.sample, no_epistasis: ga.epistasis };
    return b;
  }
  const mapped = Object.values(roles).filter(Boolean);
  const valid = !!roles.female && !!roles.male && !!roles.replication && method > 0 && traitList.length > 0 && new Set(mapped).size === mapped.length;
  async function call(route: string, keep: (r: Row) => void) {
    if (busy) return;
    setBusy(true); setError("");
    try { keep(await apiRequest(PATH, route, body())); } catch (e) { setError(e instanceof Error ? e.message : "Please retry."); } finally { setBusy(false); }
  }
  async function exportAs(f: "docx" | "xlsx") {
    if (!result) return;
    setBusy(true); setError("");
    try { downloadBlob(await apiRequest(PATH, "/export/" + f, { analysis: result.input, expected_digest: result.output.result_digest }) as Blob, "VivaSense_Diallel." + f); }
    catch (e) { setError(e instanceof Error ? e.message : "Please retry."); } finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <Step n={1} title="Analysis" done><p className="text-sm">Diallel analysis by Griffing's (1956) methods. Hayman's analysis and other diallel approaches are not part of this module.</p></Step>
    <Step n={2} title="Upload or select a dataset" done={!!source}>
      <SourcePicker datasetContext={datasetContext} examples={DA_EXAMPLES} folder="mating" onSource={(s, ex) => { setSource(s); setMethod(0); void ex; }} />
      {source && <p className="text-sm">Using <strong>{source.name}</strong>.</p>}
    </Step>
    {columns.length > 0 && <fieldset disabled={busy} className="space-y-4" onChange={() => { setStructure(null); setResult(null); }}>
      <Step n={3} title="Map columns">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">{ROLES.map(([k, lab]) => <label key={k}>{lab}
          <select className={control} value={roles[k] ?? ""} onChange={e => setRoles({ ...roles, [k]: e.target.value })}>
            <option value="">Not used</option>{columns.map(c => <option key={c} value={c}>{c}</option>)}</select></label>)}</div>
        <div className="grid gap-2 sm:grid-cols-2 text-sm">{chosen.map(([c, d]) => <div key={c} className="flex items-center gap-2">
          <input type="checkbox" aria-label={"Analyse " + c} checked={selected[c] !== false} onChange={e => setSelected({ ...selected, [c]: e.target.checked })} />
          <span className="flex-1 truncate">{c}</span>
          <select aria-label={"Preferred direction for " + c} className="rounded border p-1" value={d} onChange={e => setTraits({ ...traits, [c]: e.target.value as "higher" | "lower" })}>
            <option value="higher">Higher is better</option><option value="lower">Lower is better</option></select></div>)}</div>
      </Step>
      <Step n={4} title="Specify the experimental model">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <label>Griffing method (confirm the design you used)<select className={control} value={method} onChange={e => setMethod(Number(e.target.value))}>
            <option value={0}>Choose a method</option>{METHODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label>Model<select className={control} value={model} onChange={e => setModel(e.target.value)}>
            <option value="fixed">Model I — fixed parents (default)</option><option value="random">Model II — random parents (variance components)</option></select></label>
          {multi && <label>Environments<select className={control} value={envModel} onChange={e => setEnvModel(e.target.value)}>
            <option value="fixed">Fixed</option><option value="random">Random</option></select></label>}
          <label>Significance level (α)<select className={control} value={alpha} onChange={e => setAlpha(e.target.value)}>
            {["0.01", "0.05", "0.1"].map(x => <option key={x}>{x}</option>)}</select></label>
          {(["gca", "sca", "reciprocal", "heterosis"] as const).map(k => <label key={k}>Multiple testing: {k === "gca" || k === "sca" ? k.toUpperCase() : k}
            <select className={control} value={adjust[k]} onChange={e => setAdjust({ ...adjust, [k]: e.target.value })}>{ADJUST_OPTIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>)}
          {roles.entry && <label className="sm:col-span-2">Standard checks (comma separated; blank = every check)<input className={control} value={standard} onChange={e => setStandard(e.target.value)} /></label>}
        </div>
        {model === "random" && <div className="rounded-md border p-3 text-sm space-y-2">
          <label className="flex gap-2 items-center"><input type="checkbox" checked={ga.use} onChange={e => setGa({ ...ga, use: e.target.checked })} />State genetic assumptions to see additive and dominance variances</label>
          {ga.use && <div className="grid gap-2 sm:grid-cols-3">
            <label>Parental inbreeding F (0–1)<input className={control} type="number" min="0" max="1" step="0.05" value={ga.F} onChange={e => setGa({ ...ga, F: e.target.value })} /></label>
            <label className="flex gap-2 items-center"><input type="checkbox" checked={ga.sample} onChange={e => setGa({ ...ga, sample: e.target.checked })} />Parents are a random sample of one population</label>
            <label className="flex gap-2 items-center"><input type="checkbox" checked={ga.epistasis} onChange={e => setGa({ ...ga, epistasis: e.target.checked })} />No epistasis or maternal effects assumed</label></div>}
        </div>}
      </Step>
      <Step n={5} title="Review the crossing structure" done={!!structure?.eligible}>
        <Button variant="outline" disabled={!valid || busy} onClick={() => void call("/structure", r => setStructure(r))}>Check design</Button>
        {structure && <StructureReview s={structure} />}
      </Step>
      <Step n={6} title="Run the analysis">
        <Button disabled={!valid || busy || !structure?.eligible} onClick={() => { const input = body(); void call("/analyze", r => setResult({ input, output: r })); }}>{busy ? "Working…" : "Run diallel analysis"}</Button>
      </Step>
    </fieldset>}
    {busy && <p role="status" className="text-sm">Processing…</p>}
    {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
    {result && <DiallelResults output={result.output} onExport={exportAs} busy={busy} />}
  </div>;
}

function StructureReview({ s }: { s: Row }) {
  const parents = (s.parent_labels as string[]) ?? [];
  const mat = (s.crossing_matrix as Row[]) ?? [];
  return <div className="text-sm space-y-2">
    <div className="grid gap-2 sm:grid-cols-4">{["parents", "selfs", "direct_crosses", "ordered_crosses", "pairs_with_both_directions", "detected_method",
      "selected_method", "entries_expected", "entries_observed", "checks", "environments", "duplicate_combinations", "missing_plots"].map(k =>
      <div key={k} className="rounded bg-muted p-2"><span className="text-xs">{k.replace(/_/g, " ")}</span><div className="font-semibold">{fmt(s[k])}</div></div>)}</div>
    {parents.length > 0 && parents.length <= 30 && <ChartFrame title="Crossing matrix" fileName="crossing_matrix" caption="2 = parent (self), 1 = cross present; hatched = absent. Rows are females, columns males.">
      <Heatmap rows={parents} cols={parents} signed={false} rowTitle="Female" colTitle="Male"
        values={mat.map(r => parents.map(p => r[p] === "parent" ? 2 : r[p] === "cross" ? 1 : null))} /></ChartFrame>}
    <DataTable rows={(s.traits as Row[]) ?? []} />
    <Notes title="Problems to correct" items={s.problems} />
    <p className={s.eligible ? "text-green-700" : "text-destructive"}>{s.eligible ? "Eligible for analysis." : "Not eligible: correct the problems listed above. The method is never changed automatically."}</p>
  </div>;
}

export function DiallelResults({ output, onExport, busy }: { output: Row; onExport: (f: "docx" | "xlsx") => void; busy: boolean }) {
  const traits = (output.traits as Row[]) ?? [];
  const [ti, setTi] = useState(0);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const tr = traits[ti] ?? {};
  const ok = tr.status === "analysed";
  const d = output.design as Row;
  const par = (d.parent_labels as string[]) ?? [];
  const sca = ((tr.sca as Row)?.rows as Row[]) ?? [];
  const rec = tr.reciprocal as Row | null;
  const het = tr.heterosis as Row | null;
  const means = Object.fromEntries(((tr.entry_means as Row[]) ?? []).map(e => [String(e.entry), e.mean as number]));
  const pairMat = (k: string) => par.map(a => par.map(b => { const r = sca.find(s => (s.female === a && s.male === b) || (s.female === b && s.male === a)); return r ? (r[k] as number) : null; }));
  const avail = TABS.filter(t => {
    if (!ok) return ["Overview", "Design Summary", "Methodology", "Download Report"].includes(t);
    if (t === "Reciprocal Effects") return !!rec;
    if (t === "Variance Components") return !!tr.variance_components;
    if (t === "Genetic Parameters") return !!tr.genetic_parameters;
    if (t === "Heterosis") return !!het;
    return true;
  });
  return <section className="space-y-3" aria-label="Diallel results">
    <div className="flex flex-wrap items-center gap-2">
      <label className="text-sm">Trait <select className="rounded border p-1" value={ti} onChange={e => setTi(Number(e.target.value))}>
        {traits.map((t, i) => <option key={i} value={i}>{String(t.trait)}{t.status !== "analysed" ? " (not analysed)" : ""}</option>)}</select></label>
      <span className="text-xs text-muted-foreground">{String(d.method_name)} · Result SHA-256 {String(output.result_digest).slice(0, 12)}…</span>
    </div>
    <div className="flex flex-wrap gap-1" role="tablist">{avail.map(t => <Button key={t} role="tab" aria-selected={tab === t} size="sm" variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)}>{t}</Button>)}</div>
    {!avail.includes(tab) && <p className="text-sm">This tab does not apply to the selected trait, method or model{tab === "Reciprocal Effects" ? " (Methods II and IV have no reciprocal crosses)" : ""}.</p>}
    {tab === "Overview" && <div className="text-sm space-y-2">
      {!ok && <p className="text-destructive">Not analysed: {String(tr.message)}</p>}
      {ok && <div className="grid gap-2 sm:grid-cols-4">{["grand_mean", "diallel_mean", "mse", "error_df", "residual_sd", "cv_percent", "gca_sca_mean_square_ratio", "n_observations"].map(k =>
        <div key={k} className="rounded bg-muted p-2"><span className="text-xs">{k.replace(/_/g, " ")}</span><div className="font-semibold">{fmt(tr[k])}</div></div>)}</div>}
      <Notes title="Warnings" items={tr.warnings} /><Notes title="Limitations" items={tr.limitations} />
    </div>}
    {tab === "Design Summary" && <div className="space-y-2"><DataTable rows={Object.entries(d).filter(([, v]) => typeof v !== "object" || v === null).map(([item, value]) => ({ item, value }))} />
      <p className="text-sm font-medium">Expected mean square coefficients (mean basis)</p>
      <DataTable rows={(["gca", "sca", "reciprocal"] as const).map(k => ({ mean_square: k, ...((output.expected_mean_square_coefficients as Row)[k] as Row) }))} /></div>}
    {ok && tab === "ANOVA" && <div className="space-y-2"><DataTable rows={tr.anova as Row[]} columns={["source", "df", "ss", "ms", "f", "df_num", "df_den", "p_value", "significance", "error_term"]} />
      <p className="text-xs text-muted-foreground">GCA, SCA and reciprocal rows partition the diallel entries (plot basis), so they add to the entries sum of squares.</p>
      <DataTable rows={(tr.anova as Row[]).filter(a => a.expected_mean_square)} columns={["source", "expected_mean_square"]} /></div>}
    {ok && tab === "GCA" && <div className="space-y-1"><p className="text-sm">SE(effect) {fmt((tr.gca as Row).se_effect)}, SE(difference) {fmt((tr.gca as Row).se_difference)}, inference {String((tr.gca as Row).inference)}.</p><DataTable rows={(tr.gca as Row).rows as Row[]} /></div>}
    {ok && tab === "SCA" && <div className="space-y-1"><p className="text-sm">SE: crosses {fmt((tr.sca as Row).se_offdiagonal)}{(tr.sca as Row).se_diagonal != null ? `, parents ${fmt((tr.sca as Row).se_diagonal)}` : ""}; inference {String((tr.sca as Row).inference)}. The largest SCA is not necessarily the best cross.</p>
      <DataTable rows={sca} columns={["cross", "parental", "mean", "gca_female", "gca_male", "sca", "se", "ci_lower", "ci_upper", "p_value", "p_adjusted", "significance", "rank_sca", "rank_mean"]} /></div>}
    {ok && tab === "Reciprocal Effects" && rec && <div className="space-y-1"><p className="text-sm">{String(rec.convention)} SE(effect) {fmt(rec.se_effect)}; SE(direct − reciprocal) {fmt(rec.se_difference_of_means)}.</p>
      <DataTable rows={rec.rows as Row[]} /><Notes title="Notes" items={rec.notes} /></div>}
    {ok && tab === "Variance Components" && <div className="space-y-1"><p className="text-sm">{String((tr.variance_components as Row).method)}.</p><DataTable rows={(tr.variance_components as Row).rows as Row[]} columns={["component", "estimate", "negative"]} /></div>}
    {ok && tab === "Genetic Parameters" && <div className="space-y-2 text-sm"><p>Status: {String((tr.genetic_parameters as Row).status)}</p>
      <DataTable rows={Object.entries(((tr.genetic_parameters as Row).statistical as Row) ?? {}).filter(([, v]) => v != null).map(([quantity, value]) => ({ quantity, value }))} />
      {!!(tr.genetic_parameters as Row).genetic && <DataTable rows={Object.entries((tr.genetic_parameters as Row).genetic as Row).map(([quantity, value]) => ({ quantity, value }))} />}
      <Notes title="Withheld because" items={(tr.genetic_parameters as Row).reasons} /></div>}
    {ok && tab === "Heterosis" && het && <div className="space-y-3">{(["mid_parent", "better_parent", "standard"] as const).map(k => (het[k] as Row[])?.length ? <div key={k}>
      <p className="text-sm font-medium">{k.replace("_", "-")} heterosis ({(het[k] as Row[]).length} contrasts; each direction separately)</p>
      <DataTable rows={het[k] as Row[]} columns={["cross", "reference", "f1_mean", "reference_mean", "difference", "se", "ci_lower", "ci_upper", "p_value", "p_adjusted", "significance", "percent", "favourable"]} /></div> : null)}
      <Notes title="Notes" items={het.notes} /></div>}
    {ok && tab === "Diagnostics" && <Diagnostics d={tr.diagnostics as Row} />}
    {ok && tab === "Graphs" && <div className="grid gap-3 lg:grid-cols-2">
      <ChartFrame title={`Parental GCA — ${tr.trait}`} fileName={`gca_${tr.trait}`} caption="Confidence intervals for Model I only.">
        <EffectBars xLabel="GCA effect" items={((tr.gca as Row).rows as Row[]).map(r => ({ label: String(r.parent), value: r.gca as number, lo: r.ci_lower as number, hi: r.ci_upper as number, sig: r.significance as string }))} /></ChartFrame>
      <ChartFrame title={`SCA matrix — ${tr.trait}`} fileName={`sca_${tr.trait}`} caption="Symmetric: s(ij) = s(ji). Hatched cells are not part of the method.">
        <Heatmap rows={par} cols={par} signed values={pairMat("sca")} rowTitle="Female" colTitle="Male" /></ChartFrame>
      <ChartFrame title={`Entry means — ${tr.trait}`} fileName={`means_${tr.trait}`}>
        <Heatmap rows={par} cols={par} signed={false} rowTitle="Female" colTitle="Male" values={par.map(a => par.map(b => means[`${a} × ${b}`] ?? null))} /></ChartFrame>
      {rec && <ChartFrame title={`Reciprocal effects — ${tr.trait}`} fileName={`reciprocal_${tr.trait}`} caption="Antisymmetric: r(ij) = −r(ji).">
        <Heatmap rows={par} cols={par} signed rowTitle="Female" colTitle="Male" values={par.map(a => par.map(b => {
          const x = (rec.rows as Row[]).find(r => r.female === a && r.male === b); if (x) return x.reciprocal_effect as number;
          const y = (rec.rows as Row[]).find(r => r.female === b && r.male === a); return y ? -(y.reciprocal_effect as number) : null; }))} /></ChartFrame>}
      {rec && <ChartFrame title="Direct versus reciprocal cross means" fileName={`direct_vs_reciprocal_${tr.trait}`} caption="Points on the dashed line show no difference between directions.">
        <Scatter refLine="identity" xLabel="Direct cross mean" yLabel="Reciprocal cross mean" points={(rec.rows as Row[]).map(r => ({ x: r.direct_mean as number, y: r.reciprocal_mean as number, label: String(r.pair) }))} /></ChartFrame>}
      {het && (het.mid_parent as Row[])?.length > 0 && <ChartFrame title="Mid-parent heterosis (%) by crossing direction" fileName={`heterosis_${tr.trait}`} caption="Point estimates; hatched cells are parents, withheld percentages or absent crosses.">
        <Heatmap rows={par} cols={par} signed rowTitle="Female" colTitle="Male" values={par.map(a => par.map(b => {
          const h = (het.mid_parent as Row[]).find(x => x.cross === `${a} × ${b}`); return h && h.percent != null ? (h.percent as number) : null; }))} /></ChartFrame>}
      {!!tr.environment_specific && <ChartFrame title={`GCA across environments — ${tr.trait}`} fileName={`env_gca_${tr.trait}`}
        caption={`Sign changes: ${((tr.environment_specific as Row).gca_sign_changes as string[])?.join(", ") || "none"}.`}>
        <Heatmap rows={par} cols={((tr.environment_specific as Row).environments as Row[]).map(e => String(e.environment))} signed rowTitle="Parent" colTitle="Environment"
          values={par.map(p => ((tr.environment_specific as Row).environments as Row[]).map(e => ((e.gca as Row)[p] as number) ?? null))} /></ChartFrame>}
    </div>}
    {ok && tab === "Interpretation" && <Notes title="Interpretation (deterministic, rule-based)" items={tr.interpretation} />}
    {tab === "Methodology" && <div className="text-sm space-y-2 max-w-3xl">
      <p>Model: x(ij) = μ + g(i) + g(j) + s(ij) [+ r(ij)] + ε on entry means, with Griffing's (1956) least-squares estimates under sum-to-zero constraints, computed separately for each method. Balanced, complete designs only.</p>
      <p>The GCA, SCA and reciprocal components are orthogonal projections of the entry means. Expected mean squares are derived from those projections for each method (shown in Design Summary), so coefficients and denominators differ between methods; where no single mean square is a valid denominator (Model II, Method I) a Satterthwaite synthetic denominator is used.</p>
      <p>Model I tests effects against error. Model II reports variance components (method of moments, negatives kept) and attaches no tests to individual effects. Additive and dominance variances need stated assumptions. Reciprocal effects are not labelled maternal or cytoplasmic.</p>
      <p>References: Griffing (1956); Singh & Chaudhary (1985); Baker (1978); Searle, Casella & McCulloch (1992); Satterthwaite (1946).</p></div>}
    {tab === "Download Report" && <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => onExport("docx")}>Download Word report</Button>
      <Button variant="outline" disabled={busy} onClick={() => onExport("xlsx")}>Download Excel workbook</Button>
      <p className="text-xs text-muted-foreground w-full">Reports are generated on the server and must match this result digest.</p></div>}
  </section>;
}

export const matingModule: MatingModule = {
  id: "diallel", order: 2, title: "Diallel Analysis",
  description: "Griffing's Methods I–IV with fixed (Model I) or random (Model II) parents: GCA, SCA, reciprocal effects, heterosis and variance components.",
  frontendEnabled: diallelFrontendEnabled, statusPath: PATH, Panel: DiallelPanel,
};
