/** Ask VivaSense — verified Generation Mean Analysis explanations.
 * Deterministic teaching text plus explanations built ONLY from structured
 * backend outputs. No language model; no statistic is computed here.
 * Wording rules: docs/GMA_INTERPRETATION_GUIDELINES.md (backend repository).
 */
import type { VerifiedStatisticsAnswer } from "@/lib/statisticsHelp";
import type { GmaEstimate, GmaGroupResult } from "./gmaTypes";

export const GMA_ANSWERS: Record<string, VerifiedStatisticsAnswer> = {
  scaling: {
    title: "Why are scaling tests performed?",
    paragraphs: [
      "The A, B, C and D scales (A = 2BC1 − P1 − F1, B = 2BC2 − P2 − F1, C = 4F2 − 2F1 − P1 − P2, D = 2F2 − BC1 − BC2) are linear combinations of generation means whose expectation is zero under the additive–dominance model.",
      "A scale that differs significantly from zero is evidence of departure from that model under the assumed genetic and statistical framework. Epistasis is one possible cause; linkage, maternal effects, the measurement scale, environmental differences among generations or mislabelled generations are others.",
      "The scales are not independent (C = A + B + 2D), so VivaSense does not add their squared test statistics into a joint test.",
      "By default the four scales of one cross × trait × environment analysis are interpreted together with Holm adjustment, which controls the family-wise error within those four scales. Unadjusted p-values are still shown for each individual scale. Holm adjustment here does not control error across traits, crosses or environments.",
    ],
  },
  joint: {
    title: "What does the joint scaling test evaluate?",
    paragraphs: [
      "Cavalli's joint scaling test fits the three-parameter additive–dominance model (m, [d], [h]) to the generation means by weighted least squares and asks whether the weighted residual sum of squares, a chi-square statistic with (number of generations − 3) degrees of freedom, is larger than expected.",
      "A significant result is evidence that the additive–dominance model does not adequately explain the observed means. A non-significant result is insufficient evidence of inadequacy; it does not prove that epistasis is absent.",
      "The chi-square reference is approximate when generation variances are estimated from data. VivaSense simulations show it rejects too often (is liberal) when generation sample sizes are small or unequal. Small-sample calibrations are being evaluated experimentally and are not used for interpretation.",
    ],
  },
  effects: {
    title: "Additive, dominance and epistatic effects",
    paragraphs: [
      "[d] summarises additive effects, [h] dominance effects, and [i], [j], [l] the additive × additive, additive × dominance and dominance × dominance interactions, each summed with sign over loci or locus pairs (Mather & Jinks parameterisation; m is the F∞ mean, not the F2 mean).",
      "Because effects are summed with sign, effects at different loci can cancel: a small or non-significant aggregate effect does not show that individual genes lack effects.",
      "These estimates describe generation means. They do not identify the number of genes, specific loci or molecular pathways.",
    ],
  },
  epistasis_type: {
    title: "Duplicate versus complementary epistasis",
    paragraphs: [
      "By convention, when [h] and [l] are both statistically significant, the same sign is described as complementary-type epistasis and opposite signs as duplicate-type epistasis.",
      "The rule depends on the parameterisation: VivaSense applies it to [h] and [l] in the Mather & Jinks F∞ parameterisation. In an F2-origin parameterisation the dominance term equals [h] + [l], so classifications reported from other parameterisations need not agree.",
      "VivaSense assigns a type only when both effects are significant; otherwise it reports that the epistasis type could not be reliably classified. The classification is a conventional description of aggregate effects, not a molecular mechanism.",
    ],
  },
  saturated: {
    title: "Why a saturated model cannot establish goodness of fit",
    paragraphs: [
      "With six generation means and six parameters (m, [d], [h], [i], [j], [l]), the model has zero residual degrees of freedom. It reproduces the observed means exactly whatever the data, so its perfect fit and any R² of 1 carry no evidence about model adequacy.",
      "Uncertainty for the six-parameter estimates therefore comes from the generation-mean variances, not from residuals, and no goodness-of-fit p-value is reported.",
    ],
  },
  breeding: {
    title: "What might the results imply for breeding?",
    paragraphs: [
      "Implications are conditional and need independent confirmation. Generation-mean effects are net differences between generations; they are not the genetic variances on which response to selection depends. A significant [d] shows that the parents differ in net additive effects, but it neither guarantees nor is required for response to selection, which depends on additive genetic variance, heritability, selection intensity and environment.",
      "Significant dominance-type effects are consistent with heterosis that might be exploited, but they do not by themselves determine whether hybrid or line breeding is preferable. A duplicate- or complementary-type classification describes the relative signs of aggregate [h] and [l]; it does not by itself determine a breeding method or the timing of selection.",
      "Statistical significance alone does not establish biological or agronomic importance; consider effect sizes, their uncertainty and the units of the trait together.",
    ],
  },
  variance: {
    title: "Generation-mean effects versus genetic variance components",
    paragraphs: [
      "Generation mean analysis estimates aggregate genetic effects ([d], [h], …) from means. Variance-component analyses estimate additive and dominance variances (for example VA and VD) from generation variances or progeny designs, from which heritability is derived.",
      "The two are different quantities: a large [d] can coexist with small additive variance if effects are dispersed between parents, and vice versa. VivaSense GMA v1.0 does not estimate variance components or heritability.",
    ],
  },
};

const ROUTES: [RegExp, keyof typeof GMA_ANSWERS][] = [
  [/(saturat|six[- ]parameter.*(fit|r.?squared|r²)|perfect fit)/, "saturated"],
  [/(joint scaling|cavalli|chi.?square.*(scal|model)|model adequacy)/, "joint"],
  [/(duplicate|complementary).*(epista|type)|epistasis type/, "epistasis_type"],
  [/(variance component|heritability).*(generation mean|gma)|(generation mean|gma).*(variance component|heritability)/, "variance"],
  [/(scaling test|scale [abcd]\b|[abcd] scale)/, "scaling"],
  [/\b(breed\w*|selection strateg\w*|hybrids?)\b/, "breeding"],
  [/(additive|dominance|epista\w*).*(effect|gene action)|gene action|\[?[dhijl]\]? effect/, "effects"],
];

export function answerGmaQuestion(question: string): VerifiedStatisticsAnswer | null {
  const q = question.toLowerCase();
  if (!/(generation mean|gma|scaling test|scale [abcd]\b|joint scaling|cavalli|epista|duplicate|complementary|six[- ]parameter|saturat|gene action|additive|dominance)/.test(q)) return null;
  for (const [re, key] of ROUTES) if (re.test(q)) return GMA_ANSWERS[key];
  return null;
}

const NAMES: Record<GmaEstimate["parameter"], string> = {
  m: "m (F∞ reference mean)", d: "[d] additive", h: "[h] dominance",
  i: "[i] additive × additive", j: "[j] additive × dominance", l: "[l] dominance × dominance",
};

const num = (x: number | null | undefined, d = 3) => (typeof x === "number" && Number.isFinite(x) ? x.toFixed(d) : "NA");
const pv = (p: number | null | undefined) => (typeof p !== "number" ? "NA" : p < 0.001 ? "< 0.001" : `= ${p.toFixed(3)}`);

/** Result-aware explanation from structured outputs only. */
export function explainGmaResult(r: GmaGroupResult, alpha: number): VerifiedStatisticsAnswer {
  const label = `${r.trait}, cross ${r.cross}${r.environment ? `, environment ${r.environment}` : ""}`;
  if (r.status !== "ok") {
    return { title: `Explaining ${label}`, paragraphs: [r.message ?? "Only descriptive statistics are available for this group, so no inferential explanation is given."] };
  }
  const paragraphs: string[] = [];
  const tests = (r.scaling_tests?.tests ?? []).filter((t) => t.available);
  const policy = r.scaling_tests?.multiplicity?.method ?? "holm";
  const sig = tests.filter((t) => t.significant).map((t) => t.scale);
  const fam = tests.filter((t) => (t.significant_family ?? (policy === "holm" ? t.significant_holm : t.significant))).map((t) => t.scale);
  const conv = policy === "holm" ? "after Holm adjustment within the four scales of this analysis" : "without multiplicity adjustment (user-selected)";
  if (fam.length) {
    paragraphs.push(`Scales ${fam.join(", ")} differ from zero at α = ${alpha} ${conv}. This is evidence of departure from the additive–dominance model for these generation means, not proof of epistasis specifically.`);
  } else if (sig.length) {
    paragraphs.push(`Scales ${sig.join(", ")} have individual (unadjusted) p < ${alpha}, but none remains significant ${conv}. Collectively this is insufficient evidence of departure from the additive–dominance model; it does not show that epistasis is absent.`);
  } else {
    paragraphs.push(`No scale differs from zero at α = ${alpha}. This is insufficient evidence of departure from the additive–dominance model; it does not show that epistasis is absent.`);
  }
  const js = r.joint_scaling_test as (typeof r.joint_scaling_test & { df2?: number; F?: number }) | undefined;
  if (js?.available) {
    const line = js.df2 != null && js.F != null
      ? `Joint scaling test (pooled residual variance): F = Q/q = ${num(js.F)} on (${js.df}, ${js.df2}) df, p ${pv(js.p_value)} (Q = ${num(js.statistic)}; F reference is exact under normality).`
      : `Joint scaling test: χ² = ${num(js.statistic)} on ${js.df} df, p ${pv(js.p_value)}.`;
    paragraphs.push(`${line} ${js.conclusion ?? ""}`.trim());
  }
  const six = r.six_parameter;
  if (six?.status === "ok" && six.estimates) {
    const parts = six.estimates.filter((e) => e.parameter !== "m").map((e) =>
      `${NAMES[e.parameter]} ${num(e.estimate)} (95% CI ${num(e.ci_lower)} to ${num(e.ci_upper)}${e.significant ? "; significant" : "; not significant, which does not show absence"})`);
    paragraphs.push(`Six-parameter estimates (saturated model; the exact fit is not evidence of adequacy): ${parts.join("; ")}.`);
  }
  if (r.epistasis_type) paragraphs.push(`${r.epistasis_type.message} ${r.epistasis_type.reason ?? ""}`.trim());
  paragraphs.push("Breeding implications are conditional: these are net effects on generation means, not genetic variance components; they do not estimate heritability or response to selection, and statistical significance alone does not establish agronomic importance.");
  return { title: `Explaining ${label}`, paragraphs };
}

/** Claims that GMA explanations must never make (enforced by tests). */
export const FORBIDDEN_CLAIMS: RegExp[] = [
  /proves? (that )?(there is )?no (epistasis|effect)/i,
  /epistasis is absent/i,
  /guarantees? (a )?response to selection/i,
  /(must|requires?) (use )?hybrid breeding/i,
  /identif(y|ies) (the )?(specific )?(interacting )?genes/i,
  /(is|are) (unquestionably|definitely) (the )?optimal/i,
  /selection (could|will|would) be effective/i,
  /standardi[sz]ed (biological )?effect sizes?/i,
  /(recommend|should use) (a )?(hybrid|line|pedigree|recurrent|single seed)/i,
];

/** Sentences asserting a forbidden claim. Negated sentences ("does not prove…") are allowed. */
export function findForbiddenClaims(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter((s) => !/\b(not|never|cannot|no evidence)\b/i.test(s))
    .filter((s) => FORBIDDEN_CLAIMS.some((re) => re.test(s)));
}
