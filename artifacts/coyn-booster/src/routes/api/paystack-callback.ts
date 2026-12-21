import { createFileRoute } from "@tanstack/react-router";
import { activateSubscriptionFromReference } from "@/lib/subscription-activation.server";

// Paystack redirects the customer's BROWSER here after checkout. This is
// for fast UX feedback only — the webhook (paystack-webhook.ts) is the
// authoritative source of truth and will also fire, usually within
// seconds. activateSubscriptionFromReference() is safe to call from both.
export const Route = createFileRoute("/api/paystack-callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const reference = url.searchParams.get("reference") || url.searchParams.get("trxref");
        const appUrl = (
          process.env.VITE_PUBLIC_APP_URL ||
          process.env.APP_URL ||
          url.origin
        ).replace(/\/$/, "");

        if (!reference) {
          return Response.redirect(`${appUrl}/subscribe?status=missing_reference`, 302);
        }

        try {
          const result = await activateSubscriptionFromReference(reference);
          return Response.redirect(
            `${appUrl}/subscribe?status=${result.ok ? "success" : "failed"}`,
            302,
          );
        } catch (e) {
          return Response.redirect(`${appUrl}/subscribe?status=error`, 302);
        }
      },
    },
  },
});
