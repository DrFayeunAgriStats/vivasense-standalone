/**
 * Descriptive Statistics v1.0 charts. Every mark is drawn from the authoritative
 * backend payload (bin counts, quartiles, fences, density grid, Q–Q points,
 * frequencies, confidence limits); the only arithmetic here is pixel geometry.
 * Accessible: role="img" + aria-label summary, <title> hover text per mark,
 * labelled axes with units, and the same numbers available in tables.
 */
import type { Boxplot, Histogram } from "@/lib/descriptiveStatistics";
import { show } from "@/lib/descriptiveStatistics";
import { describeBox, outlierCount } from "./descriptiveChartText";

const TEAL = "#1b7872";
const ACCENT = "#b65c22";
const GRID = "#e5e7eb";
const INK = "#374151";
const W = 640;

function ticks(lo: number, hi: number, n = 5): number[] {
  if (!(hi > lo)) return [lo];
  const step0 = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

function fmtTick(v: number): string {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) return v.toExponential(1);
  return String(Number(v.toPrecision(6)));
}

function scale(d0: number, d1: number, r0: number, r1: number) {
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

interface FrameProps { title: string; summary: string; xLabel: string; yLabel?: string; height?: number; children: React.ReactNode; note?: string }

function Frame({ title, summary, xLabel, yLabel, height = 260, children, note }: FrameProps) {
  return (
    <figure className="space-y-1">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label={summary}>
        {children}
        <text x={W / 2} y={height - 4} textAnchor="middle" fontSize="12" fill={INK}>{xLabel}</text>
        {yLabel && <text transform={`translate(12 ${(height - 30) / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fill={INK}>{yLabel}</text>}
      </svg>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </figure>
  );
}

const M = { l: 56, r: 16, t: 12, b: 44 };

function XAxis({ x, lo, hi, y }: { x: (v: number) => number; lo: number; hi: number; y: number }) {
  return (
    <g>
      <line x1={M.l} x2={W - M.r} y1={y} y2={y} stroke="#9ca3af" />
      {ticks(lo, hi).map((t) => (
        <g key={t}><line x1={x(t)} x2={x(t)} y1={y} y2={y + 4} stroke="#9ca3af" />
          <text x={x(t)} y={y + 16} textAnchor="middle" fontSize="11" fill={INK}>{fmtTick(t)}</text></g>
      ))}
    </g>
  );
}

function YAxis({ y, lo, hi, h }: { y: (v: number) => number; lo: number; hi: number; h: number }) {
  return (
    <g>
      {ticks(lo, hi, 4).map((t) => (
        <g key={t}><line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} stroke={GRID} />
          <text x={M.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={INK}>{fmtTick(t)}</text></g>
      ))}
      <line x1={M.l} x2={M.l} y1={M.t} y2={h - M.b} stroke="#9ca3af" />
    </g>
  );
}

export function HistogramChart({ hist, variable, unit }: { hist: Histogram; variable: string; unit?: string | null }) {
  const h = 260;
  const lo = hist.edges[0], hi = hist.edges[hist.edges.length - 1];
  const single = hist.counts.length === 1 && lo === hi;
  const xlo = single ? lo - 1 : lo, xhi = single ? hi + 1 : hi;
  const maxC = Math.max(...hist.counts, 1);
  const x = scale(xlo, xhi, M.l, W - M.r);
  const y = scale(0, maxC, h - M.b, M.t);
  const label = `${variable}${unit ? ` (${unit})` : ""}`;
  return (
    <Frame title={`Histogram of ${variable}`} xLabel={label} yLabel="Count" height={h}
      summary={`Histogram of ${variable} with ${hist.counts.length} bins; counts ${hist.counts.join(", ")}.`}
      note={single ? "All valid values are identical; a single bar is shown." : "Bins by Sturges' rule: ⌈log₂ n⌉ + 1 equal-width bins; each bin includes its left edge, the last bin both edges."}>
      <YAxis y={y} lo={0} hi={maxC} h={h} />
      {hist.counts.map((c, i) => {
        const x0 = single ? x(lo) - 20 : x(hist.edges[i]) + 1;
        const x1 = single ? x(lo) + 20 : x(hist.edges[i + 1]) - 1;
        return (
          <rect key={i} x={x0} y={y(c)} width={Math.max(1, x1 - x0)} height={h - M.b - y(c)} fill={TEAL} rx={2}>
            <title>{single ? `${show(lo, 4)}: ${c}` : `${show(hist.edges[i], 4)} to ${show(hist.edges[i + 1], 4)}: ${c} value(s)`}</title>
          </rect>
        );
      })}
      <XAxis x={x} lo={xlo} hi={xhi} y={h - M.b} />
    </Frame>
  );
}

export function DensityChart({ x: xs, y: ys, variable, unit, bandwidth }: { x: number[]; y: number[]; variable: string; unit?: string | null; bandwidth: number }) {
  const h = 240;
  const x = scale(xs[0], xs[xs.length - 1], M.l, W - M.r);
  const maxY = Math.max(...ys);
  const y = scale(0, maxY, h - M.b, M.t);
  const d = xs.map((v, i) => `${i ? "L" : "M"}${x(v).toFixed(1)},${y(ys[i]).toFixed(1)}`).join("");
  return (
    <Frame title={`Kernel density of ${variable}`} xLabel={`${variable}${unit ? ` (${unit})` : ""}`} yLabel="Density" height={h}
      summary={`Gaussian kernel density estimate of ${variable}, bandwidth ${show(bandwidth, 4)}.`}
      note={`Gaussian kernel, bandwidth ${show(bandwidth, 4)} (0.9 × min(SD, IQR/1.34) × n^−1/5). A smoothed description of the observed values, not a fitted model.`}>
      <YAxis y={y} lo={0} hi={maxY} h={h} />
      <path d={d} fill="none" stroke={TEAL} strokeWidth={2} />
      <XAxis x={x} lo={xs[0]} hi={xs[xs.length - 1]} y={h - M.b} />
    </Frame>
  );
}

export function QQChart({ theoretical, sample, slope, intercept, variable, unit }:
  { theoretical: number[]; sample: number[]; slope: number | null; intercept: number | null; variable: string; unit?: string | null }) {
  const h = 280;
  const tlo = theoretical[0], thi = theoretical[theoretical.length - 1];
  const slo = sample[0], shi = sample[sample.length - 1];
  const pad = (shi - slo) * 0.05 || 1;
  const x = scale(tlo, thi, M.l, W - M.r);
  const y = scale(slo - pad, shi + pad, h - M.b, M.t);
  return (
    <Frame title={`Normal Q–Q plot of ${variable} (raw values)`} xLabel="Theoretical normal quantile" yLabel={`${variable}${unit ? ` (${unit})` : ""}`} height={h}
      summary={`Normal Q–Q plot of ${sample.length} raw values of ${variable}.`}
      note="Points near the line are consistent with a normal shape for the raw values. This is not a residual diagnostic; model assumptions concern residuals.">
      <YAxis y={y} lo={slo - pad} hi={shi + pad} h={h} />
      {slope !== null && intercept !== null && (
        <line x1={x(tlo)} y1={y(intercept + slope * tlo)} x2={x(thi)} y2={y(intercept + slope * thi)} stroke={ACCENT} strokeWidth={2} strokeDasharray="6 4" />
      )}
      {sample.map((v, i) => (
        <circle key={i} cx={x(theoretical[i])} cy={y(v)} r={sample.length > 300 ? 2 : 4} fill={TEAL} fillOpacity={0.8}>
          <title>{`theoretical ${show(theoretical[i], 3)}, observed ${show(v, 4)}`}</title>
        </circle>
      ))}
      <XAxis x={x} lo={tlo} hi={thi} y={h - M.b} />
    </Frame>
  );
}

export function BoxplotChart({ boxes, variable, unit, title }:
  { boxes: { label: string; n: number; box: Boxplot }[]; variable: string; unit?: string | null; title?: string }) {
  const row = 46;
  const h = M.t + boxes.length * row + M.b;
  const left = Math.min(240, 24 + Math.max(...boxes.map((b) => `${b.label} (n=${b.n})`.length)) * 6.6);
  const all = boxes.flatMap((b) => [b.box.whisker_low ?? b.box.q1, b.box.whisker_high ?? b.box.q3, ...b.box.outlier_values]);
  const lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo) * 0.05 || 1;
  const x = scale(lo - pad, hi + pad, left, W - M.r);
  return (
    <figure className="space-y-1">
      <figcaption className="text-sm font-medium">{title ?? `Boxplot of ${variable}`}</figcaption>
      <svg viewBox={`0 0 ${W} ${h}`} className="h-auto w-full" role="img"
        aria-label={`Boxplot of ${variable}${boxes.length > 1 ? ` for ${boxes.length} groups` : ""}. ${boxes.map((b) => describeBox(b.label, b.box)).join("; ")}.`}>
        {ticks(lo - pad, hi + pad).map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={M.t} y2={h - M.b} stroke={GRID} />)}
        {boxes.map((b, i) => {
          const cy = M.t + i * row + row / 2;
          const bx = b.box;
          // With interpolated (type 7) quartiles and a flagged value, the most extreme retained value can lie
          // inside the box; a whisker is then not drawn rather than drawn through the box.
          const wl = bx.whisker_low !== null && bx.whisker_low < bx.q1 ? bx.whisker_low : null;
          const wh = bx.whisker_high !== null && bx.whisker_high > bx.q3 ? bx.whisker_high : null;
          return (
            <g key={b.label}>
              <text x={left - 8} y={cy + 4} textAnchor="end" fontSize="11" fill={INK}>{b.label} (n={b.n})</text>
              {wl !== null && <line x1={x(wl)} x2={x(bx.q1)} y1={cy} y2={cy} stroke={INK} />}
              {wh !== null && <line x1={x(bx.q3)} x2={x(wh)} y1={cy} y2={cy} stroke={INK} />}
              {wl !== null && <line x1={x(wl)} x2={x(wl)} y1={cy - 7} y2={cy + 7} stroke={INK} />}
              {wh !== null && <line x1={x(wh)} x2={x(wh)} y1={cy - 7} y2={cy + 7} stroke={INK} />}
              <rect x={x(bx.q1)} y={cy - 13} width={Math.max(1, x(bx.q3) - x(bx.q1))} height={26} fill={TEAL} fillOpacity={0.18} stroke={TEAL} strokeWidth={1.5} rx={2}>
                <title>{`${b.label}: Q1 ${show(bx.q1, 4)}, median ${show(bx.median, 4)}, Q3 ${show(bx.q3, 4)}; whiskers ${show(bx.whisker_low, 4)} to ${show(bx.whisker_high, 4)}`}</title>
              </rect>
              <line x1={x(bx.median)} x2={x(bx.median)} y1={cy - 13} y2={cy + 13} stroke={ACCENT} strokeWidth={2.5} />
              {bx.outlier_values.map((v, k) => (
                <circle key={k} cx={x(v)} cy={cy} r={4} fill="#fff" stroke={ACCENT} strokeWidth={2}><title>{`Flagged value ${show(v, 4)} (outside ${show(bx.lower_fence, 4)} to ${show(bx.upper_fence, 4)})`}</title></circle>
              ))}
            </g>
          );
        })}
        <g>
          <line x1={left} x2={W - M.r} y1={h - M.b} y2={h - M.b} stroke="#9ca3af" />
          {ticks(lo - pad, hi + pad).map((t) => <text key={t} x={x(t)} y={h - M.b + 16} textAnchor="middle" fontSize="11" fill={INK}>{fmtTick(t)}</text>)}
          <text x={(left + W) / 2} y={h - 4} textAnchor="middle" fontSize="12" fill={INK}>{`${variable}${unit ? ` (${unit})` : ""}`}</text>
        </g>
      </svg>
      {boxes.some((b) => b.box.outlier_values_truncated) && (
        <p className="text-xs font-medium text-amber-900" data-testid="boxplot-truncation">
          {boxes.filter((b) => b.box.outlier_values_truncated).map((b) =>
            `${b.label}: ${b.box.outlier_values.length} of ${outlierCount(b.box)} values outside the fences are drawn (the most extreme on each side).`).join(" ")}
          {" "}All of them are counted in the tables and retained in every statistic.
        </p>
      )}
      <p className="text-xs text-muted-foreground">Box: type 7 quartiles; orange line: median; whiskers: most extreme values within 1.5 × IQR (omitted when that value lies inside the box); open circles: flagged values (retained).</p>
    </figure>
  );
}

export function MeanCIChart({ points, variable, unit, level }:
  { points: { label: string; n: number; mean: number; lower: number; upper: number }[]; variable: string; unit?: string | null; level: number }) {
  const row = 40;
  const h = M.t + points.length * row + M.b;
  const left = Math.min(240, 24 + Math.max(...points.map((p) => `${p.label} (n=${p.n})`.length)) * 6.6);
  const lo = Math.min(...points.map((p) => p.lower)), hi = Math.max(...points.map((p) => p.upper));
  const pad = (hi - lo) * 0.05 || 1;
  const x = scale(lo - pad, hi + pad, left, W - M.r);
  return (
    <figure className="space-y-1">
      <figcaption className="text-sm font-medium">{`Mean and ${Math.round(level * 100)}% confidence interval of ${variable}`}</figcaption>
      <svg viewBox={`0 0 ${W} ${h}`} className="h-auto w-full" role="img"
        aria-label={`Group means of ${variable} with ${Math.round(level * 100)}% t intervals: ${points.map((p) => `${p.label} ${show(p.mean, 3)} (${show(p.lower, 3)} to ${show(p.upper, 3)})`).join("; ")}.`}>
        {ticks(lo - pad, hi + pad).map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={M.t} y2={h - M.b} stroke={GRID} />)}
        {points.map((p, i) => {
          const cy = M.t + i * row + row / 2;
          return (
            <g key={p.label}>
              <text x={left - 8} y={cy + 4} textAnchor="end" fontSize="11" fill={INK}>{p.label} (n={p.n})</text>
              <line x1={x(p.lower)} x2={x(p.upper)} y1={cy} y2={cy} stroke={TEAL} strokeWidth={2} />
              <line x1={x(p.lower)} x2={x(p.lower)} y1={cy - 6} y2={cy + 6} stroke={TEAL} strokeWidth={2} />
              <line x1={x(p.upper)} x2={x(p.upper)} y1={cy - 6} y2={cy + 6} stroke={TEAL} strokeWidth={2} />
              <circle cx={x(p.mean)} cy={cy} r={5} fill={ACCENT}><title>{`${p.label}: mean ${show(p.mean, 4)}, CI ${show(p.lower, 4)} to ${show(p.upper, 4)}`}</title></circle>
            </g>
          );
        })}
        <line x1={left} x2={W - M.r} y1={h - M.b} y2={h - M.b} stroke="#9ca3af" />
        {ticks(lo - pad, hi + pad).map((t) => <text key={t} x={x(t)} y={h - M.b + 16} textAnchor="middle" fontSize="11" fill={INK}>{fmtTick(t)}</text>)}
        <text x={(left + W) / 2} y={h - 4} textAnchor="middle" fontSize="12" fill={INK}>{`${variable}${unit ? ` (${unit})` : ""}`}</text>
      </svg>
      <p className="text-xs text-muted-foreground">Groups are not connected: they are unordered categories. Intervals assume independent observational units; overlapping or non-overlapping intervals are not a significance test.</p>
    </figure>
  );
}

export function FrequencyBars({ variable, levels, nValid }: { variable: string; levels: { level: string; count: number; percent_valid: number | null }[]; nValid: number }) {
  const row = 30;
  const h = M.t + levels.length * row + M.b;
  const left = Math.min(200, 24 + Math.max(...levels.map((l) => l.level.length), 4) * 7);
  const maxC = Math.max(...levels.map((l) => l.count), 1);
  const x = scale(0, maxC, left, W - M.r - 60);
  return (
    <figure className="space-y-1">
      <figcaption className="text-sm font-medium">{`Frequencies of ${variable}`}</figcaption>
      <svg viewBox={`0 0 ${W} ${h}`} className="h-auto w-full" role="img"
        aria-label={`Bar chart of ${variable}: ${levels.map((l) => `${l.level} ${l.count}`).join(", ")}; ${nValid} non-missing.`}>
        {levels.map((l, i) => {
          const cy = M.t + i * row;
          return (
            <g key={l.level}>
              <text x={left - 8} y={cy + row / 2 + 4} textAnchor="end" fontSize="11" fill={INK}>{l.level}</text>
              <rect x={left} y={cy + 4} width={Math.max(0, x(l.count) - left)} height={row - 8} fill={TEAL} rx={2}>
                <title>{`${l.level}: ${l.count} (${show(l.percent_valid, 1)}% of non-missing)`}</title>
              </rect>
              <text x={x(l.count) + 6} y={cy + row / 2 + 4} fontSize="11" fill={INK}>{`${l.count} (${show(l.percent_valid, 1)}%)`}</text>
            </g>
          );
        })}
        <line x1={left} x2={left} y1={M.t} y2={h - M.b} stroke="#9ca3af" />
        <text x={(left + W) / 2} y={h - 8} textAnchor="middle" fontSize="12" fill={INK}>{`Count (percent of ${nValid} non-missing)`}</text>
      </svg>
    </figure>
  );
}
