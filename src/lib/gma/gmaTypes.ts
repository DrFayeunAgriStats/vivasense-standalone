/** Generation Mean Analysis — typed contract for backend schema "gma.v1". */
export const GMA_GENERATIONS = ["P1", "P2", "F1", "F2", "BC1", "BC2"] as const;
export type GmaGeneration = (typeof GMA_GENERATIONS)[number];
export type GmaMode = "raw" | "summary";
export type GmaUncertainty = "variance" | "sd" | "se" | "var_mean" | "none";
export type GmaDirection = "higher" | "lower" | "none";

export interface GmaMapping {
  cross?: string | null;
  generation: string;
  environment?: string | null;
  experimental_unit?: string | null;
  replication?: string | null;
  trait?: string | null;
  mean?: string | null;
  n?: string | null;
  uncertainty?: string | null;
  df?: string | null;
}

export interface GmaRequest {
  mode: GmaMode;
  records: Record<string, unknown>[];
  mapping: GmaMapping;
  traits: string[];
  uncertainty_type?: GmaUncertainty | null;
  generation_labels: Record<string, string>;
  backcross_definitions_confirmed: boolean;
  crosses?: string[] | null;
  alpha: 0.01 | 0.05 | 0.1;
  confidence_level: 0.9 | 0.95 | 0.99;
  inference_reference: "welch_satterthwaite" | "normal";
  trait_direction: Record<string, GmaDirection>;
  reduced_models: string[][];
  /** Collective interpretation convention for the four scales of one analysis (Holm by default). */
  scale_multiplicity: "holm" | "none";
  /** Summary mode: per-generation sample statistics or design-adjusted (model-based) values. */
  uncertainty_source?: "per_generation_sample" | "design_adjusted" | "known_external" | null;
  design_independence_confirmed: boolean;
  design_variance_basis?: "pooled_residual" | "model_based" | null;
  rows_are_independent_units_confirmed: boolean;
  /** EXPERIMENTAL comparison of small-sample joint tests; never replaces the classical test. */
  experimental_small_sample?: boolean;
  bootstrap_B?: number;
}

export interface GmaIssue {
  level: "error" | "warning" | "info";
  code: string;
  message: string;
  cross?: string;
  environment?: string;
  trait?: string;
  generation?: string;
}

export interface GmaStructureGeneration {
  generation: GmaGeneration;
  independent_units?: number;
  rows?: number;
  units_with_subsamples?: number;
  missing_values?: number;
  n?: number | null;
  uncertainty_available?: boolean;
  df?: number | null;
}

export interface GmaStructure {
  cross: string;
  environment: string | null;
  trait: string;
  generations: GmaStructureGeneration[];
}

export interface GmaValidationResponse {
  status: "valid" | "invalid" | "needs_confirmation";
  label_resolution?: Record<string, string>;
  pending_confirmations?: string[];
  structure?: GmaStructure[];
  issues?: GmaIssue[];
  error?: { code: string; message: string };
}

export interface GmaContrast {
  estimate: number;
  se: number;
  statistic: number;
  df: number | null;
  p_value: number;
  ci_lower: number;
  ci_upper: number;
  significant: boolean;
  reference_distribution: string;
}

export interface GmaScaleTest extends Partial<GmaContrast> {
  scale: "A" | "B" | "C" | "D";
  available: boolean;
  reason?: string;
  definition?: string;
  p_value_holm?: number;
  significant_holm?: boolean;
  /** Significance used for the collective interpretation under the selected multiplicity policy. */
  significant_family?: boolean;
}

export interface GmaMultiplicityPolicy {
  method: "holm" | "none";
  family: string;
  family_size: number;
  default: "holm";
  note: string;
}

export interface GmaEstimate extends GmaContrast { parameter: "m" | "d" | "h" | "i" | "j" | "l"; }

export interface GmaObservedExpected {
  generation: GmaGeneration;
  observed: number;
  expected: number;
  residual: number;
  standardised_residual: number;
}

export interface GmaGoodnessOfFit {
  available: boolean;
  statistic?: number;
  df?: number;
  /** Denominator df when the engine uses the pooled-residual F = Q/q reference (common residual df of the pooled residual variance). */
  df2?: number;
  /** F statistic = Q / q, set when df2 is set. Distinct from `statistic`, which is always Q. */
  F?: number;
  p_value?: number;
  significant?: boolean;
  reason?: string;
  reference_distribution?: string;
  conclusion?: string;
  /** Set when the classical chi-square reference is known to be liberal (small per-generation df and estimated per-generation variances). */
  small_sample_warning?: string;
  experimental_small_sample?: GmaExperimentalJoint;
}

export interface GmaExperimentalJoint {
  available: boolean;
  experimental?: boolean;
  reason?: string;
  primary_test?: string;
  note?: string;
  welch_james?: {
    available: boolean; method?: string; statistic_Q?: number; F?: number; df1?: number; df2?: number;
    p_value?: number; significant?: boolean; reason?: string;
  };
  bootstrap?: {
    available: boolean; method?: string; B?: number; seed?: number; p_value?: number; monte_carlo_se_of_p?: number;
    null_quantile_95?: number; significant?: boolean; assumptions?: string | string[]; reason?: string;
  };
}

export interface GmaModelFit {
  model: string;
  status: "ok" | "rank_deficient" | "failed" | "unavailable";
  reason?: string;
  parameters?: string[];
  residual_df?: number;
  saturated?: boolean;
  estimates?: GmaEstimate[];
  observed_expected?: GmaObservedExpected[];
  goodness_of_fit?: GmaGoodnessOfFit;
  exploratory?: boolean;
}

export interface GmaDescriptive {
  generation: GmaGeneration;
  n: number | null;
  mean: number;
  variance: number | null;
  sd: number | null;
  se: number | null;
  df: number | null;
  min: number | null;
  max: number | null;
  median: number | null;
  cv_percent: number | null;
  ci_lower: number | null;
  ci_upper: number | null;
  ci_method: string;
}

export interface GmaHeterosisTest {
  available: boolean;
  reason?: string;
  estimate?: number;
  se?: number;
  statistic?: number;
  df?: number | null;
  p_value?: number;
  ci_lower?: number;
  ci_upper?: number;
  reference_distribution?: string;
  significant?: boolean;
}

export interface GmaSuperiority {
  available: boolean;
  method: string;
  reason?: string;
  direction?: "higher" | "lower";
  null_hypothesis?: string;
  alternative?: string;
  p_value?: number;
  significant?: boolean;
  components?: { contrast: string; estimate: number; se: number; statistic: number; df: number | null;
                 p_value_one_sided: number; reference_distribution: string; }[];
}

export interface GmaHeterosisMeasure {
  available?: boolean;
  absolute?: number;
  percent?: number | null;
  flag?: string | null;
  test?: GmaHeterosisTest;
  better_parent?: string;
  better_parent_mean?: number;
  selection?: "data_dependent_descriptive";
  superiority_over_both_parents?: GmaSuperiority;
  notes?: string[];
  reason?: string;
}

export interface GmaGroupResult {
  cross: string;
  environment: string | null;
  trait: string;
  status: "ok" | "descriptive_only" | "failed";
  message?: string;
  descriptives?: GmaDescriptive[];
  scaling_tests?: {
    tests: GmaScaleTest[];
    multiplicity?: GmaMultiplicityPolicy;
    any_significant_family?: boolean;
    dependency?: { identity: string; discrepancy: number; note: string } | null;
  };
  additive_dominance?: GmaModelFit;
  joint_scaling_test?: GmaGoodnessOfFit;
  six_parameter?: GmaModelFit;
  reduced_models?: GmaModelFit[];
  epistasis_type?: { classification: "complementary" | "duplicate" | "unclassified"; message: string; reason?: string };
  heterosis?: {
    available: boolean;
    reason?: string;
    mid_parent?: number;
    mid_parent_heterosis?: GmaHeterosisMeasure;
    better_parent_heterosis?: GmaHeterosisMeasure;
    inbreeding_depression?: GmaHeterosisMeasure;
    note?: string;
  };
  interpretation?: Record<string, string[]>;
  issues?: GmaIssue[];
}

export interface GmaMethodology {
  parameterisation: {
    id: string;
    name: string;
    origin: string;
    coefficients_six: Record<GmaGeneration, number[]>;
    rejected_alternative: string;
  };
  formulas: Record<string, unknown>;
  uncertainty_convention: string;
  assumptions: string[];
  limitations: string[];
  references: string[];
}

export interface GmaResponse {
  schema_version: "gma.v1";
  module: { id: string; name: string; version: string };
  readiness: { label: string; scientifically_validated: boolean };
  status: "ok" | "partial" | "failed";
  analysis_metadata: Record<string, unknown>;
  methodology: GmaMethodology;
  structure: GmaStructure[];
  issues: GmaIssue[];
  results: GmaGroupResult[];
}

export interface GmaExampleSummary { id: string; title: string; description: string; mode: GmaMode; simulated: boolean; }
export interface GmaExample extends GmaExampleSummary {
  records: Record<string, unknown>[];
  mapping: GmaMapping;
  traits?: string[];
  uncertainty_type?: GmaUncertainty;
  uncertainty_source?: "per_generation_sample" | "design_adjusted" | "known_external";
  design_variance_basis?: "pooled_residual" | "model_based";
  disclaimer: string;
}
