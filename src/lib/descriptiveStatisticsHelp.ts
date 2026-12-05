/**
 * Ask VivaSense — Descriptive Statistics v1.0 explanations.
 *
 * Deterministic, verified text (no language model). Result-aware answers only
 * QUOTE values and reasons already present in the authoritative backend
 * payload; nothing is computed here.
 */
import type { DescriptiveResult, VariableSummary } from "@/lib/descriptiveStatistics";
import { show, showP } from "@/lib/descriptiveStatistics";

export interface HelpAnswer { title: string; paragraphs: string[]; points?: string[] }

export const DESCRIPTIVE_TOPICS: { id: string; question: string; match: RegExp; answer: HelpAnswer }[] = [
  {
    id: "sd-se", question: "What is the difference between SD and SE?", match: /\b(sd|se|standard (deviation|error))\b/i,
    answer: { title: "Standard deviation versus standard error", paragraphs: [
      "The standard deviation (SD) describes how widely individual values are spread around their mean. It does not shrink as you collect more data.",
      "The standard error of the mean (SE = SD/√n) describes how precisely the sample mean estimates a population mean. It shrinks as n grows, and it is meaningful only if each row is an independent observational unit sampled from the population of interest.",
      "Report SD to describe variability in the data; report SE or a confidence interval to describe uncertainty about a mean. VivaSense shows SE and confidence intervals only after you confirm independence.",
    ] },
  },
  {
    id: "sample-population", question: "Sample or population variance?", match: /\b(population|sample) (variance|sd|standard deviation)|divisor|n ?- ?1\b/i,
    answer: { title: "Sample versus population variance", paragraphs: [
      "The sample variance divides the sum of squared deviations by n − 1. It is the usual estimate of a population variance from a sample and is the VivaSense default.",
      "The population variance divides by n. It is appropriate only when the data are the complete population of interest, which is rare in research. VivaSense reports it separately, only on request, and never mixes it into the standard error.",
    ] },
  },
  {
    id: "missing", question: "How are missing and invalid values handled?", match: /\b(missing|invalid|blank|NA|non-?numeric|excluded|infinit|nan)\b/i,
    answer: { title: "Missing, non-numeric and non-finite values", paragraphs: [
      "Every cell of a selected numeric column is classified as valid, missing (empty or a missing code such as NA), non-numeric (for example 'lost' or '12 kg') or non-finite (NaN, infinity).",
      "Only valid numbers are used. Nothing is imputed, deleted, converted or transformed. The counts always add up to the total number of rows, and excluded cells are listed with their spreadsheet row numbers so that you can check them against your records.",
      "Values written with a decimal comma (1,5) or with units are not converted automatically: correct them in the file if they are genuine measurements.",
    ] },
  },
  {
    id: "cv", question: "What does the descriptive CV tell me?", match: /\b(cv|coefficient of variation)\b/i,
    answer: { title: "Coefficient of variation of raw data", paragraphs: [
      "CV% = 100 × SD / mean expresses the observed spread of the raw values relative to their mean. It is meaningful only for ratio-scale variables (a true zero and no negative values, such as yield or mass). It is not meaningful for pH, temperature in °C, scores or other interval or ordinal scales.",
      "This raw-data CV is not the experimental-error CV computed from an ANOVA residual mean square. A low raw CV does not establish experimental precision, and a high raw CV does not invalidate a dataset: it may reflect real differences between genotypes, treatments or sites.",
      "VivaSense reports CV only when you confirm the ratio scale, no value is negative and the mean is positive and numerically stable; otherwise it states why the CV is not reported.",
    ] },
  },
  {
    id: "outliers", question: "What does an IQR outlier flag mean?", match: /\b(outlier|flag|fence|iqr|extreme)\b/i,
    answer: { title: "Potential outliers (1.5 × IQR)", paragraphs: [
      "A value is flagged when it lies below Q1 − 1.5 × IQR or above Q3 + 1.5 × IQR. The flag is a prompt to check the value against field or laboratory records, not a finding that the value is wrong.",
      "Unusual values can be genuine biology, a different experimental condition or a recording error. Only the record can tell. VivaSense never removes flagged values; any correction must be made, and documented, in your data.",
    ] },
  },
  {
    id: "normality", question: "Does Shapiro–Wilk tell me my data are normal?", match: /\b(normal|shapiro|q-?q|residual)\w*/i,
    answer: { title: "Shapiro–Wilk and Q–Q plots of raw data", paragraphs: [
      "A small p-value is evidence that the raw values depart from a normal distribution; a large p-value only means the test did not detect a departure. Neither result proves or disproves normality, and in small samples the test has little power.",
      "Raw-data normality is not the assumption of ANOVA or regression. Those models assume normally distributed residuals within the fitted model. Raw values pooled across treatments can look non-normal even when the residuals are fine, and the reverse can also happen. Check residual diagnostics within the model you actually fit.",
      "VivaSense does not transform data automatically and does not recommend a test on the basis of this result.",
    ] },
  },
  {
    id: "independence", question: "Why are SE and confidence intervals not shown?", match: /\b(independen\w*|confidence interval|ci|subsample|replicate|pseudo)/i,
    answer: { title: "Independence of observations", paragraphs: [
      "Standard errors and confidence intervals assume that each row is an independent observational unit sampled from the population you want to describe.",
      "Rows such as several plants measured within one plot, repeated measurements on the same animal, or technical replicates of one sample are not independent replicates. Treating them as such understates uncertainty (pseudoreplication).",
      "Confirm independence only when it is true. Otherwise, summarise at the level of the independent unit (for example plot means) before computing standard errors.",
    ] },
  },
  {
    id: "anova", question: "Is my dataset ready for ANOVA?", match: /\b(anova|ready|suitab|genetic|heritab|precision)\w*/i,
    answer: { title: "What descriptive statistics cannot decide", paragraphs: [
      "Descriptive statistics describe the values you uploaded. They do not establish experimental precision, ANOVA suitability, genetic-analysis readiness or data quality on their own.",
      "Whether an ANOVA is appropriate depends on the experimental design, the randomisation, the experimental units and the model's residuals. These are assessed in the ANOVA & Mean Separation module and, above all, by your knowledge of how the data were collected.",
    ] },
  },
];

export function matchDescriptiveTopic(question: string): HelpAnswer | null {
  const t = DESCRIPTIVE_TOPICS.find((x) => x.match.test(question));
  return t ? t.answer : null;
}

/** Result-aware explanation for one variable: quotes payload values and reasons only. */
export function explainVariable(result: DescriptiveResult, s: VariableSummary, decimals = 4): HelpAnswer {
  const p: string[] = [];
  const u = s.unit ? ` ${s.unit}` : "";
  p.push(`${s.variable}: ${s.counts.n_valid} valid of ${s.counts.n_total} rows (missing ${s.counts.n_missing}, non-numeric ${s.counts.n_invalid}, non-finite ${s.counts.n_nonfinite}).`);
  if (s.stats.sd !== null) p.push(`SD = ${show(s.stats.sd, decimals)}${u}: the typical spread of individual values around the mean of ${show(s.stats.mean, decimals)}${u}.`);
  if (s.stats.se !== null) p.push(`SE = ${show(s.stats.se, decimals)}${u}: the uncertainty of the mean itself, which assumes independent observational units, as you confirmed.`);
  else if (s.unavailable.se) p.push(`SE is not shown: ${s.unavailable.se.message}`);
  if (s.stats.cv_percent !== null) p.push(`CV = ${show(s.stats.cv_percent, 2)}%: observed relative dispersion of the raw values. It is not experimental-error CV and not a measure of data quality.`);
  else if (s.unavailable.cv_percent) p.push(`CV is not shown: ${s.unavailable.cv_percent.message}`);
  if (s.normality && s.normality.p_value !== null) p.push(`Shapiro–Wilk on the raw values gives p = ${showP(s.normality.p_value)}. This describes the raw values only; it neither proves nor disproves normality and says nothing about model residuals.`);
  else if (s.normality?.reason) p.push(`Shapiro–Wilk not computed: ${s.normality.reason.message}`);
  if (s.outliers && s.outliers.n_flagged) p.push(`${s.outliers.n_flagged} value(s) are flagged outside ${show(s.outliers.lower_fence, decimals)} to ${show(s.outliers.upper_fence, decimals)} (spreadsheet rows ${s.outliers.flagged.map((f) => f.row).slice(0, 10).join(", ")}). Check them against your records; they were not removed.`);
  if (!result.options.independent_observations_confirmed) p.push("Independence of rows was not confirmed, so no standard errors or confidence intervals are reported.");
  return { title: `About ${s.variable}`, paragraphs: p };
}
