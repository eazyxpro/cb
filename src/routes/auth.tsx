import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { authHeaders } from "@/components/AuthGate";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [{ title: "Admin sign-in — Coyn Booster" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminSignIn,
});

const googleOAuthEnabled = import.meta.env.VITE_ENABLE_GOOGLE_OAUTH === "true";

function AdminSignIn() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function verifyExistingSession() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) return;

        const response = await fetch("/api/admin-session", {
          headers: await authHeaders(),
        });

        if (response.ok) {
          await navigate({ to: "/cb-control-no-acces" });
          return;
        }

        if (response.status === 401 || response.status === 403) {
          const { error: signOutError } = await supabase.auth.signOut();
          if (signOutError) throw signOutError;
          if (active) setMessage("This Google account is not permitted to access admin controls.");
          return;
        }

        if (active)
          setMessage(
            `Admin access could not be verified (HTTP ${response.status}). Please try again later.`,
          );
      } catch (error) {
        if (active)
          setMessage(error instanceof Error ? error.message : "Admin access verification failed.");
      } finally {
        if (active) setChecking(false);
      }
    }

    void verifyExistingSession();
    return () => {
      active = false;
    };
  }, [navigate]);

  async function signInWithGoogle() {
    setMessage("");
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth` },
      });
      if (error) throw error;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Google sign-in could not be started.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-[70vh] place-items-center px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-border/70 bg-card/80 p-8 text-center">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
          <LockKeyhole className="h-6 w-6" />
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Private admin access
        </p>
        <h1 className="mt-2 text-2xl font-bold">Sign in with Google</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Only accounts authorized by Coyn Booster&apos;s server-side admin check can enter the
          control portal. Public registration is not offered here.
        </p>

        {checking ? (
          <p className="mt-6 text-sm text-muted-foreground">Checking your session…</p>
        ) : googleOAuthEnabled ? (
          <button
            type="button"
            onClick={signInWithGoogle}
            disabled={busy}
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Redirecting to Google…" : "Continue with Google"}
          </button>
        ) : (
          <p className="mt-6 rounded-xl border border-border p-3 text-sm text-muted-foreground">
            Google sign-in is disabled. Set VITE_ENABLE_GOOGLE_OAUTH=true and configure Google in
            Supabase Auth to enable it.
          </p>
        )}

        {message && (
          <p role="alert" className="mt-4 rounded-xl border border-destructive/40 p-3 text-sm">
            {message}
          </p>
        )}
        <Link
          to="/"
          className="mt-6 inline-flex rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          Return to dashboard preview
        </Link>
      </section>
    </main>
  );
}
