import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../activityService", () => ({ activityModule: () => null, recordActivity: vi.fn() }));
vi.mock("../apiConfig", () => ({ API_BASE: "https://api.vivasense.test" }));

import { canExportVerified, downloadVerifiedReport } from "../verifiedExport";
import { downloadGeneticParametersReport } from "@/lib/geneticsUploadApi";

const DIGEST = "sha256:" + "ab".repeat(32);
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("SEC-03 verified Word export", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("recognises a registered result only with a well-formed digest", () => {
    expect(canExportVerified({ analysis_id: "ar_x", result_digest: DIGEST })).toBe(true);
    expect(canExportVerified({ analysis_id: "ar_x", result_digest: "sha256:zz" })).toBe(false);
    expect(canExportVerified({ analysis_id: null, result_digest: DIGEST })).toBe(false);
    expect(canExportVerified(null)).toBe(false);
  });

  it("sends references and presentation options only — never a statistic", async () => {
    fetchMock.mockImplementation(async () => new Response("docx", { status: 200, headers: { "content-type": DOCX } }));
    const result = { analysis_id: "ar_abc", result_digest: DIGEST, summary_table: [{ mean: 4.2 }] };
    await downloadVerifiedReport("genetics", result, { module: "anova", domain: "plant_breeding" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.vivasense.test/export/verified/genetics");
    expect(JSON.parse(init.body as string)).toEqual({
      analysis_id: "ar_abc", expected_digest: DIGEST, options: { module: "anova", domain: "plant_breeding" },
    });
  });

  it("surfaces the server's rerun message on 404 or 409", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ detail: { error: "RESULT_MISMATCH",
      message: "Run the analysis again, then export." } }), { status: 409, headers: { "content-type": "application/json" } }));
    await expect(downloadVerifiedReport("anova", { analysis_id: "ar_a", result_digest: DIGEST }))
      .rejects.toThrow("Run the analysis again, then export.");
  });

  it("genetic-parameters export uses the verified path when the result is registered, legacy otherwise", async () => {
    fetchMock.mockImplementation(async () => new Response("docx", { status: 200, headers: { "content-type": DOCX } }));
    const base = { dataset_token: "ds_x", mode: "single", trait_results: {}, failed_traits: [] };
    await downloadGeneticParametersReport({ ...base, analysis_id: "ar_g", result_digest: DIGEST } as never);
    await downloadGeneticParametersReport(base as never);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      "https://api.vivasense.test/export/verified/genetic-parameters",
      "https://api.vivasense.test/export/genetic-parameters-word",
    ]);
  });
});
