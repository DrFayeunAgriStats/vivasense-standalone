import { describe, expect, it } from "vitest";
import fixture from "@/test/fixtures/gma_summary_result.json";
import { answerStatisticalQuestion, isUnansweredStatisticalQuestion } from "@/lib/statisticsHelp";
import { answerGmaQuestion, explainGmaResult, findForbiddenClaims, GMA_ANSWERS } from "../gmaExplain";
import { suggestMapping } from "../gmaMapping";
import type { GmaGroupResult, GmaResponse } from "../gmaTypes";

const result = fixture as unknown as GmaResponse;

describe("Ask VivaSense — generation mean analysis", () => {
  it.each([
    ["Why are scaling tests performed in generation mean analysis?", "Why are scaling tests performed?"],
    ["What does the joint scaling test evaluate?", "What does the joint scaling test evaluate?"],
    ["Difference between additive, dominance and epistatic effects?", "Additive, dominance and epistatic effects"],
    ["Is this duplicate or complementary epistasis?", "Duplicate versus complementary epistasis"],
    ["Why can't the saturated six-parameter model show goodness of fit?", "Why a saturated model cannot establish goodness of fit"],
    ["What do dominance effects imply for hybrid breeding?", "What might the results imply for breeding?"],
    ["How do generation mean effects differ from variance components and heritability?", "Generation-mean effects versus genetic variance components"],
  ])("routes %s", (q, title) => {
    expect(answerGmaQuestion(q)?.title).toBe(title);
    expect(answerStatisticalQuestion(q)?.title).toBe(title);
  });

  it("leaves existing FAQ routing untouched", () => {
    expect(answerStatisticalQuestion("When should I use LSD instead of Tukey?")?.title).toBe("LSD versus Tukey HSD");
    expect(answerGmaQuestion("What does CV% tell me?")).toBeNull();
  });

  it("marks unknown GMA questions as unanswered rather than routing to tutorials", () => {
    expect(isUnansweredStatisticalQuestion("How do I calculate the generation mean for an F3?")).toBe(true);
  });

  it("never makes a forbidden claim in any verified answer", () => {
    for (const a of Object.values(GMA_ANSWERS)) {
      expect(findForbiddenClaims([...a.paragraphs, ...(a.points ?? [])].join(" "))).toEqual([]);
    }
  });

  it("detects affirmative forbidden claims but allows negated ones", () => {
    expect(findForbiddenClaims("This proves there is no epistasis.")).toHaveLength(1);
    expect(findForbiddenClaims("Additive effects guarantee response to selection.")).toHaveLength(1);
    expect(findForbiddenClaims("This does not prove that epistasis is absent.")).toEqual([]);
  });

  it("explains structured results conservatively and without forbidden claims", () => {
    const g = result.results[0] as GmaGroupResult;
    const e = explainGmaResult(g, 0.05);
    const text = e.paragraphs.join(" ");
    expect(text).toContain("Scales B differ from zero");
    expect(text).toContain("not proof of epistasis");
    expect(text).toContain("saturated model");
    expect(findForbiddenClaims(text)).toEqual([]);
    for (const lines of Object.values(g.interpretation ?? {})) expect(findForbiddenClaims(lines.join(" "))).toEqual([]);
  });

  it("follows the Holm family convention: unadjusted-only significance is not a collective departure", () => {
    const g = JSON.parse(JSON.stringify(result.results[0])) as GmaGroupResult;
    for (const t of g.scaling_tests!.tests) { t.significant_holm = false; t.significant_family = false; }
    g.scaling_tests!.tests[0].significant = true;
    const text = explainGmaResult(g, 0.05).paragraphs[0];
    expect(text).toContain("none remains significant after Holm adjustment");
    expect(text).toContain("does not show that epistasis is absent");
    expect(findForbiddenClaims(text)).toEqual([]);
  });

  it("states the convention when the user selects no multiplicity adjustment", () => {
    const g = JSON.parse(JSON.stringify(result.results[0])) as GmaGroupResult;
    g.scaling_tests!.multiplicity = { ...(g.scaling_tests!.multiplicity ?? {}), method: "none" } as never;
    for (const t of g.scaling_tests!.tests) t.significant_family = t.significant;
    expect(explainGmaResult(g, 0.05).paragraphs[0]).toContain("without multiplicity adjustment (user-selected)");
  });

  it("flags descriptions of estimate/SE values as standardised effect sizes", () => {
    expect(findForbiddenClaims("The heatmap shows standardised effect sizes.")).toHaveLength(1);
    expect(findForbiddenClaims("Selection will be effective for this trait.")).toHaveLength(1);
  });

  it("does not explain inference for descriptive-only groups", () => {
    const e = explainGmaResult({ cross: "C1", environment: null, trait: "Y", status: "descriptive_only", message: "No variances." }, 0.05);
    expect(e.paragraphs).toEqual(["No variances."]);
  });
});

describe("GMA column mapping suggestions", () => {
  it("detects summary mode but never chooses the uncertainty type", () => {
    const s = suggestMapping(["Cross", "Trait", "Generation", "Mean", "N", "Variance"]);
    expect(s.mode).toBe("summary");
    expect(s.mapping.uncertainty).toBe("Variance");
    expect(s.uncertainty).toBeNull();
  });
  it("detects raw mode with unit and trait columns", () => {
    const s = suggestMapping(["Cross", "Generation", "Plant_ID", "Plant_Height", "Grain_Yield"]);
    expect(s.mode).toBe("raw");
    expect(s.mapping.experimental_unit).toBe("Plant_ID");
    expect(s.traits).toEqual(["Plant_Height", "Grain_Yield"]);
  });
});
