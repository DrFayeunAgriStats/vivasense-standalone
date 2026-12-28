/**
 * Shared building blocks for the Mating Designs modules (Line × Tester and
 * Diallel). This file is identical in both module branches so that either
 * module can be merged and released on its own.
 *
 * Everything shown here comes from the authoritative backend result; the
 * charts only draw those numbers (they never recompute statistics), and a
 * missing value is drawn as "NA", never as zero.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { API_BASE } from "@/services/apiConfig";
import { supabase } from "@/integrations/supabase/client";
import { fileToBase64 } from "@/lib/geneticsUploadApi";
import type { DatasetContext } from "@/types/geneticsUpload";
import { Button } from "@/components/ui/button";

export type Row = Record<string, unknown>;
export interface Source { name: string; fileType: "csv" | "xlsx"; base64Content: string }
export interface ExampleDataset { id: string; file: string; title: string; note: string; defaults?: Row }
export interface MatingModule {
  id: string;
  order: number;
  title: string;
  description: string;
  /** Frontend flag (VITE_*); the backend /status must also report enabled. */
  frontendEnabled: boolean;
  statusPath: string;
  Panel: (props: { datasetContext: DatasetContext | null }) => ReactNode;
}

export const control = "block w-full rounded-md border bg-background p-2 mt-1 text-sm";

/** True only when the backend reports the module enabled and authentication required. */
export function useServerModule(path: string, frontendEnabled: boolean) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!frontendEnabled) return;
    const ac = new AbortController();
    fetch(API_BASE + path + "/status", { signal: ac.signal, cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(s => { if (!ac.signal.aborted) setEnabled(s?.enabled === true && s?.auth_required === true); })
      .catch(() => {});
    return () => ac.abort();
  }, [path, frontendEnabled]);
  return frontendEnabled && enabled;
}

export async function apiRequest(path: string, route: string, body: object, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to analyse a dataset.");
  const r = await fetch(API_BASE + path + route, {
    method: "POST", signal: signal ?? AbortSignal.timeout(170000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw new Error(e?.detail?.message ?? "Request failed. Please check your file and try again.");
  }
  return route.startsWith("/export/") ? r.blob() : r.json();
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const P_KEY = /^(p|p_value|p_adjusted|shapiro_p)$/;
export function fmt(v: unknown, key = ""): string {
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v !== "number") return String(v);
  if (!Number.isFinite(v)) return "NA";
  if (P_KEY.test(key)) return v < 0.001 ? (v === 0 ? "< 1e-300" : v.toExponential(2)) : v.toFixed(4);
  if (Number.isInteger(v) && Math.abs(v) < 1e7) return String(v);
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) return v.toExponential(4);
  return String(Number(v.toPrecision(6)));
}

export const label = (k: string) => k.replace(/_/g, " ").replace(/\bgca\b/gi, "GCA").replace(/\bsca\b/gi, "SCA")
  .replace(/\bci\b/g, "CI").replace(/\bse\b/g, "SE").replace(/\bdf\b/g, "df").replace(/^./, c => c.toUpperCase());

/** Sortable, paginated table of rows exactly as returned by the backend. */
export function DataTable({ rows, columns, heads }: { rows: Row[]; columns?: string[]; heads?: Record<string, string> }) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(null);
  const keys = columns ?? [...new Set(rows.flatMap(r => Object.keys(r)))].filter(k => {
    const v = rows[0]?.[k];
    return typeof v !== "object" || v === null;
  });
  const sorted = useMemo(() => {
    if (!sort) return rows;
    return [...rows].sort((a, b) => {
      const x = a[sort.k], y = b[sort.k];
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
    });
  }, [rows, sort]);
  if (!rows.length) return <p className="text-sm text-muted-foreground">None.</p>;
  const start = page * 25;
  return <div className="space-y-2">
    <div className="overflow-auto max-h-[28rem] rounded border"><table className="text-xs text-left w-full">
      <thead className="sticky top-0 bg-muted"><tr>{keys.map(k => <th key={k} className="px-2 py-1.5 whitespace-nowrap">
        <button type="button" className="font-semibold" onClick={() => setSort(s => ({ k, dir: s?.k === k && s.dir === 1 ? -1 : 1 }))}
          aria-label={"Sort by " + (heads?.[k] ?? label(k))}>{heads?.[k] ?? label(k)}{sort?.k === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""}</button>
      </th>)}</tr></thead>
      <tbody>{sorted.slice(start, start + 25).map((r, i) => <tr key={i} className={"border-b" + (r.subtotal ? " font-semibold" : "")}>
        {keys.map(k => <td key={k} className={"px-2 py-1 tabular-nums whitespace-nowrap" + (k === "source" && r.component_of ? " pl-6" : "")}
          title={typeof r[k] === "number" ? String(r[k]) : undefined}>{fmt(r[k], k)}</td>)}
      </tr>)}</tbody>
    </table></div>
    {rows.length > 25 && <div className="flex items-center gap-3 text-xs">
      <Button size="sm" variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button>
      {start + 1}–{Math.min(start + 25, rows.length)} of {rows.length}
      <Button size="sm" variant="outline" disabled={start + 25 >= rows.length} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
  </div>;
}

// ------------------------------------------------------------------ charts

/** Diverging (signed) palette centred at zero: PuOr, colour-blind friendly. */
export function divergingColor(v: number, lim: number) {
  const t = Math.max(-1, Math.min(1, lim > 0 ? v / lim : 0));
  const neg = [179, 88, 6], mid = [247, 247, 247], pos = [84, 39, 136];
  const c = t < 0 ? neg : pos, a = Math.abs(t);
  return `rgb(${mid.map((m, i) => Math.round(m + (c[i] - m) * a)).join(",")})`;
}
/** Sequential palette (viridis anchors). */
export function sequentialColor(v: number, lo: number, hi: number) {
  const s = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const t = hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : 0.5;
  const x = t * (s.length - 1), i = Math.min(Math.floor(x), s.length - 2), f = x - i;
  return `rgb(${s[i].map((c, k) => Math.round(c + (s[i + 1][k] - c) * f)).join(",")})`;
}

export function ChartFrame({ title, caption, children, fileName }: { title: string; caption?: string; children: ReactNode; fileName: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const svgText = () => {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return null;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return new XMLSerializer().serializeToString(clone);
  };
  const saveSvg = () => { const t = svgText(); if (t) downloadBlob(new Blob([t], { type: "image/svg+xml" }), fileName + ".svg"); };
  const savePng = () => {
    const t = svgText(); const svg = ref.current?.querySelector("svg");
    if (!t || !svg) return;
    const w = svg.viewBox.baseVal.width || 640, h = svg.viewBox.baseVal.height || 400, k = 3;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = w * k; c.height = h * k;
      const ctx = c.getContext("2d"); if (!ctx) return;
      ctx.fillStyle = "white"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b && downloadBlob(b, fileName + ".png"), "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(t);
  };
  return <figure className="rounded-lg border p-3 space-y-2 min-w-0">
    <figcaption className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-semibold">{title}</span>
      <span className="flex gap-2"><Button size="sm" variant="outline" onClick={savePng}>PNG</Button>
        <Button size="sm" variant="outline" onClick={saveSvg}>SVG</Button></span>
    </figcaption>
    <div ref={ref} className="overflow-auto">{children}</div>
    {caption && <p className="text-xs text-muted-foreground">{caption}</p>}
  </figure>;
}

/** Horizontal bars of signed effects with optional confidence intervals. */
export function EffectBars({ items, xLabel }: { items: { label: string; value: number; lo?: number | null; hi?: number | null; sig?: string }[]; xLabel: string }) {
  const n = items.length, rowH = 18, left = 110, w = 560, h = n * rowH + 50;
  const vals = items.flatMap(d => [d.value, d.lo ?? d.value, d.hi ?? d.value]).filter(Number.isFinite);
  const lim = Math.max(1e-12, ...vals.map(Math.abs));
  const x = (v: number) => left + ((v + lim) / (2 * lim)) * (w - left - 20);
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w }} role="img" aria-label={xLabel}>
    <line x1={x(0)} x2={x(0)} y1={10} y2={h - 35} stroke="#555" />
    {items.map((d, i) => { const y = 14 + i * rowH; return <g key={i}>
      <text x={left - 6} y={y + 9} fontSize="10" textAnchor="end">{d.label}</text>
      <rect x={Math.min(x(0), x(d.value))} y={y} width={Math.abs(x(d.value) - x(0))} height={12} fill={d.value >= 0 ? "#0072B2" : "#D55E00"} />
      {d.lo != null && d.hi != null && <line x1={x(d.lo)} x2={x(d.hi)} y1={y + 6} y2={y + 6} stroke="#111" strokeWidth={1} />}
      {d.sig && <text x={w - 14} y={y + 9} fontSize="9" textAnchor="end">{d.sig}</text>}
    </g>; })}
    {[-lim, 0, lim].map((t, i) => <text key={i} x={x(t)} y={h - 22} fontSize="9" textAnchor="middle">{fmt(t)}</text>)}
    <text x={(left + w) / 2} y={h - 6} fontSize="10" textAnchor="middle">{xLabel}</text>
  </svg>;
}

/** Matrix heatmap; null cells are hatched and labelled "NA" (never zero). */
export function Heatmap({ rows, cols, values, signed, rowTitle, colTitle }: {
  rows: string[]; cols: string[]; values: (number | null)[][]; signed: boolean; rowTitle: string; colTitle: string;
}) {
  const cw = Math.max(34, Math.min(60, 520 / Math.max(1, cols.length))), ch = 22, left = 90, top = 70;
  const w = left + cw * cols.length + 20, h = top + ch * rows.length + 30;
  const flat = values.flat().filter((v): v is number => v != null && Number.isFinite(v));
  const lim = Math.max(1e-12, ...flat.map(Math.abs)), lo = Math.min(...flat), hi = Math.max(...flat);
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w }} role="img" aria-label={rowTitle + " by " + colTitle}>
    <defs><pattern id="na-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="#bbb" strokeWidth="2" /></pattern></defs>
    <text x={left + (cw * cols.length) / 2} y={14} fontSize="10" textAnchor="middle">{colTitle}</text>
    <text x={12} y={top + (ch * rows.length) / 2} fontSize="10" transform={`rotate(-90 12 ${top + (ch * rows.length) / 2})`} textAnchor="middle">{rowTitle}</text>
    {cols.map((c, j) => <text key={c} x={left + j * cw + cw / 2} y={top - 6} fontSize="9" textAnchor="end" transform={`rotate(-45 ${left + j * cw + cw / 2} ${top - 6})`}>{c}</text>)}
    {rows.map((r, i) => <g key={r}>
      <text x={left - 4} y={top + i * ch + 14} fontSize="9" textAnchor="end">{r}</text>
      {cols.map((c, j) => { const v = values[i]?.[j]; const ok = v != null && Number.isFinite(v);
        const fill = !ok ? "url(#na-hatch)" : signed ? divergingColor(v as number, lim) : sequentialColor(v as number, lo, hi);
        const dark = ok && !signed && (v as number) < lo + 0.55 * (hi - lo);
        return <g key={c}><rect x={left + j * cw} y={top + i * ch} width={cw - 1} height={ch - 1} fill={fill}><title>{`${r} × ${c}: ${ok ? fmt(v) : "NA"}`}</title></rect>
          <text x={left + j * cw + cw / 2} y={top + i * ch + 14} fontSize="8" textAnchor="middle" fill={dark ? "white" : "black"}>{ok ? fmt(v) : "NA"}</text></g>; })}
    </g>)}
    <text x={left} y={h - 8} fontSize="9">{signed ? `Diverging scale centred at 0 (±${fmt(lim)}); hatched = not estimable or not in design` : `Sequential scale ${fmt(lo)} to ${fmt(hi)}; hatched = not in design`}</text>
  </svg>;
}

/** Scatter plot with optional reference line (y = x, y = 0 or a fitted 45° line). */
export function Scatter({ points, xLabel, yLabel, refLine }: { points: { x: number; y: number; label?: string }[]; xLabel: string; yLabel: string; refLine?: "zero" | "identity" }) {
  const w = 520, h = 340, l = 60, b = 45, t = 15, r = 15;
  const pts = points.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!pts.length) return <p className="text-sm">No values to plot.</p>;
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (refLine === "identity") { x0 = y0 = Math.min(x0, y0); x1 = y1 = Math.max(x1, y1); }
  const px = (v: number) => l + ((v - x0) / (x1 - x0 || 1)) * (w - l - r);
  const py = (v: number) => h - b - ((v - y0) / (y1 - y0 || 1)) * (h - b - t);
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" style={{ maxWidth: w }} role="img" aria-label={yLabel + " against " + xLabel}>
    <rect x={l} y={t} width={w - l - r} height={h - b - t} fill="none" stroke="#999" />
    {refLine === "zero" && y0 < 0 && y1 > 0 && <line x1={l} x2={w - r} y1={py(0)} y2={py(0)} stroke="#D55E00" strokeDasharray="4 3" />}
    {refLine === "identity" && <line x1={px(x0)} y1={py(y0)} x2={px(x1)} y2={py(y1)} stroke="#D55E00" strokeDasharray="4 3" />}
    {pts.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r={3} fill="#0072B2" fillOpacity={0.75}><title>{(p.label ? p.label + ": " : "") + fmt(p.x) + ", " + fmt(p.y)}</title></circle>)}
    {[x0, (x0 + x1) / 2, x1].map((v, i) => <text key={i} x={px(v)} y={h - b + 14} fontSize="9" textAnchor="middle">{fmt(v)}</text>)}
    {[y0, (y0 + y1) / 2, y1].map((v, i) => <text key={i} x={l - 5} y={py(v) + 3} fontSize="9" textAnchor="end">{fmt(v)}</text>)}
    <text x={(l + w) / 2} y={h - 8} fontSize="10" textAnchor="middle">{xLabel}</text>
    <text x={14} y={(t + h - b) / 2} fontSize="10" textAnchor="middle" transform={`rotate(-90 14 ${(t + h - b) / 2})`}>{yLabel}</text>
  </svg>;
}

/** Simple histogram of residuals (counts per equal-width bin). */
export function Histogram({ values, xLabel }: { values: number[]; xLabel: string }) {
  const v = values.filter(Number.isFinite);
  const k = Math.max(5, Math.min(30, Math.ceil(Math.sqrt(v.length))));
  const lo = Math.min(...v), hi = Math.max(...v), wdt = (hi - lo) / k || 1;
  const counts = Array.from({ length: k }, (_, i) => v.filter(x => (x >= lo + i * wdt && x < lo + (i + 1) * wdt) || (i === k - 1 && x === hi)).length);
  const W = 520, H = 260, l = 40, b = 40, mx = Math.max(...counts, 1);
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label={"Distribution of " + xLabel}>
    {counts.map((c, i) => <rect key={i} x={l + (i * (W - l - 10)) / k} y={H - b - (c / mx) * (H - b - 10)} width={(W - l - 10) / k - 1}
      height={(c / mx) * (H - b - 10)} fill="#56B4E9"><title>{`${fmt(lo + i * wdt)} to ${fmt(lo + (i + 1) * wdt)}: ${c}`}</title></rect>)}
    <text x={l} y={H - b + 14} fontSize="9">{fmt(lo)}</text><text x={W - 10} y={H - b + 14} fontSize="9" textAnchor="end">{fmt(hi)}</text>
    <text x={W / 2} y={H - 8} fontSize="10" textAnchor="middle">{xLabel}</text>
  </svg>;
}

// ------------------------------------------------------------ data source

/** Step 2: upload a CSV/XLSX, reuse the workspace dataset, or load a simulated example. */
export function SourcePicker({ datasetContext, examples, onSource, folder }: {
  datasetContext: DatasetContext | null; examples: ExampleDataset[]; onSource: (s: Source, example?: ExampleDataset) => void; folder: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const ext = file.name.split(".").pop()?.toLowerCase();
      if (ext !== "csv" && ext !== "xlsx") throw new Error("Choose a CSV or XLSX file.");
      if (file.size > 4 * 1024 * 1024) throw new Error("Use a file smaller than 4 MiB.");
      onSource({ name: file.name, fileType: ext, base64Content: await fileToBase64(file) });
    } catch (e) { setError(e instanceof Error ? e.message : "File could not be read."); } finally { setBusy(false); }
  }
  async function example(ex: ExampleDataset) {
    setBusy(true); setError("");
    try {
      const r = await fetch(`/samples/${folder}/${ex.file}`);
      if (!r.ok) throw new Error("Example file is unavailable.");
      const text = await r.text();
      const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(text)));
      onSource({ name: ex.file, fileType: "csv", base64Content: b64 }, ex);
    } catch (e) { setError(e instanceof Error ? e.message : "Example could not be loaded."); } finally { setBusy(false); }
  }
  return <div className="space-y-3 text-sm">
    <label className="block">Upload CSV or Excel (.xlsx)
      <input className={control} type="file" accept=".csv,.xlsx" disabled={busy} onChange={e => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
    {datasetContext && (datasetContext.fileType === "csv" || datasetContext.fileType === "xlsx") &&
      <Button variant="outline" size="sm" disabled={busy} onClick={() => onSource({ name: datasetContext.file.name, fileType: datasetContext.fileType as "csv" | "xlsx", base64Content: datasetContext.base64Content })}>
        Use workspace dataset ({datasetContext.file.name})</Button>}
    <div><p className="font-medium">Or load a simulated example</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">{examples.map(ex => <button key={ex.id} type="button" disabled={busy} onClick={() => void example(ex)}
        className="rounded-md border p-2 text-left hover:bg-muted"><span className="font-medium">{ex.id} — {ex.title}</span>
        <span className="block text-xs text-muted-foreground">{ex.note} Simulated data, not published observations.</span>
        <a className="text-xs underline" href={`/samples/${folder}/${ex.file}`} download onClick={e => e.stopPropagation()}>Download CSV</a></button>)}</div></div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </div>;
}

export function Step({ n, title, children, done }: { n: number; title: string; children: ReactNode; done?: boolean }) {
  return <section className="rounded-lg border p-4 space-y-3 min-w-0" aria-label={`Step ${n}: ${title}`}>
    <h3 className="font-semibold">Step {n} — {title}{done ? " ✓" : ""}</h3>{children}
  </section>;
}

export const ADJUST_OPTIONS = [["none", "None (unadjusted)"], ["holm", "Holm"], ["bonferroni", "Bonferroni"], ["bh", "Benjamini–Hochberg (FDR)"]] as const;

export function Notes({ items, title }: { items?: unknown; title: string }) {
  const list = Array.isArray(items) ? items.map(String) : [];
  if (!list.length) return null;
  return <div><p className="font-medium text-sm">{title}</p><ul className="list-disc pl-5 text-sm space-y-1">{list.map((x, i) => <li key={i}>{x}</li>)}</ul></div>;
}

/** Residual diagnostics drawn from the backend's fitted values and residuals. */
export function Diagnostics({ d }: { d: Row }) {
  const obs = (d.observations as Row[]) ?? [];
  return <div className="space-y-3 text-sm">
    <p>Shapiro–Wilk W {fmt(d.shapiro_w)}, p {fmt(d.shapiro_p, "p")} — {String(d.shapiro_note)} Large standardised residuals: {String(d.large_residuals)}. Leverage {fmt(d.leverage)}. {String(d.rank_check)}</p>
    {!!d.bartlett && <p>Bartlett homogeneity across environments: χ² {fmt((d.bartlett as Row).statistic)}, df {String((d.bartlett as Row).df)}, p {fmt((d.bartlett as Row).p_value, "p")}.</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      <ChartFrame title="Residuals versus fitted" fileName="residuals_vs_fitted"><Scatter refLine="zero" xLabel="Fitted value" yLabel="Residual" points={obs.map(o => ({ x: o.fitted as number, y: o.residual as number, label: String(o.entry) }))} /></ChartFrame>
      <ChartFrame title="Normal Q–Q plot" fileName="qq_plot"><Scatter refLine="identity" xLabel="Theoretical quantile" yLabel="Standardised residual" points={obs.map(o => ({ x: o.theoretical_quantile as number, y: o.standardised as number, label: String(o.entry) }))} /></ChartFrame>
      <ChartFrame title="Residual distribution" fileName="residual_histogram"><Histogram xLabel="Residual" values={obs.map(o => o.residual as number)} /></ChartFrame>
    </div>
    <p className="text-xs text-muted-foreground">Outliers are flagged, never removed automatically. Investigate field records before excluding any plot.</p>
    <DataTable rows={obs} columns={["index", "environment", "replication", "entry", "observed", "fitted", "residual", "standardised"]} /></div>;
}
