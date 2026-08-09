import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  birth_date: string | null;
  country: string | null;
  timezone: string | null;
  locale?: string | null;
  plan: "free" | "pro" | "premium";
  credits: number;
  created_at?: string | null;
  last_sign_in_at?: string | null;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  role: "owner" | "admin" | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<"owner" | "admin" | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchRole = useCallback(async (userId: string) => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const roles = (data ?? []).map((r) => r.role);
    setRole(roles.includes("owner") ? "owner" : roles.includes("admin") ? "admin" : null);
  }, []);

  const fetchProfile = useCallback(async (userId: string, currentUser?: User | null) => {
    const { data } = await supabase
      .from("profiles")
      .select("id, email, full_name, display_name, avatar_url, birth_date, country, timezone, locale, plan, credits, created_at, last_sign_in_at")
      .eq("id", userId)
      .maybeSingle();
    if (data) {
      setProfile(data as Profile);
      return;
    }

    const email = currentUser?.email ?? null;
    const fullName =
      (currentUser?.user_metadata?.full_name as string | undefined) ??
      (email ? email.split("@")[0] : "Usuário");
    const { data: created } = await supabase
      .from("profiles")
      .insert({ id: userId, email, full_name: fullName })
      .select("id, email, full_name, display_name, avatar_url, birth_date, country, timezone, locale, plan, credits, created_at, last_sign_in_at")
      .maybeSingle();
    if (created) setProfile(created as Profile);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id, user);
  }, [user, fetchProfile]);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        setTimeout(() => {
          fetchProfile(newSession.user.id, newSession.user);
          fetchRole(newSession.user.id);
          if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
            // Log login and, if there is a pending ?ref code from signup, redeem it.
            void import("@/lib/activity.functions").then(({ logActivity }) =>
              logActivity({
                data: {
                  category: "auth",
                  event: "auth.signed_in",
                  description: "Sessão iniciada",
                },
              }).catch(() => undefined),
            );
            try {
              const pending = window.localStorage.getItem("blogai_pending_invite");
              if (pending) {
                void import("@/lib/invites.functions").then(({ redeemInviteCode }) =>
                  redeemInviteCode({ data: { code: pending } })
                    .catch(() => undefined)
                    .finally(() => window.localStorage.removeItem("blogai_pending_invite")),
                );
              }
            } catch {
              /* ignore */
            }
          }
        }, 0);
      } else {
        setProfile(null);
        setRole(null);
      }
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session: existing } }) => {
      setSession(existing);
      setUser(existing?.user ?? null);
      if (existing?.user) {
        fetchProfile(existing.user.id, existing.user);
        fetchRole(existing.user.id);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile, fetchRole]);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    const redirectUrl = `${window.location.origin}/dashboard`;
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: { full_name: fullName },
      },
    });
    return { error: error?.message ?? null };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/dashboard`,
    });
    if (result.error) return { error: result.error.message ?? "Erro ao entrar com Google" };
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setRole(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        isAdmin: role !== null,
        role,
        loading,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
