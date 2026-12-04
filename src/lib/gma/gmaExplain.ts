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
      "The scales are not independent (C = A + B + 2D), so VivaSense does not add their squared test statistics into a joint test. Holm-adjusted p-values are reported alongside unadjusted values.",
    ],
  },
  joint: {
    title: "What does the joint scaling test evaluate?",
    paragraphs: [
      "Cavalli's joint scaling test fits the three-parameter additive–dominance model (m, [d], [h]) to the generation means by weighted least squares and asks whether the weighted residual sum of squares, a chi-square statistic with (number of generations − 3) degrees of freedom, is larger than expected.",
      "A significant result is evidence that the additive–dominance model does not adequately explain the observed means. A non-significant result is insufficient evidence of inadequacy; it does not prove that epistasis is absent.",
      "The chi-square reference is approximate when generation variances are estimated from data. VivaSense simulations show it can be liberal with small generation sample sizes.",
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
      "Implications are conditional. Significant additive effects suggest that selection could be effective, but response to selection also depends on genetic variance, heritability, selection intensity and environment, which generation means do not estimate.",
      "Dominance or dominance-type epistasis is consistent with exploitable heterosis but does not by itself require hybrid breeding. Duplicate-type epistasis is often taken to favour delaying selection to later generations; this is a convention, not a guarantee. No breeding method is shown to be optimal by these tests alone.",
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
  const sig = tests.filter((t) => t.significant).map((t) => t.scale);
  paragraphs.push(sig.length
    ? `Scales ${sig.join(", ")} differ from zero at α = ${alpha} (unadjusted). This is evidence of departure from the additive–dominance model for these generation means, not proof of epistasis specifically.`
    : `No scale differs from zero at α = ${alpha}. This is insufficient evidence of departure from the additive–dominance model; it does not show that epistasis is absent.`);
  const js = r.joint_scaling_test;
  if (js?.available) {
    paragraphs.push(`Joint scaling test: χ² = ${num(js.statistic)} on ${js.df} df, p ${pv(js.p_value)}. ${js.conclusion ?? ""}`);
  }
  const six = r.six_parameter;
  if (six?.status === "ok" && six.estimates) {
    const parts = six.estimates.filter((e) => e.parameter !== "m").map((e) =>
      `${NAMES[e.parameter]} ${num(e.estimate)} (95% CI ${num(e.ci_lower)} to ${num(e.ci_upper)}${e.significant ? "; significant" : "; not significant, which does not show absence"})`);
    paragraphs.push(`Six-parameter estimates (saturated model; the exact fit is not evidence of adequacy): ${parts.join("; ")}.`);
  }
  if (r.epistasis_type) paragraphs.push(`${r.epistasis_type.message} ${r.epistasis_type.reason ?? ""}`.trim());
  paragraphs.push("Breeding implications are conditional: generation means do not estimate genetic variances or heritability, and statistical significance alone does not establish agronomic importance.");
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
];

/** Sentences asserting a forbidden claim. Negated sentences ("does not prove…") are allowed. */
export function findForbiddenClaims(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).filter((s) => !/\b(not|never|cannot|no evidence)\b/i.test(s))
    .filter((s) => FORBIDDEN_CLAIMS.some((re) => re.test(s)));
}
