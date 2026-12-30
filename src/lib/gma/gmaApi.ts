import { vivaSenseRequest, type VivaSenseRequestOptions } from "@/services/vivasenseApiClient";
import { gmaAuthToken } from "./gmaRelease";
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

/** Every GMA request carries the signed-in user's token; the backend enforces administrator-only access. */
async function gmaRequest<T>(path: string, options: VivaSenseRequestOptions = {}): Promise<T> {
  return vivaSenseRequest<T>(path, { ...options, authToken: await gmaAuthToken() });
}

export const validateGma = (body: GmaRequest) =>
  gmaRequest<GmaValidationResponse>(`${BASE}/validate`, { method: "POST", jsonBody: buildGmaPayload(body), timeoutMs: 60000 });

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
  gmaRequest<GmaResponse>(BASE, { method: "POST", jsonBody: buildGmaPayload(body), timeoutMs: 120000 });

export const listGmaExamples = () => gmaRequest<{ examples: GmaExampleSummary[] }>(`${BASE}/examples`);
export const getGmaExample = (id: string) => gmaRequest<GmaExample>(`${BASE}/examples/${encodeURIComponent(id)}`);

export type GmaExportFormat = "word" | "csv" | "xlsx" | "json";
const EXT: Record<GmaExportFormat, string> = { word: "docx", csv: "csv", xlsx: "xlsx", json: "json" };

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportGma(result: GmaResponse, format: GmaExportFormat): Promise<void> {
  const blob = await gmaRequest<Blob>(`/export/generation-mean/${format}`, {
    method: "POST", jsonBody: result, responseType: "blob", timeoutMs: 120000,
  });
  saveBlob(blob, `generation_mean_analysis.${EXT[format]}`);
}

/** Templates are behind the same access control, so they are fetched with the token rather than linked. */
export async function downloadGmaTemplate(kind: "raw" | "summary"): Promise<void> {
  const blob = await gmaRequest<Blob>(`${BASE}/templates/${kind}`, { responseType: "blob", timeoutMs: 30000 });
  saveBlob(blob, `gma_${kind}_template.csv`);
}
