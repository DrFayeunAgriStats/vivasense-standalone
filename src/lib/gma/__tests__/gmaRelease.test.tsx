import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const session = { current: null as null | { access_token: string } };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: session.current } }) } },
}));
const auth = { user: null as null | { id: string } };
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/components/vivasense/VivaSenseUserMenu", () => ({ VivaSenseUserMenu: () => null }));

import { checkGmaAccess, resetGmaAccessCache } from "../gmaRelease";
import { downloadGmaTemplate, exportGma, runGma } from "../gmaApi";
import { Header } from "@/components/layout/Header";
import { GmaAccessGate } from "@/components/vivasense/gma/GmaAccessGate";

const fetchMock = vi.fn();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  resetGmaAccessCache();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  session.current = null;
  auth.user = null;
});
afterEach(() => vi.unstubAllEnvs());

describe("server-decided GMA access (frontend is not the security boundary)", () => {
  it("signed-out users are denied without contacting the server", async () => {
    expect(await checkGmaAccess()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks the backend with the user's bearer token and accepts only an explicit authorisation", async () => {
    session.current = { access_token: "tok-admin" };
    fetchMock.mockResolvedValueOnce(json(200, { authorised: true, access_mode: "admin" }));
    expect(await checkGmaAccess()).toMatchObject({ authorised: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/analysis\/generation-mean\/access$/);
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok-admin");
  });

  it.each([
    ["403 not authorised", () => json(403, { detail: { code: "gma_not_authorised", message: "no" } })],
    ["401 invalid session", () => json(401, { detail: { code: "authentication_required", message: "no" } })],
    ["404 module disabled", () => json(404, { detail: "Not Found" })],
    ["503 access not configured", () => json(503, { detail: { code: "gma_access_not_configured", message: "x" } })],
    ["200 without authorised=true", () => json(200, { authorised: false })],
  ])("denies on %s", async (_n, res) => {
    session.current = { access_token: "tok-user" };
    fetchMock.mockResolvedValueOnce(res());
    expect(await checkGmaAccess()).toBeNull();
  });

  it("denies on network failure", async () => {
    session.current = { access_token: "tok" };
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await checkGmaAccess()).toBeNull();
  });

  it("every call re-asks the server (Phase IV, audit GMA-11: no client-side cache)", async () => {
    session.current = { access_token: "tok-admin" };
    const body = { authorised: true, access_mode: "admin",
      access_policy: "administrators_in_allowlist", user_id: "11111111-1111-1111-1111-111111111111" };
    fetchMock.mockResolvedValueOnce(json(200, body)).mockResolvedValueOnce(json(200, body));
    const r1 = await checkGmaAccess();
    const r2 = await checkGmaAccess();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(r1).toMatchObject({ access_policy: "administrators_in_allowlist",
      user_id: "11111111-1111-1111-1111-111111111111" });
    expect(r2).toEqual(r1);
  });

  it("VITE_GMA_ENABLED=false is a client kill switch", async () => {
    vi.stubEnv("VITE_GMA_ENABLED", "false");
    session.current = { access_token: "tok-admin" };
    expect(await checkGmaAccess()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("every GMA request carries the session token", () => {
  beforeEach(() => {
    session.current = { access_token: "tok-admin" };
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
  });

  it("analysis, export and template download", async () => {
    fetchMock.mockImplementation(async () => json(200, {}));
    await runGma({ mode: "summary", records: [], mapping: { generation: "G" }, traits: [], generation_labels: {} } as never);
    fetchMock.mockImplementation(async () => new Response("x", { status: 200 }));
    await exportGma({} as never, "word");
    await downloadGmaTemplate("raw");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [, init] of fetchMock.mock.calls) expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok-admin");
    expect(String(fetchMock.mock.calls[2][0])).toMatch(/\/analysis\/generation-mean\/templates\/raw$/);
  });
});

describe("navigation visibility and direct navigation", () => {
  it("the header link is hidden for a signed-in non-administrator", async () => {
    auth.user = { id: "u1" };
    session.current = { access_token: "tok-user" };
    fetchMock.mockResolvedValue(json(403, { detail: { code: "gma_not_authorised", message: "no" } }));
    render(<MemoryRouter><Header /></MemoryRouter>);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("header-gma")).toBeNull();
  });

  it("the header link appears only after the server confirms administrator access", async () => {
    auth.user = { id: "owner" };
    session.current = { access_token: "tok-admin" };
    fetchMock.mockResolvedValue(json(200, { authorised: true, access_mode: "admin" }));
    render(<MemoryRouter><Header /></MemoryRouter>);
    expect(await screen.findByTestId("header-gma")).toHaveTextContent("Research Preview");
  });

  it("direct navigation is rejected unless authorised", () => {
    const { rerender } = render(<GmaAccessGate state="denied" onBack={() => undefined}><p>GMA CONTENT</p></GmaAccessGate>);
    expect(screen.getByTestId("gma-access-denied")).toBeInTheDocument();
    expect(screen.queryByText("GMA CONTENT")).toBeNull();
    rerender(<GmaAccessGate state="checking" onBack={() => undefined}><p>GMA CONTENT</p></GmaAccessGate>);
    expect(screen.queryByText("GMA CONTENT")).toBeNull();
    rerender(<GmaAccessGate state="authorised" onBack={() => undefined}><p>GMA CONTENT</p></GmaAccessGate>);
    expect(screen.getByText("GMA CONTENT")).toBeInTheDocument();
  });
});
