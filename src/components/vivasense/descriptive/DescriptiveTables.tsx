/**
 * Descriptive Statistics v1.0 — result tables added in the Phase IV audit remediation.
 * Presentation only: every number is taken from the authoritative backend payload.
 */
import { ArrowDown, ArrowUp } from "lucide-react";
import { show, type Crosstab, type DescriptiveResult } from "@/lib/descriptiveStatistics";

export type PctView = "row" | "column" | "overall";
const PCT_LABEL: Record<PctView, string> = { row: "Row %", column: "Column %", overall: "Overall %" };

/** UI-01: counts with row, column or overall percentages (the denominator is stated for each). */
export function CrosstabTable({ c, view }: { c: Crosstab; view: PctView }) {
  const pct = view === "row" ? c.row_percent : view === "column" ? c.column_percent : c.total_percent;
  const gt = c.grand_total;
  // margins: row % of a row total is 100; column % of the column-total row is 100; overall % margins are shares of n
  const rowMargin = (i: number) => view === "row" ? (c.row_totals[i] ? 100 : null) : gt ? (100 * c.row_totals[i]) / gt : null;
  const colMargin = (j: number) => view === "column" ? (c.column_totals[j] ? 100 : null) : gt ? (100 * c.column_totals[j]) / gt : null;
  const denominator = view === "row" ? c.denominators.row_percent : view === "column" ? c.denominators.column_percent : c.denominators.total_percent;
  return (
    <div className="relative overflow-x-auto rounded-md border border-border">
      <table className="w-full min-w-max text-sm" data-testid={`crosstab-${view}`}>
        <caption className="px-3 py-2 text-left text-sm font-medium">
          {c.row_variable} (rows) × {c.column_variable} (columns): counts, with {PCT_LABEL[view]} in brackets
          <span className="block text-xs font-normal text-muted-foreground">{PCT_LABEL[view]} denominator: {denominator}</span>
        </caption>
        <thead className="bg-muted/60"><tr><th scope="col" className="px-3 py-2 text-left">{c.row_variable}</th>
          {c.column_levels.map((l) => <th key={l} scope="col" className="px-3 py-2 text-right">{l}</th>)}<th scope="col" className="px-3 py-2 text-right">Total</th></tr></thead>
        <tbody>
          {c.row_levels.map((rl, i) => (
            <tr key={rl} className="border-t border-border"><th scope="row" className="px-3 py-2 text-left font-normal">{rl}</th>
              {c.counts[i].map((n, j) => (
                <td key={j} className="px-3 py-2 text-right tabular-nums">{n} <span className="text-xs text-muted-foreground">({show(pct[i][j], 1)}%)</span></td>
              ))}
              <td className="px-3 py-2 text-right font-medium tabular-nums">{c.row_totals[i]} <span className="text-xs font-normal text-muted-foreground">({show(rowMargin(i), 1)}%)</span></td></tr>
          ))}
          <tr className="border-t border-border bg-muted/30"><th scope="row" className="px-3 py-2 text-left">Total</th>
            {c.column_totals.map((n, j) => <td key={j} className="px-3 py-2 text-right font-medium tabular-nums">{n} <span className="text-xs font-normal text-muted-foreground">({show(colMargin(j), 1)}%)</span></td>)}
            <td className="px-3 py-2 text-right font-semibold tabular-nums">{gt} <span className="text-xs font-normal text-muted-foreground">({gt ? "100.0" : "—"}%)</span></td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** UI-02: requested percentiles for every group. */
export function GroupedPercentiles({ result, decimals }: { result: DescriptiveResult; decimals: number }) {
  const g = result.numeric.grouped;
  const ps = result.options.percentiles ?? [];
  if (!g || !ps.length) return null;
  return (
    <div className="relative overflow-x-auto rounded-md border border-border">
      <table className="w-full min-w-max text-sm" data-testid="descriptive-grouped-percentiles">
        <caption className="px-3 py-2 text-left text-sm font-medium">Percentiles by group (type 7)</caption>
        <thead className="bg-muted/60"><tr>
          <th scope="col" className="px-3 py-2 text-left">Group</th><th scope="col" className="px-3 py-2 text-left">Variable</th>
          <th scope="col" className="px-3 py-2 text-right">n valid</th>
          {ps.map((p) => <th key={p} scope="col" className="px-3 py-2 text-right">P{p}</th>)}
        </tr></thead>
        <tbody>
          {g.groups.flatMap((grp) => grp.summaries.map((s) => (
            <tr key={`${grp.label}-${s.variable}`} className="border-t border-border">
              <th scope="row" className="px-3 py-2 text-left font-normal">{grp.label}</th>
              <td className="px-3 py-2">{s.variable}{s.unit ? ` (${s.unit})` : ""}</td>
              <td className="px-3 py-2 text-right tabular-nums">{s.counts.n_valid}</td>
              {ps.map((p) => {
                const q = s.percentiles.find((x) => x.p === p);
                return <td key={p} className="px-3 py-2 text-right tabular-nums" title={q?.reason?.message}>{show(q?.value ?? null, decimals)}</td>;
              })}
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * UI-05: declare an explicit level order (and whether the scale is ordered) for a categorical variable.
 * Levels come from the server preview; every observed level must be listed, so levels can only be reordered.
 */
export function LevelOrderEditor({ name, levels, order, ordered, onChange }: {
  name: string; levels: string[] | null | undefined; order: string[] | null; ordered: boolean;
  onChange: (order: string[] | null, ordered: boolean) => void;
}) {
  if (!levels) {
    return <p className="text-xs text-muted-foreground">More than 200 distinct labels: an order cannot be declared here.</p>;
  }
  const current = order ?? levels;
  const move = (i: number, d: -1 | 1) => {
    const next = [...current];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next, ordered);
  };
  return (
    <details className="text-xs" data-testid={`level-order-${name}`}>
      <summary className="cursor-pointer underline">{order ? (ordered ? "Ordered scale (declared)" : "Order declared") : "Set level order"}</summary>
      <div className="mt-2 space-y-2 rounded-md border border-border p-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4" checked={ordered} aria-label={`${name} is an ordered scale`}
            onChange={(e) => onChange(current, e.target.checked)} />
          Ordered scale (for example Low &lt; Medium &lt; High): adds cumulative frequencies
        </label>
        <ol className="space-y-1" aria-label={`Level order of ${name}`}>
          {current.map((lv, i) => (
            <li key={lv} className="flex items-center gap-1">
              <span className="w-5 text-right text-muted-foreground">{i + 1}.</span>
              <span className="flex-1 truncate">{lv}</span>
              <button type="button" className="rounded p-1 hover:bg-muted disabled:opacity-30" disabled={i === 0}
                aria-label={`Move ${lv} up`} onClick={() => move(i, -1)}><ArrowUp className="h-3 w-3" /></button>
              <button type="button" className="rounded p-1 hover:bg-muted disabled:opacity-30" disabled={i === current.length - 1}
                aria-label={`Move ${lv} down`} onClick={() => move(i, 1)}><ArrowDown className="h-3 w-3" /></button>
            </li>
          ))}
        </ol>
        <div className="flex gap-3">
          {!order && <button type="button" className="underline" onClick={() => onChange([...levels], ordered)}>Use this order</button>}
          {order && <button type="button" className="underline" onClick={() => onChange(null, false)}>Clear declared order</button>}
        </div>
        <p className="text-muted-foreground">A declared order is used for this variable’s frequency table, cross-tabulations and group order.</p>
      </div>
    </details>
  );
}
