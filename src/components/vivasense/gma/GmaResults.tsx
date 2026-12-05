import { useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Table } from "./GmaTable";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  CartesianGrid, ErrorBar, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
  BarChart, Bar, Legend,
} from "recharts";
import { Download, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { fmt, exportChartPng } from "@/components/vivasense/advanced/shared";
import { exportGma, gmaErrorMessage, type GmaExportFormat } from "@/lib/gma/gmaApi";
import { explainGmaResult } from "@/lib/gma/gmaExplain";
import { GMA_GENERATIONS, type GmaEstimate, type GmaGroupResult, type GmaResponse } from "@/lib/gma/gmaTypes";

const pfmt = (p?: number | null) => (typeof p !== "number" ? "—" : p < 0.001 ? "<0.001" : p.toFixed(4));
const groupKey = (r: GmaGroupResult) => `${r.cross}|${r.environment ?? ""}|${r.trait}`;
const groupLabel = (r: GmaGroupResult) => `${r.trait} — ${r.cross}${r.environment ? ` (${r.environment})` : ""}`;

function ChartCard({ title, note, children, file }: { title: string; note: string; children: React.ReactNode; file: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => exportChartPng(ref.current, file)}>
          <Download className="h-3.5 w-3.5" /> PNG
        </Button>
      </CardHeader>
      <CardContent><div ref={ref} className="h-72 w-full">{children}</div></CardContent>
    </Card>
  );
}

function ExperimentalComparison({ js }: { js: NonNullable<GmaGroupResult["joint_scaling_test"]> }) {
  const exp = js.experimental_small_sample!;
  const assumptions = (a?: string | string[]) => (Array.isArray(a) ? a.join("; ") : a ?? "");
  const rows: { method: string; stat: string; df: string; p?: number; status: string; notes: string }[] = [
    (() => {
      const asF = js.df2 != null && js.F != null;
      return {
        method: "Cavalli joint scaling test (classical)",
        stat: asF ? `F = Q/q = ${fmt(js.F)}` : `χ² = ${fmt(js.statistic)}`,
        df: asF ? `${js.df}, ${js.df2}` : String(js.df ?? "—"),
        p: js.p_value,
        status: "Classical reference method — primary comparison; approximate inference.",
        notes: asF
          ? `Pooled residual variance F reference (exact under normality). Q = ${fmt(js.statistic)}, q = ${js.df}.`
          : "Generation variances treated as known; chi-square reference.",
      };
    })(),
  ];
  const wj = exp.welch_james;
  if (wj?.available) rows.push({ method: wj.method ?? "Welch–James approximate F", stat: `F = ${fmt(wj.F)}`,
    df: `${fmt(wj.df1, 2)}, ${fmt(wj.df2, 2)}`, p: wj.p_value, status: "EXPERIMENTAL — comparison only",
    notes: "Independent generations, normal errors, variances estimated with stated df." });
  const bs = exp.bootstrap;
  if (bs?.available) rows.push({ method: bs.method ?? "Parametric bootstrap", stat: `χ² = ${fmt(js.statistic)} (bootstrap reference)`,
    df: `B = ${bs.B}`, p: bs.p_value, status: "EXPERIMENTAL — comparison only",
    notes: `${assumptions(bs.assumptions)} Seed ${bs.seed}; Monte Carlo SE of p ${fmt(bs.monte_carlo_se_of_p, 4)}.` });
  return (
    <div className="rounded-md border border-dashed border-amber-400 p-3 text-sm" data-testid="gma-experimental-comparison">
      <p className="font-medium">EXPERIMENTAL small-sample joint tests — comparison only</p>
      <p className="mt-1 text-xs text-muted-foreground">
        These methods are under evaluation and are not approved defaults. The classical test above remains the primary test and the only one
        used in the conclusions. They are never applied to correlated or design-adjusted means. Small-sample limitation: with few independent
        units per generation every approximation is uncertain; see the user guide.
      </p>
      {!exp.available ? (
        <p className="mt-2 text-xs">Not computed: {exp.reason}</p>
      ) : (
        <div className="mt-2">
          <Table>
            <TableHeader><TableRow>
              {["Method", "Statistic", "df / resamples", "p", "Status", "Assumptions and notes"].map((h) => <TableHead key={h}>{h}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{rows.map((r) => (
              <TableRow key={r.method}>
                <TableCell className="font-medium">{r.method}</TableCell><TableCell>{r.stat}</TableCell><TableCell>{r.df}</TableCell>
                <TableCell>{pfmt(r.p)}</TableCell><TableCell>{r.status}</TableCell><TableCell className="text-xs">{r.notes}</TableCell>
              </TableRow>))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function EstimatesTable({ estimates, caption, confPct }: { estimates: GmaEstimate[]; caption: string; confPct: number }) {
  return (
    <Table>
      <TableHeader><TableRow>
        {["Effect", "Estimate", "SE", "Statistic", "df", "p (unadjusted)", `${confPct}% CI`, "Significant (unadjusted)"].map((h) => <TableHead key={h}>{h}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>
        {estimates.map((e) => (
          <TableRow key={e.parameter}>
            <TableCell className="font-medium">{e.parameter === "m" ? "m" : `[${e.parameter}]`}</TableCell>
            <TableCell>{fmt(e.estimate)}</TableCell><TableCell>{fmt(e.se)}</TableCell>
            <TableCell>{fmt(e.statistic)}</TableCell><TableCell>{e.df == null ? "—" : fmt(e.df, 1)}</TableCell>
            <TableCell>{pfmt(e.p_value)}</TableCell><TableCell>{fmt(e.ci_lower)} to {fmt(e.ci_upper)}</TableCell>
            <TableCell>{e.significant ? "Yes" : "No"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <caption className="mt-2 text-left text-xs text-muted-foreground">{caption}</caption>
    </Table>
  );
}

function ForestChart({ rows, file, title, note }: {
  rows: { label: string; estimate: number; lo: number; hi: number; significant: boolean }[]; file: string; title: string; note: string;
}) {
  const data = rows.map((r, idx) => ({ ...r, y: idx, err: [r.estimate - r.lo, r.hi - r.estimate] }));
  return (
    <ChartCard title={title} note={note} file={file}>
      <ResponsiveContainer>
        <ScatterChart margin={{ left: 30, right: 20, top: 10, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis type="number" dataKey="estimate" name="Estimate" />
          <YAxis type="number" dataKey="y" domain={[-0.5, rows.length - 0.5]} ticks={data.map((d) => d.y)}
                 tickFormatter={(v: number) => rows[v]?.label ?? ""} reversed />
          <ReferenceLine x={0} stroke="#888" />
          <Tooltip formatter={(v) => fmt(typeof v === "number" ? v : null)} />
          <Scatter data={data} fill="#1f4e79" isAnimationActive={false}>
            <ErrorBar dataKey="err" direction="x" width={6} stroke="#1f4e79" />
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function zColor(z: number, significant: boolean): string {
  const a = Math.min(Math.abs(z) / 4, 1);
  const base = z >= 0 ? "31, 78, 121" : "176, 72, 0";
  return `rgba(${base}, ${significant ? 0.25 + 0.6 * a : 0.08 + 0.15 * a})`;
}

export function GmaResults({ result, alpha }: { result: GmaResponse; alpha: number }) {
  const { toast } = useToast();
  const groups = result.results;
  const [selected, setSelected] = useState(groupKey(groups[0]));
  const [exporting, setExporting] = useState<GmaExportFormat | null>(null);
  const g = groups.find((r) => groupKey(r) === selected) ?? groups[0];
  const explanation = useMemo(() => explainGmaResult(g, alpha), [g, alpha]);
  const ok = g.status === "ok";
  const opts = (result.analysis_metadata?.options ?? {}) as { confidence_level?: number };
  const confPct = Math.round((opts.confidence_level ?? 0.95) * 100);

  const doExport = async (format: GmaExportFormat) => {
    setExporting(format);
    try { await exportGma(result, format); } catch (e) {
      toast({ title: "Export failed", description: gmaErrorMessage(e), variant: "destructive" });
    } finally { setExporting(null); }
  };

  const meansData = (g.descriptives ?? []).map((d) => ({
    generation: d.generation, x: GMA_GENERATIONS.indexOf(d.generation), mean: d.mean,
    err: d.ci_lower == null || d.ci_upper == null ? [0, 0] : [d.mean - d.ci_lower, d.ci_upper - d.mean],
  }));
  const ciNote = (g.descriptives ?? [])[0]?.ci_method ?? "";

  return (
    <div className="space-y-4" data-testid="gma-results">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger className="w-80" aria-label="Cross and trait"><SelectValue /></SelectTrigger>
          <SelectContent>{groups.map((r) => <SelectItem key={groupKey(r)} value={groupKey(r)}>{groupLabel(r)}</SelectItem>)}</SelectContent>
        </Select>
        <Badge variant={ok ? "secondary" : "destructive"}>{g.status === "ok" ? "Inferential results" : g.status === "descriptive_only" ? "Descriptive only" : "Failed"}</Badge>
        <div className="ml-auto flex flex-wrap gap-2">
          {(["word", "xlsx", "csv", "json"] as GmaExportFormat[]).map((f) => (
            <Button key={f} variant="outline" size="sm" disabled={!!exporting} onClick={() => doExport(f)} className="gap-1.5">
              {exporting === f ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              {f === "word" ? "Word report" : f.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex h-auto flex-wrap">
          {["Overview", "Generation Statistics", "Scaling Tests", "Genetic Effects", "Model Adequacy", "Heterosis",
            "Visualisations", "Scientific Interpretation", "Methodology and Limitations"].map((t) => (
            <TabsTrigger key={t} value={t.toLowerCase().split(" ")[0]}>{t}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="space-y-3">
          <p className="text-sm">{result.readiness.label}</p>
          <p className="text-sm text-muted-foreground">
            Parameterisation: {result.methodology.parameterisation.name}. {result.methodology.parameterisation.origin}
          </p>
          {g.message && <p className="text-sm text-amber-700">{g.message}</p>}
          {ok && (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Scales significant after Holm adjustment (family of four scales, α = {alpha}): {(g.scaling_tests?.tests ?? []).filter((t) => t.available && (t.significant_family ?? t.significant_holm)).map((t) => t.scale).join(", ") || "none"}</li>
              <li>Scales significant individually (unadjusted): {(g.scaling_tests?.tests ?? []).filter((t) => t.available && t.significant).map((t) => t.scale).join(", ") || "none"}</li>
              <li>Joint scaling test: {g.joint_scaling_test?.available
                ? (g.joint_scaling_test.df2 != null && g.joint_scaling_test.F != null
                    ? `F = Q/q = ${fmt(g.joint_scaling_test.F)} on (${g.joint_scaling_test.df}, ${g.joint_scaling_test.df2}) df, p = ${pfmt(g.joint_scaling_test.p_value)} (Q = ${fmt(g.joint_scaling_test.statistic)}; pooled residual variance)`
                    : `χ² = ${fmt(g.joint_scaling_test.statistic)}, df = ${g.joint_scaling_test.df}, p = ${pfmt(g.joint_scaling_test.p_value)}`)
                : g.joint_scaling_test?.reason}</li>
              <li>{g.epistasis_type?.message}</li>
            </ul>
          )}
          {ok && g.joint_scaling_test?.small_sample_warning && (
            <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-100" data-testid="gma-small-sample-warning">
              <span className="font-semibold">Small-sample warning: </span>{g.joint_scaling_test.small_sample_warning}
            </p>
          )}
          {ok && g.joint_scaling_test?.available && g.joint_scaling_test.experimental_small_sample && (
            <ExperimentalComparison js={g.joint_scaling_test} />
          )}
          {(g.issues ?? []).length > 0 && (
            <div className="rounded-md border p-3 text-sm">
              <p className="font-medium">Data notes</p>
              <ul className="mt-1 list-disc pl-5">{(g.issues ?? []).map((i, k) => <li key={k}>[{i.level}] {i.generation ? `${i.generation}: ` : ""}{i.message}</li>)}</ul>
            </div>
          )}
        </TabsContent>

        <TabsContent value="generation">
          <Table>
            <TableHeader><TableRow>
              {["Generation", "N", "Mean", "Variance", "SD", "SE", "Min", "Median", "Max", "CV%", `${confPct}% CI`].map((h) => <TableHead key={h}>{h}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>{(g.descriptives ?? []).map((d) => (
              <TableRow key={d.generation}>
                <TableCell className="font-medium">{d.generation}</TableCell><TableCell>{d.n ?? "—"}</TableCell>
                <TableCell>{fmt(d.mean)}</TableCell><TableCell>{fmt(d.variance)}</TableCell><TableCell>{fmt(d.sd)}</TableCell>
                <TableCell>{fmt(d.se)}</TableCell><TableCell>{fmt(d.min)}</TableCell><TableCell>{fmt(d.median)}</TableCell>
                <TableCell>{fmt(d.max)}</TableCell><TableCell>{fmt(d.cv_percent, 1)}</TableCell>
                <TableCell>{d.ci_lower == null ? "—" : `${fmt(d.ci_lower)} to ${fmt(d.ci_upper)}`}</TableCell>
              </TableRow>))}
            </TableBody>
          </Table>
          <p className="mt-2 text-xs text-muted-foreground">Confidence interval method: {ciNote}. N counts independent experimental units.</p>
        </TabsContent>

        <TabsContent value="scaling">
          {ok ? (
            <>
              <Table>
                <TableHeader><TableRow>
                  {["Scale", "Definition", "Estimate", "SE", "Statistic", "df", "p (unadjusted)", "p (Holm)", "Significant (Holm)", `${confPct}% CI`].map((h) => <TableHead key={h}>{h}</TableHead>)}
                </TableRow></TableHeader>
                <TableBody>{(g.scaling_tests?.tests ?? []).map((t) => (
                  <TableRow key={t.scale}>
                    <TableCell className="font-medium">{t.scale}</TableCell>
                    {t.available ? (<>
                      <TableCell className="text-xs">{t.definition}</TableCell><TableCell>{fmt(t.estimate)}</TableCell>
                      <TableCell>{fmt(t.se)}</TableCell><TableCell>{fmt(t.statistic)}</TableCell>
                      <TableCell>{t.df == null ? "—" : fmt(t.df, 1)}</TableCell><TableCell>{pfmt(t.p_value)}</TableCell>
                      <TableCell>{pfmt(t.p_value_holm)}</TableCell><TableCell>{t.significant_holm ? "Yes" : "No"}</TableCell><TableCell>{fmt(t.ci_lower)} to {fmt(t.ci_upper)}</TableCell>
                    </>) : <TableCell colSpan={9} className="text-muted-foreground">{t.reason}</TableCell>}
                  </TableRow>))}
                </TableBody>
              </Table>
              <p className="mt-2 text-xs text-muted-foreground">
                {g.scaling_tests?.dependency?.note} Reference distribution: {g.scaling_tests?.tests.find((t) => t.available)?.reference_distribution}.
              </p>
            </>
          ) : <p className="text-sm">Scaling tests require positive variances of the mean for the generations involved.</p>}
        </TabsContent>

        <TabsContent value="genetic" className="space-y-4">
          {g.additive_dominance?.status === "ok" && g.additive_dominance.estimates && (
            <EstimatesTable confPct={confPct} estimates={g.additive_dominance.estimates} caption="Three-parameter additive–dominance model (weighted least squares)." />
          )}
          {g.six_parameter?.status === "ok" && g.six_parameter.estimates ? (
            <EstimatesTable confPct={confPct} estimates={g.six_parameter.estimates}
              caption="Six-parameter model. Saturated: residual df = 0; the exact fit is algebraic and is not evidence of adequacy. Uncertainty comes from the generation-mean variances." />
          ) : <p className="text-sm text-muted-foreground">Six-parameter model: {g.six_parameter?.reason}</p>}
          {(g.reduced_models ?? []).map((m) => (
            <div key={m.model}>
              <Badge variant="outline">Exploratory — not confirmatory</Badge>
              {m.status === "ok" && m.estimates ? (
                <EstimatesTable confPct={confPct} estimates={m.estimates} caption={(() => {
                  const gof = m.goodness_of_fit;
                  if (!gof?.available) return `Reduced model (${m.model}); residual df ${m.residual_df}. Do not select a model solely because its p-value exceeds 0.05.`;
                  const gofAny = gof as { df2?: number; F?: number };
                  const stat = gofAny.df2 != null && gofAny.F != null
                    ? `F = Q/q = ${fmt(gofAny.F)} on (${gof.df}, ${gofAny.df2}) df`
                    : `χ² = ${fmt(gof.statistic)}`;
                  return `Reduced model (${m.model}); residual df ${m.residual_df}, ${stat}, p = ${pfmt(gof.p_value)}. Do not select a model solely because its p-value exceeds 0.05.`;
                })()} />
              ) : <p className="text-sm">{m.model}: {m.reason}</p>}
            </div>
          ))}
        </TabsContent>

        <TabsContent value="model" className="space-y-3">
          {g.joint_scaling_test?.available ? (
            <div className="text-sm" data-testid="gma-joint-model-adequacy">
              {g.joint_scaling_test.df2 != null && g.joint_scaling_test.F != null ? (
                <p>Cavalli joint scaling test, pooled residual variance: F = Q/q = {fmt(g.joint_scaling_test.F)} on ({g.joint_scaling_test.df}, {g.joint_scaling_test.df2}) df, p = {pfmt(g.joint_scaling_test.p_value)} (Q = {fmt(g.joint_scaling_test.statistic)}).</p>
              ) : (
                <p>Cavalli joint scaling test: χ² = {fmt(g.joint_scaling_test.statistic)} on {g.joint_scaling_test.df} df, p = {pfmt(g.joint_scaling_test.p_value)}.</p>
              )}
              <p className="mt-1">{g.joint_scaling_test.conclusion}</p>
              <p className="mt-1 text-xs text-muted-foreground">{g.joint_scaling_test.reference_distribution}</p>
            </div>
          ) : <p className="text-sm">{g.joint_scaling_test?.reason ?? "Unavailable."}</p>}
          {g.additive_dominance?.observed_expected && (
            <Table>
              <TableHeader><TableRow>{["Generation", "Observed", "Expected (m, d, h)", "Residual", "Residual / SE"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{g.additive_dominance.observed_expected.map((o) => (
                <TableRow key={o.generation}><TableCell>{o.generation}</TableCell><TableCell>{fmt(o.observed)}</TableCell>
                  <TableCell>{fmt(o.expected)}</TableCell><TableCell>{fmt(o.residual)}</TableCell><TableCell>{fmt(o.standardised_residual)}</TableCell></TableRow>))}
              </TableBody>
            </Table>
          )}
        </TabsContent>

        <TabsContent value="heterosis">
          {g.heterosis?.available ? (
            <Table>
              <TableHeader><TableRow>{["Measure", "Absolute difference", "Percent", "SE (difference)", "p (difference)", "Notes"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {/* Mid-parent heterosis */}
                {(() => { const m = g.heterosis.mid_parent_heterosis; return m && m.available !== false ? (
                  <TableRow key="mph">
                    <TableCell className="font-medium">Mid-parent heterosis</TableCell>
                    <TableCell>{fmt(m.absolute)}</TableCell>
                    <TableCell>{m.percent == null ? "—" : `${fmt(m.percent, 2)}%`}</TableCell>
                    <TableCell>{m.test?.available !== false ? fmt(m.test?.se) : "—"}</TableCell>
                    <TableCell>{m.test?.available !== false ? pfmt(m.test?.p_value) : <span className="text-muted-foreground">descriptive only</span>}</TableCell>
                    <TableCell className="text-xs">{[m.flag, m.test?.available === false ? m.test?.reason : null].filter(Boolean).join(" ")}</TableCell>
                  </TableRow>) : null; })()}
                {/* Better-parent heterosis: descriptive only (parent selected from the data) */}
                {(() => { const m = g.heterosis.better_parent_heterosis; if (!m || m.available === false) return null;
                  const label = `Better-parent heterosis${m.better_parent ? ` (${m.better_parent})` : ""} — descriptive`;
                  return (<TableRow key="bph-desc">
                    <TableCell className="font-medium">{label}</TableCell>
                    <TableCell>{fmt(m.absolute)}</TableCell>
                    <TableCell>{m.percent == null ? "—" : `${fmt(m.percent, 2)}%`}</TableCell>
                    <TableCell className="text-muted-foreground">—</TableCell>
                    <TableCell className="text-muted-foreground">descriptive only</TableCell>
                    <TableCell className="text-xs">{[m.flag, ...(m.notes ?? [])].filter(Boolean).join(" ")}</TableCell>
                  </TableRow>); })()}
                {/* Intersection-union test of F1 superior to both parents */}
                {(() => { const sup = g.heterosis.better_parent_heterosis?.superiority_over_both_parents;
                  if (!sup) return null;
                  const label = `F1 ${sup.direction ?? ""} than both parents (intersection-union test)`.trim();
                  return (<TableRow key="iut" data-testid="gma-iut-row">
                    <TableCell className="font-medium">{label}</TableCell>
                    <TableCell className="text-muted-foreground">—</TableCell>
                    <TableCell className="text-muted-foreground">—</TableCell>
                    <TableCell className="text-muted-foreground">—</TableCell>
                    <TableCell>{sup.available ? pfmt(sup.p_value) : <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell className="text-xs">{sup.available ? sup.method : ("Unavailable: " + (sup.reason ?? ""))}</TableCell>
                  </TableRow>); })()}
                {/* Inbreeding depression */}
                {(() => { const m = g.heterosis.inbreeding_depression; return m && m.available !== false ? (
                  <TableRow key="id">
                    <TableCell className="font-medium">Inbreeding depression (F1 − F2)</TableCell>
                    <TableCell>{fmt(m.absolute)}</TableCell>
                    <TableCell>{m.percent == null ? "—" : `${fmt(m.percent, 2)}%`}</TableCell>
                    <TableCell>{m.test?.available !== false ? fmt(m.test?.se) : "—"}</TableCell>
                    <TableCell>{m.test?.available !== false ? pfmt(m.test?.p_value) : <span className="text-muted-foreground">descriptive only</span>}</TableCell>
                    <TableCell className="text-xs">{[m.flag, m.test?.available === false ? m.test?.reason : null].filter(Boolean).join(" ")}</TableCell>
                  </TableRow>) : null; })()}
              </TableBody>
              <caption className="mt-2 text-left text-xs text-muted-foreground">{g.heterosis.note}</caption>
            </Table>
          ) : <p className="text-sm">{g.heterosis?.reason}</p>}
        </TabsContent>

        <TabsContent value="visualisations" className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Generation means" file="gma_generation_means.png"
            note={`Points are means; bars are confidence intervals (${ciNote}). Generations are categories — no lines are drawn between them.`}>
            <ResponsiveContainer>
              <ScatterChart margin={{ left: 10, right: 20, top: 10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" dataKey="x" domain={[-0.5, 5.5]} ticks={[0, 1, 2, 3, 4, 5]} tickFormatter={(v: number) => GMA_GENERATIONS[v] ?? ""} />
                <YAxis type="number" dataKey="mean" name={g.trait} domain={["auto", "auto"]} />
                <Tooltip formatter={(v) => fmt(typeof v === "number" ? v : null)} />
                <Scatter data={meansData} fill="#1f4e79" isAnimationActive={false}><ErrorBar dataKey="err" direction="y" width={8} stroke="#1f4e79" /></Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </ChartCard>
          {g.additive_dominance?.observed_expected && (
            <ChartCard title="Observed versus expected means (m, d, h)" file="gma_observed_expected.png"
              note="Expected means from the three-parameter model; points on the dashed line fit exactly.">
              <ResponsiveContainer>
                <ScatterChart margin={{ left: 10, right: 20, top: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="expected" name="Expected" domain={["auto", "auto"]} />
                  <YAxis type="number" dataKey="observed" name="Observed" domain={["auto", "auto"]} />
                  <Tooltip formatter={(v) => fmt(typeof v === "number" ? v : null)} />
                  <ReferenceLine segment={(() => { const v = g.additive_dominance!.observed_expected!.flatMap((o) => [o.observed, o.expected]); return [{ x: Math.min(...v), y: Math.min(...v) }, { x: Math.max(...v), y: Math.max(...v) }]; })()} stroke="#888" strokeDasharray="4 4" ifOverflow="extendDomain" />
                  <Scatter data={g.additive_dominance.observed_expected} fill="#7a3e00" isAnimationActive={false} />
                </ScatterChart>
              </ResponsiveContainer>
            </ChartCard>
          )}
          {g.six_parameter?.status === "ok" && g.six_parameter.estimates && (
            <ForestChart title="Genetic effects (six-parameter)" file="gma_effects_forest.png"
              note="Estimates with confidence intervals; m is omitted. Units are those of the trait."
              rows={g.six_parameter.estimates.filter((e) => e.parameter !== "m").map((e) => ({ label: `[${e.parameter}]`, estimate: e.estimate, lo: e.ci_lower, hi: e.ci_upper, significant: e.significant }))} />
          )}
          {ok && (
            <ForestChart title="Scaling tests" file="gma_scales_forest.png" note="Scale estimates with unadjusted confidence intervals."
              rows={(g.scaling_tests?.tests ?? []).filter((t) => t.available).map((t) => ({ label: t.scale, estimate: t.estimate!, lo: t.ci_lower!, hi: t.ci_upper!, significant: !!t.significant }))} />
          )}
          <ChartCard title="Heterosis and inbreeding depression (%)" file="gma_heterosis.png"
            note="Percentages are descriptive; flagged denominators are omitted. Inference is on absolute differences (Heterosis tab).">
            <ResponsiveContainer>
              <BarChart data={groups.filter((r) => r.heterosis?.available).map((r) => ({
                name: groupLabel(r), MPH: r.heterosis?.mid_parent_heterosis?.percent ?? null,
                BPH: r.heterosis?.better_parent_heterosis?.percent ?? null, ID: r.heterosis?.inbreeding_depression?.percent ?? null,
              }))}>
                <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis />
                <ReferenceLine y={0} stroke="#888" /><Tooltip formatter={(v) => `${fmt(typeof v === "number" ? v : null, 2)}%`} /><Legend />
                <Bar dataKey="MPH" name="Mid-parent heterosis" fill="#1f4e79" isAnimationActive={false} />
                <Bar dataKey="BPH" name="Better-parent heterosis" fill="#5b8db8" isAnimationActive={false} />
                <Bar dataKey="ID" name="Inbreeding depression" fill="#b04800" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Genetic effect test statistics (estimate/SE)</CardTitle>
              <p className="text-xs text-muted-foreground">
                Cells show the test statistic estimate / SE for each six-parameter effect (individual, unadjusted tests). Blue positive,
                orange negative; strong shading and * mark p &lt; α = {alpha}. These are test statistics, not standardised biological
                effect sizes: they depend on sample size and precision as well as on magnitude, so they are not comparable measures of
                effect size across traits, crosses or experiments.
              </p>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="text-xs" data-testid="gma-heatmap">
                <thead><tr><th className="px-2 text-left">Cross / trait</th>{["[d]", "[h]", "[i]", "[j]", "[l]"].map((h) => <th key={h} className="px-3">{h}</th>)}</tr></thead>
                <tbody>{groups.map((r) => {
                  const est = r.six_parameter?.status === "ok" ? r.six_parameter.estimates ?? [] : [];
                  return (
                    <tr key={groupKey(r)}>
                      <td className="px-2 py-1">{groupLabel(r)}</td>
                      {["d", "h", "i", "j", "l"].map((p) => {
                        const e = est.find((x) => x.parameter === p);
                        const z = e ? e.estimate / e.se : null;
                        return <td key={p} className="px-3 py-1 text-center" style={{ background: z == null ? undefined : zColor(z, e!.significant) }}>
                          {z == null ? "—" : `${z.toFixed(2)}${e!.significant ? "*" : ""}`}</td>;
                      })}
                    </tr>);
                })}</tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="scientific" className="space-y-4">
          <section aria-label="Ask VivaSense explanation" className="rounded-md border bg-muted/30 p-4 text-sm">
            <p className="font-medium">Ask VivaSense — {explanation.title}</p>
            {explanation.paragraphs.map((p) => <p key={p} className="mt-2">{p}</p>)}
            <p className="mt-2 text-xs text-muted-foreground">Built only from the structured results above; not an AI-generated opinion.</p>
          </section>
          {Object.entries(g.interpretation ?? {}).map(([section, lines]) => (
            <div key={section}>
              <p className="font-medium capitalize">{section.replace(/_/g, " ")}</p>
              {lines.filter(Boolean).map((l) => <p key={l} className="mt-1 text-sm">{l}</p>)}
            </div>
          ))}
        </TabsContent>

        <TabsContent value="methodology" className="space-y-3 text-sm">
          <p><span className="font-medium">Parameterisation.</span> {result.methodology.parameterisation.name} ({result.methodology.parameterisation.id}). {result.methodology.parameterisation.origin}</p>
          <Table>
            <TableHeader><TableRow>{["Generation", "m", "[d]", "[h]", "[i]", "[j]", "[l]"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{GMA_GENERATIONS.map((gen) => (
              <TableRow key={gen}><TableCell>{gen}</TableCell>{result.methodology.parameterisation.coefficients_six[gen].map((v, k) => <TableCell key={k}>{v}</TableCell>)}</TableRow>))}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground">{result.methodology.parameterisation.rejected_alternative}</p>
          <p><span className="font-medium">Uncertainty convention.</span> {result.methodology.uncertainty_convention}</p>
          <p className="font-medium">Assumptions (stated, not verified by the software)</p>
          <ul className="list-disc pl-5">{result.methodology.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="font-medium">Limitations</p>
          <ul className="list-disc pl-5">{result.methodology.limitations.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="font-medium">References</p>
          <ul className="list-disc pl-5">{result.methodology.references.map((a) => <li key={a}>{a}</li>)}</ul>
        </TabsContent>
      </Tabs>
    </div>
  );
}
