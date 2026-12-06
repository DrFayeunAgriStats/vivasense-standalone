/** Text alternatives for Descriptive Statistics charts (UI-03). Presentation only. */
import { show, type Boxplot } from "@/lib/descriptiveStatistics";

/** UI-03: true number of values outside the fences (the drawn points may be capped by the server). */
export function outlierCount(box: Boxplot): number {
  return box.n_outliers ?? box.outlier_values.length;
}

/** UI-03: accurate text alternative for one box, including the true outlier count and any capping. */
export function describeBox(label: string, box: Boxplot): string {
  const n = outlierCount(box);
  const sides = box.n_outliers_below !== undefined && box.n_outliers_above !== undefined && n > 0
    ? ` (${box.n_outliers_below} below, ${box.n_outliers_above} above)` : "";
  const capped = box.outlier_values_truncated ? `; ${box.outlier_values.length} of them are drawn (the most extreme on each side)` : "";
  return `${label}: median ${show(box.median, 3)}, quartiles ${show(box.q1, 3)} to ${show(box.q3, 3)}, `
    + `${n} value${n === 1 ? "" : "s"} outside the 1.5 × IQR fences${sides}${capped}`;
}
