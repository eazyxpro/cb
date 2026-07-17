import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set new password — RFG AI Chart Scanner" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // Supabase parses the recovery hash on load; we just wait for a session.
    let unsub: (() => void) | undefined;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    unsub = () => sub.subscription.unsubscribe();
    // Give a fallback in case the hash isn't recognized
    const t = setTimeout(() => setReady((r) => r || false), 1500);
    return () => {
      unsub?.();
      clearTimeout(t);
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (password.length < 8) {
      setErr("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setErr("Passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErr(error.message);
      } else {
        setDone(true);
        setTimeout(() => navigate({ to: "/" }), 1200);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md items-center px-6 py-12">
      <div className="w-full">
        <Link
          to="/"
          className="mb-8 flex items-center justify-center gap-2 font-display text-xl font-bold"
        >
          <span className="relative grid h-11 w-11 place-items-center">
            <span aria-hidden className="absolute inset-0 rounded-full bg-primary/30 blur-lg animate-pulse" />
            <img
              src="/frg-logo.png"
              alt="RFG AI Chart Scanner"
              className="relative h-11 w-11 object-contain"
              style={{ filter: "drop-shadow(0 0 8px oklch(0.78 0.16 155 / 0.8))" }}
            />
          </span>
          <span>
            RFG <span className="text-primary">AI</span>
          </span>
        </Link>

        <div className="glass rounded-2xl p-6">
          <h1 className="text-xl font-semibold">Set a new password</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a strong password you don't use anywhere else.
          </p>

          {done ? (
            <div className="mt-5 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm text-primary">
              Password updated. Redirecting…
            </div>
          ) : !ready ? (
            <div className="mt-5 text-center text-sm text-muted-foreground">
              Verifying reset link…
            </div>
          ) : (
            <form onSubmit={submit} className="mt-5 space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">New password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  placeholder="••••••••"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Confirm password
                </label>
                <input
                  type="password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  placeholder="••••••••"
                />
              </div>
              {err && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                  {err}
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="glow-primary w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {busy ? "Saving…" : "Update password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
