import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { AuthGate, authHeaders } from "@/components/AuthGate";
import { Check } from "lucide-react";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/subscribe")({
  head: () => ({
    meta: [{ title: "Upgrade — RFG AI Chart Scanner" }],
  }),
  component: () => (
    <AuthGate>
      <SubscribePage />
    </AuthGate>
  ),
});

const PLANS = [
  {
    id: "pro" as const,
    name: "Pro",
    price: "$14.99/mo",
    features: ["20 scans per day", "Full AI analysis", "Saved analysis history", "Priority processing over free users", "Full dashboard access"],
  },
  {
    id: "elite" as const,
    name: "Elite",
    price: "$99/mo",
    features: ["Unlimited scans", "Highest-priority processing", "Advanced AI analysis", "Unlimited saved history", "Early access to new features", "Premium support"],
    featured: true,
  },
];

function statusMessage(status: string | null): { text: string; tone: "success" | "error" | "info" } | null {
  if (!status) return null;
  if (status === "success") return { text: "Payment confirmed — your plan is now active.", tone: "success" };
  if (status === "failed") return { text: "Payment could not be verified. If you were charged, contact support.", tone: "error" };
  if (status === "missing_reference") return { text: "Something went wrong starting the checkout. Please try again.", tone: "error" };
  return { text: "Something went wrong. Please try again or contact support.", tone: "error" };
}

function SubscribePage() {
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [refundPolicyAccepted, setRefundPolicyAccepted] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setStatus(params.get("status"));
  }, []);

  const subscribe = async (plan: "pro" | "elite") => {
    setError(null);
    if (!refundPolicyAccepted) {
      setError("Accept the refund policy before continuing to payment.");
      return;
    }
    setBusyPlan(plan);
    try {
      const auth = await authHeaders();
      const res = await fetch("/api/paystack-checkout", {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ plan, acceptRefundPolicy: true }),
      });
      if (!res.ok) {
        setError(await res.text());
        setBusyPlan(null);
        return;
      }
      const data = await res.json();
      window.location.href = data.authorizationUrl;
    } catch (e) {
      setError((e as Error).message);
      setBusyPlan(null);
    }
  };

  const msg = statusMessage(status);

  return (
    <main className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Upgrade your <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">scanner</span>
        </h1>
        <p className="mt-3 text-sm text-muted-foreground sm:text-base">
          Keep full access to your strategy-driven AI chart analysis. Cancel anytime.
        </p>
      </div>

      {msg && (
        <div className={`mx-auto mt-6 max-w-2xl rounded-lg border px-4 py-3 text-sm ${msg.tone === "success" ? "border-bull/40 bg-bull/10 text-bull" : "border-destructive/40 bg-destructive/10 text-destructive"}`}>
          {msg.text}
        </div>
      )}
      {error && (
        <div className="mx-auto mt-6 max-w-2xl rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>
      )}

      <div className="mx-auto mt-10 grid max-w-3xl gap-6 sm:grid-cols-2">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`glass rounded-2xl p-6 ${plan.featured ? "border-primary/50 shadow-[0_0_40px_-10px] shadow-primary/30" : ""}`}
          >
            <div className="mb-1 text-sm font-medium text-muted-foreground">{plan.name}</div>
            <div className="mb-4 text-3xl font-bold">{plan.price}</div>
            <ul className="mb-6 space-y-2 text-sm">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="text-muted-foreground">{f}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => subscribe(plan.id)}
              disabled={busyPlan !== null}
              className="w-full rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              {busyPlan === plan.id ? "Redirecting to Paystack…" : `Subscribe to ${plan.name}`}
            </button>
          </div>
        ))}
      </div>

      <label className="mx-auto mt-8 flex max-w-3xl items-start gap-3 rounded-lg border bg-surface/50 p-4 text-sm text-muted-foreground">
        <input
          type="checkbox"
          checked={refundPolicyAccepted}
          onChange={(event) => setRefundPolicyAccepted(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
        />
        <span>
          I understand that used purchased scan credits or tokens are not refundable. Unused purchased credits or tokens may be considered for a refund under the RFG refund policy. I agree to the <Link to="/legal/terms" className="font-medium text-primary underline underline-offset-2">Terms of Service</Link>.
        </span>
      </label>

      <p className="mx-auto mt-8 max-w-2xl text-center text-xs text-muted-foreground">
        Payments are processed securely by Paystack. You'll be redirected to Paystack's checkout page to complete payment, then brought back here.
      </p>
    </main>
  );
}
