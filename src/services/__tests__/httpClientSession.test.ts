import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../activityService", () => ({ activityModule: () => null, recordActivity: vi.fn() }));
vi.mock("../apiConfig", () => ({ API_BASE: "https://api.vivasense.test" }));

import { requestWithResilience, setApiSessionProvider } from "../httpClient";

const API = "https://api.vivasense.test";

function authOf(call: unknown[]): string | null {
  return (call[2] as string | null) ?? null;
}

describe("SEC-01 session token on API requests", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    // record the Authorization header as sent (the Headers object is reused between attempts)
    vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
      fetchMock(url, init, new Headers(init.headers).get("Authorization")));
  });
  afterEach(() => {
    setApiSessionProvider(null);
    vi.unstubAllGlobals();
  });

  it("attaches the current session token to API requests", async () => {
    setApiSessionProvider(async () => "tok-1");
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await requestWithResilience(`${API}/upload/dataset`, { method: "POST", body: "{}" });
    expect(authOf(fetchMock.mock.calls[0])).toBe("Bearer tok-1");
  });

  it("never sends the token to another origin", async () => {
    setApiSessionProvider(async () => "tok-1");
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await requestWithResilience("https://api.vivasense.test.evil.example/x");
    await requestWithResilience("https://elsewhere.example/upload/dataset");
    expect(fetchMock.mock.calls.map(authOf)).toEqual([null, null]);
  });

  it("keeps an explicit Authorization header", async () => {
    setApiSessionProvider(async () => "tok-1");
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await requestWithResilience(`${API}/basic-statistics/descriptive/analyze`, {
      method: "POST", headers: { Authorization: "Bearer explicit" },
    });
    expect(authOf(fetchMock.mock.calls[0])).toBe("Bearer explicit");
  });

  it("sends no header when nobody is signed in", async () => {
    setApiSessionProvider(async () => null);
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await requestWithResilience(`${API}/health`);
    expect(authOf(fetchMock.mock.calls[0])).toBeNull();
  });

  it("refreshes the session once on 401 and repeats the request", async () => {
    setApiSessionProvider(async () => "stale", async () => "fresh");
    fetchMock
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    const r = await requestWithResilience(`${API}/analysis/anova`, { method: "POST", body: "{}" });
    expect(r.status).toBe(200);
    expect(fetchMock.mock.calls.map(authOf)).toEqual(["Bearer stale", "Bearer fresh"]);
  });

  it("does not loop when the refreshed session is also refused", async () => {
    setApiSessionProvider(async () => "stale", async () => "fresh");
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    const r = await requestWithResilience(`${API}/analysis/anova`, { method: "POST", body: "{}" });
    expect(r.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("a failing token provider does not block the request", async () => {
    setApiSessionProvider(async () => { throw new Error("storage unavailable"); });
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    const r = await requestWithResilience(`${API}/health`);
    expect(r.status).toBe(200);
    expect(authOf(fetchMock.mock.calls[0])).toBeNull();
  });
});
