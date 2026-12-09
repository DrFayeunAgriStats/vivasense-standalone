/**
 * SEC-03 step 2: verified Word reports.
 *
 * An analysis response that carries `analysis_id` and `result_digest` was stored by the server. Its report is
 * requested by reference only — `{analysis_id, expected_digest, options}` — and the server renders it from its own
 * stored result, signs the provenance and marks it "verified". No statistic is sent with the request.
 *
 * Responses without these fields (an older backend, or a response too large to register) keep the existing
 * export, which the server marks UNVERIFIED.
 */
import { vivaSenseRequest } from "./vivasenseApiClient";

export type VerifiedReportKind =
  | "genetics"
  | "anova"
  | "genetic-parameters"
  | "correlation"
  | "heatmap"
  | "regression"
  | "descriptive-stats";

export interface VerifiableResult {
  analysis_id?: string | null;
  result_digest?: string | null;
}

const DIGEST = /^sha256:[0-9a-f]{64}$/;

export function canExportVerified(result: VerifiableResult | null | undefined): boolean {
  return typeof result?.analysis_id === "string" && result.analysis_id.length > 0
    && typeof result?.result_digest === "string" && DIGEST.test(result.result_digest);
}

export async function downloadVerifiedReport(
  kind: VerifiedReportKind,
  result: VerifiableResult,
  options: Record<string, string> = {},
): Promise<Blob> {
  if (!canExportVerified(result)) {
    throw new Error("This analysis has no verified identity. Run the analysis again, then export.");
  }
  return vivaSenseRequest<Blob>(`/export/verified/${kind}`, {
    method: "POST",
    jsonBody: { analysis_id: result.analysis_id, expected_digest: result.result_digest, options },
    responseType: "blob",
    retries: 0,
  });
}
