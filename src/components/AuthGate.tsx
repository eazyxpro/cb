import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

type Status = "loading" | "anon" | "pending" | "rejected" | "suspended" | "approved";

export function useAuthStatus() {
  const [status, setStatus] = useState<Status>("loading");
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function check() {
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
      const { data: profile } = await supabase
        .from("profiles")
        .select("status")
        .eq("id", userData.user.id)
        .maybeSingle();
      if (cancelled) return;
      const s = (profile?.status as Status | undefined) ?? "pending";
      setStatus(s === "approved" || s === "pending" || s === "rejected" || s === "suspended" ? s : "pending");
    }
    void check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void check();
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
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

  if (status === "anon") {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-2xl font-bold">Sign in to continue</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          RFG Chart Scanner is available to approved members only.
        </p>
        <Link
          to="/auth"
          className="mt-6 inline-flex glow-primary rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Sign in / Create account
        </Link>
      </div>
    );
  }

  if (status === "pending") {
    return <PendingState />;
  }

  if (status === "rejected") {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-destructive">Access denied</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account request was not approved. Contact the administrator if this is a mistake.
        </p>
      </div>
    );
  }

  if (status === "suspended") {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-destructive">Account suspended</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account has been temporarily suspended. Contact the administrator.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}

function PendingState() {
  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/auth";
  };
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
      </div>
      <h1 className="mt-4 text-2xl font-bold">Waiting for approval</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your account has been created and is pending administrator approval. You'll get access as
        soon as it's reviewed.
      </p>
      <button
        onClick={handleSignOut}
        className="mt-6 rounded-md border px-4 py-2 text-sm hover:bg-accent"
      >
        Sign out
      </button>
    </div>
  );
}

export async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
