import { activityModule, recordActivity } from "./activityService";
import { API_BASE } from "./apiConfig";

/**
 * SEC-01 — every request to the VivaSense API carries the signed-in user's session token.
 *
 * The auth context registers a provider (the current Supabase access token) and a refresher. A request to
 * API_BASE that does not already set Authorization gets `Bearer <token>`; if the API answers 401 the session is
 * refreshed once and the request repeated. Requests to any other origin are never given the token. With no
 * signed-in user the request is sent as before (the server's observe mode serves it anonymously).
 */
type TokenProvider = () => Promise<string | null>;
let tokenProvider: TokenProvider | null = null;
let tokenRefresher: TokenProvider | null = null;

export function setApiSessionProvider(provider: TokenProvider | null, refresher: TokenProvider | null = null): void {
  tokenProvider = provider;
  tokenRefresher = refresher;
}

function isApiUrl(url: string): boolean {
  const base = API_BASE.replace(/\/+$/, "");
  return url === base || url.startsWith(`${base}/`);
}

async function safeToken(fn: TokenProvider | null): Promise<string | null> {
  if (!fn) return null;
  try {
    return (await fn()) || null;
  } catch {
    return null;
  }
}

export interface ResilientRequestOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  retryBackoff?: number;
  retryStatuses?: number[];
}

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_RETRY_DELAY_MS = 500;
const DEFAULT_RETRY_BACKOFF = 2;
const RETRYABLE_STATUSES = [408, 425, 429, 500, 502, 503, 504];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "AbortError") return true;
  return true;
}

function isIdempotentMethod(method?: string): boolean {
  const normalized = (method ?? "GET").toUpperCase();
  return normalized === "GET" || normalized === "HEAD" || normalized === "OPTIONS";
}

export async function requestWithResilience(
  url: string,
  options: ResilientRequestOptions = {}
): Promise<Response> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    retryBackoff = DEFAULT_RETRY_BACKOFF,
    retryStatuses = RETRYABLE_STATUSES,
    ...init
  } = options;

  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  const attachSession = isApiUrl(url) && !headers.has("Authorization");
  if (attachSession) {
    const token = await safeToken(tokenProvider);
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  let refreshed = false;
  const maxRetries = retries ?? (isIdempotentMethod(method) ? 1 : 0);

  const module = activityModule(url);
  const operationId = crypto.randomUUID();
  if (module) void recordActivity(module, "request_started", operationId);

  let attempt = 0;
  let delayMs = retryDelayMs;
  let lastError: Error | null = null;

  while (attempt <= maxRetries) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        headers,
        method,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 401 && attachSession && !refreshed && headers.has("Authorization")) {
        refreshed = true;
        const fresh = await safeToken(tokenRefresher);
        if (fresh) {
          headers.set("Authorization", `Bearer ${fresh}`);
          continue;                       // repeat once with the refreshed session (not counted as a retry)
        }
      }

      if (!response.ok && retryStatuses.includes(response.status) && attempt < maxRetries) {
        await sleep(delayMs);
        delayMs *= retryBackoff;
        attempt += 1;
        continue;
      }

      if (module) void recordActivity(module, response.ok ? "response_received" : "request_failed", operationId);
      return response;
    } catch (err) {
      clearTimeout(timeoutId);
      const error = err instanceof Error ? err : new Error(String(err));
      lastError = error;

      if (!isRetryableError(error) || attempt >= maxRetries) {
        if (module) void recordActivity(module, "request_failed", operationId);
        if (error.name === "AbortError") {
          throw new Error(`Request timed out after ${timeoutMs}ms`);
        }
        throw error;
      }

      await sleep(delayMs);
      delayMs *= retryBackoff;
      attempt += 1;
    }
  }

  throw lastError ?? new Error("Request failed");
}
