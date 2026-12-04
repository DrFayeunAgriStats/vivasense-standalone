import { vivaSenseRequest } from "@/services/vivasenseApiClient";
import type { GmaExample, GmaExampleSummary, GmaRequest, GmaResponse, GmaValidationResponse } from "./gmaTypes";

const BASE = "/analysis/generation-mean";

/** Builds the request strictly from confirmed workflow state (never raw form state). */
export function buildGmaPayload(state: GmaRequest): GmaRequest {
  return {
    ...state,
    traits: [...state.traits],
    generation_labels: Object.fromEntries(Object.entries(state.generation_labels).filter(([, v]) => !!v)),
    crosses: state.crosses?.length ? state.crosses : null,
  };
}

export const validateGma = (body: GmaRequest) =>
  vivaSenseRequest<GmaValidationResponse>(`${BASE}/validate`, { method: "POST", jsonBody: buildGmaPayload(body), timeoutMs: 60000 });

/** Backend refusals carry {error: {code, message}, issues}; surface the actionable message. */
export function gmaErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const body = JSON.parse(raw);
    const issues = Array.isArray(body?.issues)
      ? body.issues.filter((i: { level?: string }) => i.level === "error").map((i: { message: string }) => i.message)
      : [];
    const head = body?.error?.message ?? raw;
    return [head, ...issues, ...(body?.pending_confirmations ?? [])].join(" ");
  } catch {
    return raw;
  }
}

export const runGma = (body: GmaRequest) =>
  vivaSenseRequest<GmaResponse>(BASE, { method: "POST", jsonBody: buildGmaPayload(body), timeoutMs: 120000 });

export const listGmaExamples = () => vivaSenseRequest<{ examples: GmaExampleSummary[] }>(`${BASE}/examples`);
export const getGmaExample = (id: string) => vivaSenseRequest<GmaExample>(`${BASE}/examples/${encodeURIComponent(id)}`);

export type GmaExportFormat = "word" | "csv" | "xlsx" | "json";
const EXT: Record<GmaExportFormat, string> = { word: "docx", csv: "csv", xlsx: "xlsx", json: "json" };

export async function exportGma(result: GmaResponse, format: GmaExportFormat): Promise<void> {
  const blob = await vivaSenseRequest<Blob>(`/export/generation-mean/${format}`, {
    method: "POST", jsonBody: result, responseType: "blob", timeoutMs: 120000,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `generation_mean_analysis.${EXT[format]}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function templateUrl(kind: "raw" | "summary"): string {
  return `${BASE}/templates/${kind}`;
}
