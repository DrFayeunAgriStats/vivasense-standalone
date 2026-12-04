import { describe, expect, it } from "vitest";
import { buildFieldBookAoa, fieldLayoutCsvColumns } from "./fieldBookExport";

describe("design-specific field book columns", () => {
  it("exports RCBD treatment once and uses Block instead of duplicate Replication", () => {
    const rows = [{ plot_id: 1, rep: 1, block: 1, row: 1, column: 1, treatment: "T3" }];
    expect(buildFieldBookAoa(rows, { design: "rcbd", traitColumns: ["Yield"] })).toEqual([
      ["Plot Number", "Block", "Row", "Column", "Treatment", "Yield", "Remarks"],
      [1, 1, 1, 1, "T3", "", ""],
    ]);
  });
  it("keeps CRD replication labels but does not invent blocks", () => {
    const result = buildFieldBookAoa([{ plot_id: 1, rep: 2, row: 1, column: 1, treatment: "NPK" }], { design: "crd", traitColumns: [] });
    expect(result).toEqual([["Plot Number", "Replication", "Row", "Column", "Treatment", "Remarks"], [1, 2, 1, 1, "NPK", ""]]);
  });
  it("retains both replicate and incomplete block for lattice designs", () => {
    for (const design of ["lattice", "alpha_lattice"]) {
      expect(buildFieldBookAoa([{ plot_id: 4, rep: 2, block: 1, treatment: "T4" }], { design, traitColumns: [] })).toEqual([
        ["Plot Number", "Replication", "Block", "Treatment", "Remarks"], [4, 2, 1, "T4", ""],
      ]);
    }
  });
  it("keeps Latin square row and column effects, not nonexistent replication", () => {
    expect(buildFieldBookAoa([{ plot_id: 4, row: 2, column: 1, treatment: "B" }], { design: "latin_square", traitColumns: [] })).toEqual([
      ["Plot Number", "Row", "Column", "Treatment", "Remarks"], [4, 2, 1, "B", ""],
    ]);
  });
  it("uses custom factorial factor names including explicitly specified Genotype", () => {
    expect(buildFieldBookAoa([{ plot_id: 1, rep: 2, block: 2, factor_a_level: "G1", factor_b_level: "N0", treatment_combination: "G1 × N0" }], { design: "factorial_rcbd", factorAName: "Genotype", factorBName: "Nitrogen", traitColumns: [] })).toEqual([
      ["Plot Number", "Block", "Genotype", "Nitrogen", "Treatment Combination", "Remarks"], [1, 2, "G1", "N0", "G1 × N0", ""],
    ]);
  });
  it("preserves the whole-plot and subplot identifiers for split plots", () => {
    expect(buildFieldBookAoa([{ plot_id: 4, rep: 2, main_plot: 1, main_treatment: "Irrigated", sub_plot: 2, sub_treatment: "N0" }], { design: "split_plot", traitColumns: [] })).toEqual([
      ["Plot Number", "Block", "Main Plot ID", "Main Plot Factor", "Subplot ID", "Subplot Factor", "Remarks"], [4, 2, 1, "Irrigated", 2, "N0", ""],
    ]);
  });
  it("preserves nested split-split plot identifiers", () => {
    const result = buildFieldBookAoa([{ plot_id: 1, rep: 1, main_plot: 1, main_treatment: "A", sub_plot: 2, sub_treatment: "B", sub_sub_plot: 3, sub_sub_treatment: "C" }], { design: "split_split", traitColumns: [] });
    expect(result).toEqual([["Plot Number", "Block", "Main Plot ID", "Main Plot Factor", "Subplot ID", "Subplot Factor", "Sub-Subplot ID", "Sub-Subplot Factor", "Remarks"], [1, 1, 1, "A", 2, "B", 3, "C", ""]]);
  });
});

describe("layout CSV columns", () => {
  it("drops duplicate RCBD replication and genotype aliases only", () => {
    const rows = [{ plot_id: 1, rep: 1, block: 1, treatment: "T3", genotype: "T3" }];
    expect(fieldLayoutCsvColumns(rows, "rcbd")).toEqual(["plot_id", "block", "treatment"]);
  });
  it("retains genuine incomplete block identifiers and distinct factor data", () => {
    const rows = [{ plot_id: 1, rep: 2, block: 1, treatment: "T3", genotype: "G1" }];
    expect(fieldLayoutCsvColumns(rows, "alpha_lattice")).toEqual(["plot_id", "rep", "block", "treatment", "genotype"]);
  });
});
