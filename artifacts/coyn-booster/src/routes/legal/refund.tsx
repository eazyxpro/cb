import { createFileRoute } from "@tanstack/react-router";
import { LegalLayout } from "@/components/LegalLayout";

export const Route = createFileRoute("/legal/refund")({
  head: () => ({ meta: [{ title: "Refund Policy — Coyn Booster" }] }),
  component: RefundPage,
});

function RefundPage() {
  return (
    <LegalLayout title="Refund Policy" updated="20 July 2026">
      <p>
        This Refund Policy explains how Coyn Booster handles subscriptions and billing
        issues.
      </p>
      <h2>1. Scan Packs</h2>
      <p>
        Used scan credits are not refundable. Unused scan credits may be reviewed case-by-case if
        you contact support with your payment reference and account email.
      </p>
      <h2>2. Monthly Subscriptions</h2>
      <p>
        Pro and Elite subscriptions provide account access for the billing period purchased.
        Cancelling stops future renewals but does not automatically refund the active period already
        delivered.
      </p>
      <h2>3. Failed or Duplicate Payments</h2>
      <p>
        If Paystack shows a failed, duplicate, or disputed charge, contact eazyxpro@support.com with
        your Paystack reference, account email, plan, and date of payment.
      </p>
      <h2>4. No Trading Outcome Refunds</h2>
      <p>
        Coyn Booster provides an educational dashboard preview and optional chart analysis only. Trading losses, missed trades, or market
        outcomes are not grounds for a refund.
      </p>
      <h2>5. Support Path</h2>
      <p>
        Refund requests are handled through Coyn Booster support. We may ask for proof of payment and
        account ownership before reviewing a request.
      </p>
    </LegalLayout>
  );
}
