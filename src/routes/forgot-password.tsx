import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset password — RFG AI Chart Scanner" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) setErr(error.message);
      else setSent(true);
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
          <h1 className="text-xl font-semibold">Forgot your password?</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter the email you used to sign up. We'll send you a link to set a new password.
          </p>

          {sent ? (
            <div className="mt-5 rounded-md border border-primary/40 bg-primary/10 p-3 text-sm text-primary">
              Check your inbox for the reset link. It expires in 1 hour.
            </div>
          ) : (
            <form onSubmit={submit} className="mt-5 space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  placeholder="you@example.com"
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
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}

          <div className="mt-5 text-center text-xs text-muted-foreground">
            <Link to="/auth" className="hover:text-foreground">
              Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
