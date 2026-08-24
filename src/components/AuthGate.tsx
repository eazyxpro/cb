import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuroraLanding } from "@/components/landing/AuroraLanding";

type Status = "loading" | "anon" | "approved";

export async function authHeaders(): Promise<Record<string, string>> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  const accessToken = data.session?.access_token;
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export function useAuthStatus() {
  const [status, setStatus] = useState<Status>("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (cancelled) return;
        if (!userData.user) {
          setStatus("anon");
          setUserId(null);
          setEmail(null);
          return;
        }
        setUserId(userData.user.id);
        setEmail(userData.user.email ?? null);
        if (cancelled) return;
        setStatus("approved");
      } catch (e) {
        if (cancelled) return;
        console.error("[Auth] Supabase client misconfigured:", (e as Error).message);
        setStatus("anon");
      }
    }
    void check();
    let unsubscribe: (() => void) | undefined;
    try {
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          void check();
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    } catch (e) {
      console.error("[Auth] Supabase auth listener unavailable:", (e as Error).message);
    }
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return { status, userId, email };
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuthStatus();

  if (status === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (status === "anon") return <AuroraLanding />;

  return <>{children}</>;
}
