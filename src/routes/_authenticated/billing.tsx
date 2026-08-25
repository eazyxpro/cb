import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CreditCard, ReceiptText, ShieldCheck } from "lucide-react";
import { authHeaders } from "@/components/AuthGate";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: "Billing - Eazy X Capital" }] }),
  component: BillingPage,
});

type Payment = {
  id: string;
  provider_reference: string | null;
  product_code: string;
  amount_usd: number;
  amount_zar: number;
  status: string;
  verified_at: string | null;
  created_at: string;
};

type BillingSummary = {
  planCode: string;
  subscriptionStatus: string;
  subscriptionActive: boolean;
  subscriptionExpiresAt: string | null;
  nextBillingDate: string | null;
  trialEndsAt: string | null;
  trialActive: boolean;
  payments: Payment[];
};

function dateLabel(value: string | null) {
  return value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value))
    : "Not scheduled";
}

function planLabel(planCode: string) {
  if (planCode === "signals") return "Signals";
  if (planCode === "pro") return "Pro";
  if (planCode === "elite") return "Elite";
  return "Free trial";
}

function BillingPage() {
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = async () => {
    try {
      setError(null);
      const response = await fetch("/api/billing-summary", { headers: await authHeaders() });
      if (!response.ok) throw new Error(await response.text());
      setSummary((await response.json()) as BillingSummary);
    } catch (loadError) {
      setError((loadError as Error).message || "Unable to load billing information.");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const cancel = async () => {
    if (
      !window.confirm(
        "Cancel renewal? Your current plan will remain available until the end of this billing period.",
      )
    )
      return;
    setCancelling(true);
    try {
      const response = await fetch("/api/cancel-subscription", {
        method: "POST",
        headers: await authHeaders(),
      });
      if (!response.ok) throw new Error(await response.text());
      await load();
    } catch (cancelError) {
      setError((cancelError as Error).message || "Unable to cancel subscription.");
    } finally {
      setCancelling(false);
    }
  };

  if (!summary && !error) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-6xl items-center justify-center px-4">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-primary">Account</p>
          <h1 className="mt-1 font-display text-3xl font-bold">Billing and subscription</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Manage your Eazy X Capital access and review every Paystack payment.
          </p>
        </div>
        <a
          href="/subscribe"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          <CreditCard className="h-4 w-4" /> Change plan
        </a>
      </div>

      {error && (
        <div className="mt-6 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {summary && (
        <>
          <section className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-lg border bg-surface/50 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Current plan
              </p>
              <p className="mt-2 text-2xl font-bold">{planLabel(summary.planCode)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {summary.subscriptionStatus.replaceAll("_", " ")}
              </p>
            </div>
            <div className="rounded-lg border bg-surface/50 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {summary.trialActive ? "Trial ends" : "Next billing date"}
              </p>
              <p className="mt-2 text-2xl font-bold">
                {dateLabel(summary.trialActive ? summary.trialEndsAt : summary.nextBillingDate)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {summary.trialActive
                  ? "Choose a plan before your trial ends."
                  : "Your paid access is valid through this date."}
              </p>
            </div>
            <div className="rounded-lg border bg-surface/50 p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Payment protection
              </p>
              <div className="mt-2 flex items-center gap-2 text-lg font-bold">
                <ShieldCheck className="h-5 w-5 text-primary" /> Paystack secured
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Payments are processed by Paystack. Eazy X Capital does not store card details.
              </p>
            </div>
          </section>

          {summary.subscriptionActive && (
            <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-5">
              <div>
                <h2 className="font-semibold">Need to stop renewal?</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Cancellation keeps your current access until{" "}
                  {dateLabel(summary.subscriptionExpiresAt)}.
                </p>
              </div>
              {summary.subscriptionStatus === "cancel_at_period_end" ? (
                <span className="text-sm font-semibold text-amber-300">Cancellation scheduled</span>
              ) : (
                <button
                  onClick={cancel}
                  disabled={cancelling}
                  className="rounded-md border border-amber-500/50 px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-500/10 disabled:opacity-50"
                >
                  {cancelling ? "Cancelling..." : "Cancel renewal"}
                </button>
              )}
            </section>
          )}

          <section className="mt-8 overflow-hidden rounded-lg border">
            <div className="flex items-center gap-2 border-b bg-surface/50 px-5 py-4">
              <ReceiptText className="h-5 w-5 text-primary" />
              <h2 className="font-semibold">Payment history</h2>
            </div>
            {summary.payments.length === 0 ? (
              <p className="px-5 py-8 text-sm text-muted-foreground">
                No payments have been recorded for this account yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-5 py-3 font-medium">Date</th>
                      <th className="px-5 py-3 font-medium">Plan</th>
                      <th className="px-5 py-3 font-medium">Amount</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.payments.map((payment) => (
                      <tr key={payment.id} className="border-b last:border-0">
                        <td className="px-5 py-4">
                          {dateLabel(payment.verified_at ?? payment.created_at)}
                        </td>
                        <td className="px-5 py-4 capitalize">{payment.product_code}</td>
                        <td className="px-5 py-4">${Number(payment.amount_usd).toFixed(2)}</td>
                        <td className="px-5 py-4 capitalize">{payment.status}</td>
                        <td className="px-5 py-4 font-mono text-xs text-muted-foreground">
                          {payment.provider_reference ?? "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-6 rounded-lg border bg-surface/50 p-5">
            <h2 className="font-semibold">Refund policy</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Used purchased scan credits or tokens are not refundable. Unused purchased credits or
              tokens may be considered for a refund according to the Eazy X Capital business rules.
              Refund-policy acceptance is required before payment.
            </p>
            <a
              href="/legal/terms"
              className="mt-3 inline-flex text-sm font-medium text-primary hover:underline"
            >
              Read full terms
            </a>
          </section>
        </>
      )}
    </main>
  );
}
