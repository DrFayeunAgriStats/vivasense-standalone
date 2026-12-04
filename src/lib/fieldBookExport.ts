/**
 * Digital Field Book export (Sprint 4.3).
 *
 * Turns a Field Layout Generator response (its `fieldbook` rows) into a clean,
 * printable Excel workbook for field data collection. Design-aware: maps each
 * design's fieldbook shape (CRD/RCBD/factorial/split-plot/…) onto a consistent
 * column set, appends empty trait columns plus a Remarks column, and keeps the
 * header row first so the completed sheet re-uploads into VivaSense unmodified.
 *
 * Reuses the existing `xlsx` (SheetJS) dependency — no new infrastructure.
 */
import * as XLSX from "xlsx";

/** One row from a field-layout response `fieldbook` array. */
export type FieldbookRow = Record<string, unknown>;

export interface FieldBookOptions {
  /** Design id, e.g. "rcbd", "crd", "factorial_rcbd", "split_plot". */
  design: string;
  /** Custom factor-A / factor-B names for factorial designs (fallbacks used otherwise). */
  factorAName?: string;
  factorBName?: string;
  /** Empty trait columns to include for data entry (headers only, no values). */
  traitColumns: string[];
}

function str(v: unknown): string | number {
  if (v == null) return "";
  if (typeof v === "number") return v;
  return String(v);
}

/** Human treatment label across designs (single treatment, factorial combo, or nested main/sub). */
function treatmentLabel(row: FieldbookRow): string {
  if (row.treatment != null) return String(row.treatment);
  if (row.treatment_combination != null) return String(row.treatment_combination);
  const parts = [row.main_treatment, row.sub_treatment, row.sub_sub_treatment]
    .filter((x) => x != null)
    .map(String);
  return parts.join(" / ");
}

type FieldColumn = { header: string; key: (row: FieldbookRow) => unknown };

/** Keep only design-relevant identifiers; do not synthesize a genotype column. */
function designColumns(rows: FieldbookRow[], opts: FieldBookOptions): FieldColumn[] {
  const d = opts.design;
  const field = (header: string, key: string): FieldColumn => ({ header, key: (r) => r[key] });
  const cols: FieldColumn[] = [field("Plot Number", "plot_id")];
  const has = (key: string) => rows.some((r) => r[key] != null);
  const rcbd = ["rcbd", "factorial_rcbd", "factorial", "split_plot", "split_plot_rcbd", "split_split"].includes(d);
  const factorial = ["factorial", "factorial_crd", "factorial_rcbd"].includes(d);
  const split = ["split_plot", "split_plot_rcbd", "split_split"].includes(d);

  if (rcbd) {
    cols.push({ header: "Block", key: (r) => r.block ?? r.rep });
  } else {
    if (has("rep")) cols.push(field("Replication", "rep"));
    if (has("block")) cols.push(field("Block", "block"));
  }
  if (has("row")) cols.push(field("Row", "row"));
  if (has("column")) cols.push(field("Column", "column"));

  if (factorial) {
    cols.push(
      field(opts.factorAName?.trim() || "Factor A", "factor_a_level"),
      field(opts.factorBName?.trim() || "Factor B", "factor_b_level"),
      { header: "Treatment Combination", key: treatmentLabel },
    );
  } else if (split) {
    cols.push(
      field("Main Plot ID", "main_plot"),
      field("Main Plot Factor", "main_treatment"),
      field("Subplot ID", "sub_plot"),
      field("Subplot Factor", "sub_treatment"),
    );
    if (d === "split_split") {
      cols.push(field("Sub-Subplot ID", "sub_sub_plot"), field("Sub-Subplot Factor", "sub_sub_treatment"));
    }
  } else {
    cols.push({ header: "Treatment", key: treatmentLabel });
  }
  return cols;
}

/** Build the field book (row 0 = headers), preserving plot order and labels. */
export function buildFieldBookAoa(
  fieldbook: FieldbookRow[],
  opts: FieldBookOptions,
): (string | number)[][] {
  const columns = designColumns(fieldbook, opts);
  const traits = opts.traitColumns.map((t) => t.trim()).filter(Boolean);
  const headers = [...columns.map((c) => c.header), ...traits, "Remarks"];
  const rows = fieldbook.map((row) => [
    ...columns.map((c) => str(c.key(row))),
    ...traits.map(() => ""),
    "",
  ]);
  return [headers, ...rows];
}

/** Machine-readable CSV: retain backend keys except provably redundant aliases. */
export function fieldLayoutCsvColumns(rows: FieldbookRow[], design: string): string[] {
  if (!rows.length) return [];
  const same = (a: string, b: string) => rows.every((r) => r[a] != null && r[b] != null && String(r[a]) === String(r[b]));
  const duplicateRep = ["rcbd", "factorial_rcbd", "factorial"].includes(design) && same("rep", "block");
  return Object.keys(rows[0]).filter((key) =>
    !(key === "rep" && duplicateRep) &&
    !(key === "genotype" && same("genotype", "treatment"))
  );
}

/** Column widths for a clean, printable sheet. */
function columnWidths(headers: string[]): { wch: number }[] {
  return headers.map((h) => {
    if (h.startsWith("Treatment") || h.startsWith("Factor") || h.includes("Factor")) return { wch: 16 };
    if (h === "Remarks") return { wch: 28 };
    if (["Plot Number", "Replication", "Block", "Row", "Column"].includes(h)) return { wch: 12 };
    return { wch: 14 }; // trait columns
  });
}

/**
 * Build and download the Excel field book. The single "Field Book" sheet has the
 * column headers in row 1 (nothing above), so once trait values are entered the
 * file uploads to VivaSense without any structural change.
 */
export function downloadFieldBook(
  fieldbook: FieldbookRow[],
  opts: FieldBookOptions,
  filename: string,
): void {
  const aoa = buildFieldBookAoa(fieldbook, opts);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = columnWidths(aoa[0] as string[]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Field Book");
  XLSX.writeFile(wb, filename);
}
