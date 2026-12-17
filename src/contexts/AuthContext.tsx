import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { setVivaSenseUser } from "@/services/featureMode";
import { API_BASE } from "@/services/apiConfig";
import { requestWithResilience, setApiSessionProvider } from "@/services/httpClient";
import type { User, Session } from "@supabase/supabase-js";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  institution: string | null;
  position: string | null;
  research_area: string | null;
  country: string | null;
  login_count: number | null;
  last_login: string | null;
  is_admin: boolean;
  created_at: string | null;
  updated_at: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  loading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();
    setProfile(data as Profile | null);
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          // Identity for the backend pilot-access gate — set synchronously so
          // it is in localStorage before any analysis request can be issued.
          setVivaSenseUser(session.user.email ?? session.user.id);
          setTimeout(() => fetchProfile(session.user.id), 0);
        } else {
          setProfile(null);
          setVivaSenseUser(null);
        }
        setLoading(false);
      }
    );

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        setVivaSenseUser(session.user.email ?? session.user.id);
        fetchProfile(session.user.id);
      } else {
        setVivaSenseUser(null);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);


  // SEC-01: the VivaSense API receives the current session token on every request (see httpClient.ts)
  useEffect(() => {
    setApiSessionProvider(
      async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
      async () => (await supabase.auth.refreshSession()).data.session?.access_token ?? null,
    );
    return () => setApiSessionProvider(null);
  }, []);

  const signOut = async () => {
    // SEC-01 S1.4.3: remove this user's datasets and results from the analysis server before the session ends
    try {
      await requestWithResilience(`${API_BASE}/upload/revoke-all`, { method: "POST", timeoutMs: 5000, retries: 0 });
    } catch {
      // best effort: entries also expire on their own (30 min idle, 2 h absolute)
    }
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
    setVivaSenseUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}
