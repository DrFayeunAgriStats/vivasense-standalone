import { useEffect, useState } from "react";
import { vivaSenseRequest } from "@/services/vivasenseApiClient";
import { supabase } from "@/integrations/supabase/client";

/** Generation Mean Analysis release control (Phase III: restricted research preview).
 *
 * Visibility is decided by the BACKEND: the client asks GET /analysis/generation-mean/access with the signed-in
 * user's Supabase token, and the server answers 200 only for a VivaSense platform administrator (existing
 * profiles.is_admin / is_platform_admin role). Every GMA endpoint, the exports included, enforces the same check
 * server-side; hiding the navigation is a convenience, not the security boundary.
 *
 * VITE_GMA_ENABLED=false is a client kill switch that hides GMA regardless of the server.
 */
export const gmaClientSwitchOn = () => import.meta.env.VITE_GMA_ENABLED !== "false";

export { gmaReadinessBanner, gmaReadinessNotice } from "./gmaDisclosure";

export type GmaAccessState = "checking" | "authorised" | "denied";

export interface GmaAccessInfo {
  authorised: boolean;
  access_mode: string;
  experimental_small_sample_available?: boolean;
}

/** The signed-in user's Supabase access token, or undefined when signed out. */
export async function gmaAuthToken(): Promise<string | undefined> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? undefined;
  } catch {
    return undefined;
  }
}

let cached: { token: string; at: number; result: GmaAccessInfo | null } | null = null;
const CACHE_MS = 60_000;

/** Server-side access check. Any failure (401, 403, 404 when the module is off, network) means "denied". */
export async function checkGmaAccess(): Promise<GmaAccessInfo | null> {
  if (!gmaClientSwitchOn()) return null;
  const token = await gmaAuthToken();
  if (!token) return null;
  if (cached && cached.token === token && Date.now() - cached.at < CACHE_MS) return cached.result;
  let result: GmaAccessInfo | null = null;
  try {
    const r = await vivaSenseRequest<GmaAccessInfo>("/analysis/generation-mean/access", { authToken: token, timeoutMs: 15000 });
    result = r?.authorised === true ? r : null;
  } catch {
    result = null;
  }
  cached = { token, at: Date.now(), result };
  return result;
}

export function resetGmaAccessCache() {
  cached = null;
}

/** React hook: re-checks whenever the signed-in user changes. */
export function useGmaAccess(userId: string | null | undefined): { state: GmaAccessState; info: GmaAccessInfo | null } {
  const [res, setRes] = useState<{ state: GmaAccessState; info: GmaAccessInfo | null }>({ state: "checking", info: null });
  useEffect(() => {
    let live = true;
    if (!userId || !gmaClientSwitchOn()) {
      setRes({ state: "denied", info: null });
      return;
    }
    setRes({ state: "checking", info: null });
    checkGmaAccess().then((info) => {
      if (live) setRes({ state: info ? "authorised" : "denied", info });
    });
    return () => { live = false; };
  }, [userId]);
  return res;
}
