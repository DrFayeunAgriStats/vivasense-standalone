import type { GmaMapping, GmaMode, GmaUncertainty } from "./gmaTypes";

const find = (cols: string[], re: RegExp) => cols.find((c) => re.test(c.trim())) ?? null;

/** Proposes a column mapping for the user to confirm. It never chooses the
 * uncertainty TYPE: the user must declare whether a column holds a variance,
 * SD, SE or variance of the mean. */
export function suggestMapping(columns: string[]): {
  mode: GmaMode; mapping: GmaMapping; traits: string[]; uncertainty: GmaUncertainty | null;
} {
  const generation = find(columns, /^(generation|gen|population|pop)$/i) ?? "";
  const mean = find(columns, /^(mean|average|gen(eration)?_?mean)$/i);
  const trait = find(columns, /^(trait|variable|character)$/i);
  const summary = !!mean && !!trait;
  const mapping: GmaMapping = {
    generation,
    cross: find(columns, /^(cross|family|cross_?id)$/i),
    environment: find(columns, /^(env|environment|location|site|season)$/i),
  };
  if (summary) {
    Object.assign(mapping, {
      trait, mean,
      n: find(columns, /^(n|count|sample_?size|plants)$/i),
      uncertainty: find(columns, /^(variance|var|sd|std|s\.?d\.?|se|s\.?e\.?|sem|var_?mean)$/i),
      df: find(columns, /^(df|d\.f\.|degrees_?of_?freedom)$/i),
    });
    return { mode: "summary", mapping, traits: [], uncertainty: null };
  }
  mapping.experimental_unit = find(columns, /^(plant_?id|unit|unit_?id|plot|plot_?id|id)$/i);
  mapping.replication = find(columns, /^(rep|replication|block)$/i);
  const used = new Set(Object.values(mapping).filter(Boolean));
  return { mode: "raw", mapping, traits: columns.filter((c) => !used.has(c)), uncertainty: null };
}
