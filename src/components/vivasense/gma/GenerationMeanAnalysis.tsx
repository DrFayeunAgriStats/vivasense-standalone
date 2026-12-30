import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Table } from "./GmaTable";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import {
  downloadGmaTemplate, getGmaExample, gmaErrorMessage, listGmaExamples, runGma, validateGma,
} from "@/lib/gma/gmaApi";
import { gmaReadinessBanner, gmaReadinessNotice } from "@/lib/gma/gmaDisclosure";
import { suggestMapping } from "@/lib/gma/gmaMapping";
import {
  GMA_GENERATIONS, type GmaDirection, type GmaExampleSummary, type GmaMapping, type GmaMode, type GmaRequest,
  type GmaResponse, type GmaUncertainty, type GmaValidationResponse,
} from "@/lib/gma/gmaTypes";
import { GmaResults } from "./GmaResults";

const STEPS = ["Upload Data", "Map Data", "Review Experimental Structure", "Configure Analysis", "Analyse and Interpret"] as const;
const NONE = "__none__";
const reducedEnabled = import.meta.env.VITE_GMA_REDUCED_MODELS === "true";
const REDUCED_OPTIONS = [["m", "d", "h", "i"], ["m", "d", "h", "j"], ["m", "d", "h", "l"], ["m", "d", "h", "i", "l"]];

const ROLE_LABELS: Record<string, string> = {
  cross: "Cross identifier", generation: "Generation", environment: "Environment",
  experimental_unit: "Independent experimental unit", replication: "Replication / block",
  trait: "Trait", mean: "Generation mean", n: "Sample size (N)", uncertainty: "Uncertainty value", df: "Degrees of freedom (optional)",
};

function ColumnSelect({ role, columns, value, onChange, required }: {
  role: string; columns: string[]; value?: string | null; onChange: (v: string | null) => void; required?: boolean;
}) {
  return (
    <div className="space-y-1">
      <Label>{ROLE_LABELS[role]}{required ? " *" : ""}</Label>
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
        <SelectTrigger aria-label={ROLE_LABELS[role]}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>— not mapped —</SelectItem>
          {columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export function GenerationMeanAnalysis({ experimentalAvailable = false }: { experimentalAvailable?: boolean } = {}) {
  const [step, setStep] = useState(0);
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [source, setSource] = useState<string>("");
  const [examples, setExamples] = useState<GmaExampleSummary[]>([]);
  const [mode, setMode] = useState<GmaMode>("raw");
  const [mapping, setMapping] = useState<GmaMapping>({ generation: "" });
  const [traits, setTraits] = useState<string[]>([]);
  const [uncertainty, setUncertainty] = useState<GmaUncertainty | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [bcConfirmed, setBcConfirmed] = useState(false);
  const [assumptionsAck, setAssumptionsAck] = useState(false);
  const [uncertaintySource, setUncertaintySource] = useState<"per_generation_sample" | "design_adjusted" | "known_external" | null>(null);
  const [independenceConfirmed, setIndependenceConfirmed] = useState(false);
  const [designVarianceBasis, setDesignVarianceBasis] = useState<"pooled_residual" | "model_based" | null>(null);
  const [unitsConfirmed, setUnitsConfirmed] = useState(false);
  const [multiplicity, setMultiplicity] = useState<"holm" | "none">("holm");
  const [validation, setValidation] = useState<GmaValidationResponse | null>(null);
  const [alpha, setAlpha] = useState<0.01 | 0.05 | 0.1>(0.05);
  const [reference, setReference] = useState<"welch_satterthwaite" | "normal">("welch_satterthwaite");
  const [direction, setDirection] = useState<Record<string, GmaDirection>>({});
  const [crosses, setCrosses] = useState<string[]>([]);
  const [reduced, setReduced] = useState<string[][]>([]);
  const [experimental, setExperimental] = useState(false);
  const [bootstrapB, setBootstrapB] = useState(1999);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GmaResponse | null>(null);

  useEffect(() => { listGmaExamples().then((r) => setExamples(r.examples)).catch(() => setExamples([])); }, []);
  const columns = useMemo(() => Array.from(new Set(records.flatMap((r) => Object.keys(r)))), [records]);

  const loadRecords = (rows: Record<string, unknown>[], label: string) => {
    setRecords(rows); setSource(label); setResult(null); setValidation(null); setError(null);
    const s = suggestMapping(Object.keys(rows[0] ?? {}));
    setMode(s.mode); setMapping(s.mapping); setTraits(s.traits); setUncertainty(s.uncertainty);
    setUncertaintySource(null); setIndependenceConfirmed(false); setDesignVarianceBasis(null); setUnitsConfirmed(false);
    setStep(1);
  };

  const onFile = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
      if (!rows.length) throw new Error("The first sheet contains no rows.");
      loadRecords(rows, file.name);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not read file."); }
  };

  const onExample = async (id: string) => {
    setBusy(true);
    try {
      const ex = await getGmaExample(id);
      loadRecords(ex.records, `${ex.title} — ${ex.disclaimer}`);
      setMode(ex.mode); setMapping(ex.mapping); setTraits(ex.traits ?? []); setUncertainty(ex.uncertainty_type ?? null);
      setUncertaintySource(ex.uncertainty_source ?? null);
      setDesignVarianceBasis(ex.design_variance_basis ?? null);
    } catch (e) { setError(gmaErrorMessage(e)); } finally { setBusy(false); }
  };

  const request = (): GmaRequest => ({
    mode, records, mapping, traits, uncertainty_type: mode === "summary" ? uncertainty : null,
    generation_labels: labels, backcross_definitions_confirmed: bcConfirmed, crosses,
    alpha, confidence_level: 0.95, inference_reference: reference,
    scale_multiplicity: multiplicity,
    uncertainty_source: mode === "summary" ? uncertaintySource : null,
    design_independence_confirmed: mode === "summary" && uncertaintySource === "design_adjusted" ? independenceConfirmed : false,
    design_variance_basis: mode === "summary" && uncertaintySource === "design_adjusted" ? designVarianceBasis : null,
    rows_are_independent_units_confirmed: mode === "raw" && !mapping.experimental_unit ? unitsConfirmed : false,
    trait_direction: direction, reduced_models: reduced,
    experimental_small_sample: experimentalAvailable && experimental,
    bootstrap_B: bootstrapB,
  });

  const review = async () => {
    setBusy(true); setError(null);
    try { setValidation(await validateGma(request())); setStep(2); }
    catch (e) { setError(gmaErrorMessage(e)); } finally { setBusy(false); }
  };

  const analyse = async () => {
    setBusy(true); setError(null);
    try { setResult(await runGma(request())); setStep(4); }
    catch (e) { setError(gmaErrorMessage(e)); } finally { setBusy(false); }
  };

  const ambiguous = (validation?.issues ?? []).filter((i) => i.code === "ambiguous_generation_label" || i.code === "invalid_generation_label");
  const blocking = (validation?.issues ?? []).filter((i) => i.level === "error" && !ambiguous.includes(i));
  const traitList = mode === "raw" ? traits : Array.from(new Set((validation?.structure ?? []).map((s) => s.trait)));
  const crossList = Array.from(new Set((validation?.structure ?? []).map((s) => s.cross)));
  const mappingComplete = mode === "raw"
    ? !!mapping.generation && traits.length > 0 && (!!mapping.experimental_unit || unitsConfirmed)
    : !!mapping.generation && !!mapping.mean && !!mapping.trait && !!uncertainty && (uncertainty === "none" || !!mapping.uncertainty) && !!uncertaintySource;

  return (
    <div className="space-y-5" data-testid="gma-module">
      <div role="note" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
        <p className="font-semibold">{gmaReadinessBanner}</p>
        <p className="mt-1 text-xs">{gmaReadinessNotice}</p>
      </div>
      <ol className="flex flex-wrap gap-2" aria-label="Workflow steps">
        {STEPS.map((s, k) => (
          <li key={s}><Badge variant={k === step ? "default" : "outline"}>{k + 1}. {s}</Badge></li>
        ))}
      </ol>
      {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      {step === 0 && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Step 1 — Upload data</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-1">
              <Label htmlFor="gma-file">Excel or CSV file (raw observations or generation summary statistics)</Label>
              <Input id="gma-file" type="file" accept=".csv,.xlsx,.xls" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="link" className="h-auto p-0 underline" onClick={() => downloadGmaTemplate("raw").catch((e) => setError(gmaErrorMessage(e)))}>Raw-data template (CSV)</Button>
              <Button type="button" size="sm" variant="link" className="h-auto p-0 underline" onClick={() => downloadGmaTemplate("summary").catch((e) => setError(gmaErrorMessage(e)))}>Summary-statistics template (CSV)</Button>
            </div>
            <div>
              <p className="font-medium">Simulated teaching datasets</p>
              <p className="text-xs text-muted-foreground">Simulated with documented coefficients and seeds; not published experimental data.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {examples.map((ex) => <Button key={ex.id} size="sm" variant="outline" disabled={busy} onClick={() => onExample(ex.id)} className="h-auto max-w-full whitespace-normal py-1.5 text-left">{ex.title}</Button>)}
              </div>
            </div>
            <div>
              <p className="font-medium">Enter summary statistics manually</p>
              <Button size="sm" variant="outline" onClick={() => loadRecords(GMA_GENERATIONS.map((g) => ({ Cross: "C1", Trait: "Trait", Generation: g, Mean: "", N: "", Variance: "" })), "Manual entry")}>
                Start a blank six-generation table
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Step 2 — Map data</CardTitle><p className="text-xs text-muted-foreground">Source: {source}</p></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              {(["raw", "summary"] as GmaMode[]).map((m) => (
                <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} onClick={() => setMode(m)} className="h-auto whitespace-normal py-1.5 text-left">
                  {m === "raw" ? "Mode A — raw observations" : "Mode B — summary statistics"}
                </Button>
              ))}
            </div>
            {source === "Manual entry" && <ManualTable records={records} onChange={setRecords} />}
            <div className="grid gap-3 md:grid-cols-3">
              <ColumnSelect role="cross" columns={columns} value={mapping.cross} onChange={(v) => setMapping({ ...mapping, cross: v })} />
              <ColumnSelect role="generation" required columns={columns} value={mapping.generation} onChange={(v) => setMapping({ ...mapping, generation: v ?? "" })} />
              <ColumnSelect role="environment" columns={columns} value={mapping.environment} onChange={(v) => setMapping({ ...mapping, environment: v })} />
              {mode === "raw" ? (<>
                <ColumnSelect role="experimental_unit" columns={columns} value={mapping.experimental_unit} onChange={(v) => setMapping({ ...mapping, experimental_unit: v })} />
                <ColumnSelect role="replication" columns={columns} value={mapping.replication} onChange={(v) => setMapping({ ...mapping, replication: v })} />
              </>) : (<>
                <ColumnSelect role="trait" required columns={columns} value={mapping.trait} onChange={(v) => setMapping({ ...mapping, trait: v })} />
                <ColumnSelect role="mean" required columns={columns} value={mapping.mean} onChange={(v) => setMapping({ ...mapping, mean: v })} />
                <ColumnSelect role="n" columns={columns} value={mapping.n} onChange={(v) => setMapping({ ...mapping, n: v })} />
                <ColumnSelect role="uncertainty" columns={columns} value={mapping.uncertainty} onChange={(v) => setMapping({ ...mapping, uncertainty: v })} />
                <ColumnSelect role="df" columns={columns} value={mapping.df} onChange={(v) => setMapping({ ...mapping, df: v })} />
              </>)}
            </div>
            {mode === "raw" ? (
              <div>
                <Label>Quantitative response variables *</Label>
                <div className="mt-1 flex flex-wrap gap-3">
                  {columns.filter((c) => !Object.values(mapping).includes(c)).map((c) => (
                    <label key={c} className="flex items-center gap-1.5">
                      <Checkbox checked={traits.includes(c)} onCheckedChange={(v) => setTraits(v ? [...traits, c] : traits.filter((t) => t !== c))} />{c}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Rows sharing an experimental-unit ID (e.g. plants within a plot) are averaged and counted once. A replication/block column with several levels is refused in v1.0: enter design-adjusted means in Mode B instead.</p>
                {!mapping.experimental_unit && (
                  <label className="mt-2 flex items-start gap-2" data-testid="gma-units-confirm">
                    <Checkbox checked={unitsConfirmed} onCheckedChange={(v) => setUnitsConfirmed(!!v)} aria-label="Confirm rows are independent experimental units" />
                    <span>No experimental-unit column is mapped. I confirm that each row is an independent experimental unit (not a sub-sampled plant within a plot or pot). If plants were sub-sampled, map the unit column instead; otherwise the analysis will not proceed.</span>
                  </label>
                )}
              </div>
            ) : (
              <div className="max-w-sm space-y-1">
                <Label>Which uncertainty measure is supplied? *</Label>
                <Select value={uncertainty ?? NONE} onValueChange={(v) => setUncertainty(v === NONE ? null : (v as GmaUncertainty))}>
                  <SelectTrigger aria-label="Uncertainty measure"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>— choose —</SelectItem>
                    <SelectItem value="variance">Sample variance (s²)</SelectItem>
                    <SelectItem value="sd">Standard deviation</SelectItem>
                    <SelectItem value="se">Standard error of the mean</SelectItem>
                    <SelectItem value="var_mean">Variance of the generation mean</SelectItem>
                    <SelectItem value="none">None (descriptive analysis only)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Variance of the mean = s²/N for independent observations. A standard error or variance of the mean is never divided by N again.</p>
              </div>
            )}
            {mode === "summary" && (
              <div className="max-w-xl space-y-2">
                <Label>Where do the uncertainty values come from? *</Label>
                <Select value={uncertaintySource ?? NONE} onValueChange={(v) => { setUncertaintySource(v === NONE ? null : (v as "per_generation_sample" | "design_adjusted" | "known_external")); setIndependenceConfirmed(false); setDesignVarianceBasis(null); }}>
                  <SelectTrigger aria-label="Uncertainty source"><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>— choose —</SelectItem>
                    <SelectItem value="per_generation_sample">Per-generation sample statistics (N ≥ 2)</SelectItem>
                    <SelectItem value="design_adjusted">Design-adjusted means and standard errors</SelectItem>
                    <SelectItem value="known_external">Known external SE or variance of the mean</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Per-generation sample statistics: computed from independent plants or units of each generation (N ≥ 2, or the sample statistic is refused). Design-adjusted: estimated from a fitted model of a blocked or replicated trial. Known external: a standard error or variance of the mean known from outside these data (asymptotic normal reference).</p>
                {uncertaintySource === "design_adjusted" && (<>
                  <p className="text-xs text-muted-foreground">Design-adjusted means require standard errors (or variances of the mean) and the residual degrees of freedom from the fitted model; degrees of freedom are never derived from N. Adjusted means from one model are usually correlated. VivaSense v1.0 does not accept a covariance matrix through this form, so independence is not assumed: without your confirmation only descriptive results are reported.</p>
                  <label className="flex items-start gap-2" data-testid="gma-independence-confirm">
                    <Checkbox checked={independenceConfirmed} onCheckedChange={(v) => setIndependenceConfirmed(!!v)} aria-label="Confirm design-adjusted means are independent" />
                    <span>I confirm that treating these adjusted generation means as independent is justified for my design (for example, generations were not compared within a common model, or the covariances are negligible). This is recorded in the results.</span>
                  </label>
                  <Label className="mt-3 block">How were the standard errors obtained? *</Label>
                  <Select value={designVarianceBasis ?? NONE} onValueChange={(v) => setDesignVarianceBasis(v === NONE ? null : (v as "pooled_residual" | "model_based"))}>
                    <SelectTrigger aria-label="Design variance basis" data-testid="gma-design-variance-basis"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>— choose —</SelectItem>
                      <SelectItem value="pooled_residual">Pooled residual variance (one residual df for every generation; exact t and F)</SelectItem>
                      <SelectItem value="model_based">Other model-based SEs (asymptotic normal reference, no df)</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Welch–Satterthwaite is never used for design-adjusted means: variances from one fitted model are not independent per-generation estimates. With a pooled residual variance, enter the residual df (the same for every generation) in the df column — VivaSense then uses t(ν) for every contrast and an exact F(q, ν) for the joint scaling test.</p>
                </>)}
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
              <Button disabled={!mappingComplete || busy} onClick={review}>{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Review structure</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && validation && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Step 3 — Review experimental structure</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            {ambiguous.length > 0 && (
              <div className="space-y-2 rounded-md border border-amber-300 p-3">
                <p className="font-medium">Confirm generation labels</p>
                <p className="text-xs">VivaSense never infers backcross parentage. Map each label explicitly.</p>
                {ambiguous.map((i) => (
                  <div key={i.generation} className="flex items-center gap-2">
                    <span className="w-24 font-mono">{i.generation}</span>
                    <Select value={labels[i.generation!] ?? NONE} onValueChange={(v) => setLabels({ ...labels, [i.generation!]: v === NONE ? "" : v })}>
                      <SelectTrigger className="w-60" aria-label={`Map ${i.generation}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>— choose —</SelectItem>
                        {GMA_GENERATIONS.map((g) => <SelectItem key={g} value={g}>{g}{g === "BC1" ? " (F1 × P1)" : g === "BC2" ? " (F1 × P2)" : ""}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
                <Button size="sm" onClick={review} disabled={busy}>Re-check labels</Button>
              </div>
            )}
            {(validation.structure ?? []).map((s) => (
              <div key={`${s.cross}|${s.environment}|${s.trait}`}>
                <p className="font-medium">{s.trait} — cross {s.cross}{s.environment ? `, environment ${s.environment}` : ""}</p>
                <Table>
                  <TableHeader><TableRow>{["Generation", "Independent units / N", "Rows", "Sub-sampled units", "Missing values", "Uncertainty"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                  <TableBody>{GMA_GENERATIONS.map((g) => {
                    const r = s.generations.find((x) => x.generation === g);
                    return (
                      <TableRow key={g}>
                        <TableCell>{g}</TableCell>
                        {r ? (<>
                          <TableCell>{r.independent_units ?? r.n ?? "—"}</TableCell><TableCell>{r.rows ?? "—"}</TableCell>
                          <TableCell>{r.units_with_subsamples ?? "—"}</TableCell><TableCell>{r.missing_values ?? "—"}</TableCell>
                          <TableCell>{mode === "raw" ? ((r.independent_units ?? 0) >= 2 ? "sample variance" : "not estimable") : r.uncertainty_available ? `available${r.df ? ` (df ${r.df})` : ""}` : "missing"}</TableCell>
                        </>) : <TableCell colSpan={5} className="text-amber-700">Missing generation</TableCell>}
                      </TableRow>);
                  })}</TableBody>
                </Table>
              </div>
            ))}
            {(validation.issues ?? []).filter((i) => !ambiguous.includes(i)).length > 0 && (
              <ul className="list-disc space-y-1 pl-5">
                {(validation.issues ?? []).filter((i) => !ambiguous.includes(i)).map((i, k) => (
                  <li key={k} className={i.level === "error" ? "text-destructive" : i.level === "warning" ? "text-amber-700" : ""}>
                    [{i.level}] {[i.cross, i.environment, i.trait, i.generation].filter(Boolean).join(" / ")}{i.cross || i.trait ? ": " : ""}{i.message}
                  </li>))}
              </ul>
            )}
            <label className="flex items-start gap-2">
              <Checkbox checked={bcConfirmed} onCheckedChange={(v) => setBcConfirmed(!!v)} aria-label="Confirm backcross definitions" />
              <span>I confirm that BC1 is F1 × P1 and BC2 is F1 × P2 for every cross.</span>
            </label>
            <label className="flex items-start gap-2">
              <Checkbox checked={assumptionsAck} onCheckedChange={(v) => setAssumptionsAck(!!v)} aria-label="Acknowledge assumptions" />
              <span>I understand the model assumes inbred parents, Mendelian segregation without linkage between interacting loci, comparable growing conditions for all generations, independent experimental units and no maternal effects. VivaSense does not verify these.</span>
            </label>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
              <Button disabled={!bcConfirmed || !assumptionsAck || blocking.length > 0 || ambiguous.length > 0} onClick={() => setStep(3)}>Continue</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Step 4 — Configure analysis</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <Label>Significance level</Label>
                <Select value={String(alpha)} onValueChange={(v) => setAlpha(Number(v) as 0.01 | 0.05 | 0.1)}>
                  <SelectTrigger aria-label="Significance level"><SelectValue /></SelectTrigger>
                  <SelectContent>{["0.01", "0.05", "0.1"].map((a) => <SelectItem key={a} value={a}>α = {a}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Reference distribution for contrasts</Label>
                <Select value={reference} onValueChange={(v) => setReference(v as typeof reference)}>
                  <SelectTrigger aria-label="Reference distribution"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="welch_satterthwaite">Welch–Satterthwaite t (where df are known)</SelectItem>
                    <SelectItem value="normal">Asymptotic normal (variances treated as known)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Multiplicity convention for the four scaling tests</Label>
                <Select value={multiplicity} onValueChange={(v) => setMultiplicity(v as "holm" | "none")}>
                  <SelectTrigger aria-label="Multiplicity convention"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="holm">Holm adjustment within the four scales (default)</SelectItem>
                    <SelectItem value="none">No adjustment (unadjusted conclusions)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Unadjusted and Holm-adjusted p-values are always both reported. Holm controls error only within the four scales of one cross × trait × environment, not across traits, crosses or environments.</p>
              </div>
            </div>
            {crossList.length > 1 && (
              <div>
                <Label>Crosses (none selected = all)</Label>
                <div className="mt-1 flex flex-wrap gap-3">{crossList.map((c) => (
                  <label key={c} className="flex items-center gap-1.5"><Checkbox checked={crosses.includes(c)} onCheckedChange={(v) => setCrosses(v ? [...crosses, c] : crosses.filter((x) => x !== c))} />{c}</label>))}
                </div>
              </div>
            )}
            <div>
              <Label>Desirable direction for heterosis (better parent)</Label>
              <div className="mt-1 space-y-2">{traitList.map((t) => (
                <div key={t} className="flex items-center gap-2">
                  <span className="w-40">{t}</span>
                  <Select value={direction[t] ?? "none"} onValueChange={(v) => setDirection({ ...direction, [t]: v as GmaDirection })}>
                    <SelectTrigger className="w-60" aria-label={`Direction for ${t}`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="higher">Higher values desirable</SelectItem>
                      <SelectItem value="lower">Lower values desirable</SelectItem>
                      <SelectItem value="none">No predefined direction</SelectItem>
                    </SelectContent>
                  </Select>
                </div>))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Scaling tests (with Holm adjustment), the joint scaling test, the three-parameter and six-parameter models and heterosis are always computed where the data allow. Environments are analysed separately and never pooled.</p>
            {experimentalAvailable && (
              <div className="rounded-md border border-dashed border-amber-400 p-3" data-testid="gma-experimental-config">
                <label className="flex items-start gap-2">
                  <Checkbox checked={experimental} onCheckedChange={(v) => setExperimental(!!v)} aria-label="Compare experimental small-sample joint tests" />
                  <span>
                    <span className="font-medium">EXPERIMENTAL — compare small-sample joint tests</span>
                    <span className="block text-xs text-muted-foreground">
                      Also computes the Welch–James approximate F test and a parametric bootstrap of the joint scaling statistic, for comparison
                      with the classical Cavalli chi-square test. Neither is an approved default; the classical test remains the primary test and
                      is the only one used in conclusions. They are not applied to correlated (covariance-matrix) or design-adjusted means.
                    </span>
                  </span>
                </label>
                {experimental && (
                  <div className="mt-2 flex items-center gap-2">
                    <Label htmlFor="gma-bootstrap-b">Bootstrap resamples (B)</Label>
                    <Select value={String(bootstrapB)} onValueChange={(v) => setBootstrapB(Number(v))}>
                      <SelectTrigger id="gma-bootstrap-b" className="w-32" aria-label="Bootstrap resamples"><SelectValue /></SelectTrigger>
                      <SelectContent>{[499, 999, 1999, 4999].map((b) => <SelectItem key={b} value={String(b)}>{b}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}
            {reducedEnabled && (
              <div className="rounded-md border p-3">
                <p className="font-medium">Exploratory reduced epistatic models</p>
                <p className="text-xs text-muted-foreground">Prespecify models before looking at results. Choosing a model because its p-value exceeds 0.05 is data-driven selection, not confirmatory inference.</p>
                <div className="mt-2 flex flex-wrap gap-3">{REDUCED_OPTIONS.map((m) => {
                  const key = m.join(",");
                  const on = reduced.some((r) => r.join(",") === key);
                  return <label key={key} className="flex items-center gap-1.5"><Checkbox checked={on} onCheckedChange={(v) => setReduced(v ? [...reduced, m] : reduced.filter((r) => r.join(",") !== key))} />{m.join(", ")}</label>;
                })}</div>
              </div>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(2)}>Back</Button>
              <Button onClick={analyse} disabled={busy}>{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Run generation mean analysis</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && result && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Step 5 — Analyse and interpret</CardTitle>
            <Button variant="outline" size="sm" onClick={() => setStep(3)}>Change configuration</Button>
          </CardHeader>
          <CardContent><GmaResults result={result} alpha={alpha} /></CardContent>
        </Card>
      )}
    </div>
  );
}

function ManualTable({ records, onChange }: { records: Record<string, unknown>[]; onChange: (r: Record<string, unknown>[]) => void }) {
  const cols = ["Cross", "Trait", "Generation", "Mean", "N", "Variance"];
  return (
    <Table>
      <TableHeader><TableRow>{cols.map((c) => <TableHead key={c}>{c}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{records.map((r, k) => (
        <TableRow key={k}>{cols.map((c) => (
          <TableCell key={c}>
            <Input aria-label={`${c} row ${k + 1}`} value={String(r[c] ?? "")} readOnly={c === "Generation"}
                   onChange={(e) => onChange(records.map((x, j) => (j === k ? { ...x, [c]: e.target.value } : x)))} />
          </TableCell>))}
        </TableRow>))}
      </TableBody>
    </Table>
  );
}
