import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getDemoSession, setDemoSession } from "../services/demo-session";
import { isSupabaseConfigured, supabase } from "../services/supabase";

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [demoSession, setDemoSessionState] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void getDemoSession().then(value => {
      if (!active) return;
      setDemoSessionState(value);
      if (!supabase) setLoading(false);
    }).catch(() => { if (active && !supabase) setLoading(false); });

    if (!supabase) return () => { active = false; };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession) {
        setDemoSessionState(false);
        void setDemoSession(false).catch(() => undefined);
      }
      setLoading(false);
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (!error) setSession(data.session);
      setLoading(false);
    }).catch(() => { if (active) setLoading(false); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const startDemo = useCallback(async () => {
    await setDemoSession(true);
    setDemoSessionState(true);
  }, []);
  const endSession = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
    }
    await setDemoSession(false);
    setSession(null);
    setDemoSessionState(false);
  }, []);

  return {
    session, demoSession,
    isAuthenticated: Boolean(session),
    hasAccess: Boolean(session) || demoSession,
    loading,
    configured: isSupabaseConfigured,
    startDemo, endSession,
    displayName: String(session?.user.user_metadata?.nome ?? session?.user.email ?? "Visitante"),
  };
}
