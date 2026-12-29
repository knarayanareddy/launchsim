import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  plan_tier: string;
  simulations_run: number;
  credits_remaining: number;
  onboarding_completed: boolean;
  user_type: string | null;
  referral_code: string;
  referred_by: string | null;
  total_referrals: number;
  is_admin: boolean;
  is_suspended: boolean;
  email_prefs: {
    simulation_complete: boolean;
    credit_warnings: boolean;
    product_updates: boolean;
  };
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  isLoading: true,
  signOut: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const mountedRef = useRef(true);
  const activeUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchProfile = async (userId: string) => {
    try {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();
      // Ignore late responses for a previous user (after sign-out or switch).
      if (mountedRef.current && activeUserIdRef.current === userId) {
        setProfile(data ? { ...data, email_prefs: data.email_prefs as Profile["email_prefs"] } : null);
      }
    } catch (e) {
      console.error("Profile fetch error:", e);
      if (mountedRef.current && activeUserIdRef.current === userId) setProfile(null);
    }
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id);
  };

  /** Returns true when the profile was refreshed after applying a referral. */
  const processReferral = async (userId: string): Promise<boolean> => {
    const refCode = localStorage.getItem("launchsim_ref");
    if (!refCode) return false;
    try {
      const { data, error } = await supabase.functions.invoke("process-referral", {
        body: { referral_code: refCode },
      });
      if (!error && data?.success) {
        localStorage.removeItem("launchsim_ref");
        await fetchProfile(userId);
        return true;
      }
      if (data?.already_processed) {
        localStorage.removeItem("launchsim_ref");
        await fetchProfile(userId);
        return true;
      }
    } catch (e) {
      console.error("Referral processing error:", e);
    }
    return false;
  };

  useEffect(() => {
    let active = true;
    let initialHandled = false;

    const handleSession = async (
      nextSession: Session | null,
      processReferralOnSignIn: boolean
    ) => {
      if (!active) return;
      const userId = nextSession?.user?.id ?? null;
      activeUserIdRef.current = userId;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (!userId) {
        if (active) {
          setProfile(null);
          setIsLoading(false);
        }
        return;
      }
      let refreshed = false;
      if (processReferralOnSignIn) {
        refreshed = await processReferral(userId);
      }
      if (!refreshed) await fetchProfile(userId);
      if (active && activeUserIdRef.current === userId) setIsLoading(false);
    };

    // Set up the auth listener first. Newer supabase-js emits INITIAL_SESSION
    // here, so getSession() below only acts as a fallback when it does not.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (event === "INITIAL_SESSION") {
          if (initialHandled) return;
          initialHandled = true;
          void handleSession(nextSession, false);
          return;
        }
        // Keep the callback non-async: supabase-js warns when the listener
        // returns a promise, so run async profile/referral work separately.
        void handleSession(nextSession, event === "SIGNED_IN");
      }
    );

    // Fallback for clients/environments that do not emit INITIAL_SESSION.
    supabase.auth.getSession().then(({ data: { session: nextSession } }) => {
      if (initialHandled) return;
      initialHandled = true;
      void handleSession(nextSession, false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signOut = async () => {
    activeUserIdRef.current = null;
    await supabase.auth.signOut();
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, isLoading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};
