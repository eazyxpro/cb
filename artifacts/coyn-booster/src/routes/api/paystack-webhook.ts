import { createFileRoute } from "@tanstack/react-router";
import { verifyWebhookSignature } from "@/lib/paystack.server";
import { activateSubscriptionFromReference } from "@/lib/subscription-activation.server";

export const Route = createFileRoute("/api/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Must read the RAW body for signature verification — parsing to
        // JSON first and re-stringifying can produce different bytes
        // (key order, whitespace) and silently break every signature check.
        const rawBody = await request.text();
        const signature = request.headers.get("x-paystack-signature");

        const isValid = await verifyWebhookSignature(rawBody, signature);
        if (!isValid) {
          return new Response("Invalid signature", { status: 401 });
        }

        let event: { event?: string; data?: { reference?: string } };
        try {
          event = JSON.parse(rawBody);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }

        // Always return 200 quickly once the signature is valid, even for
        // event types we don't act on — Paystack retries on non-2xx, and
        // we don't want retries for events that were never going to change
        // anything.
        if (event.event !== "charge.success" || !event.data?.reference) {
          return new Response("ok", { status: 200 });
        }

        try {
          await activateSubscriptionFromReference(event.data.reference);
        } catch (e) {
          // Log-worthy, but still ack — Paystack isn't the place to surface
          // this, and repeated retries won't fix a code-level failure.
          console.error("[paystack-webhook] activation failed:", (e as Error).message);
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
