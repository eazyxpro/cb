import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";
import {
  getChargeAmountMinorUnits,
  initializeTransaction,
  PLAN_PRICES_USD,
} from "@/lib/paystack.server";

export const Route = createFileRoute("/api/paystack-checkout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (e) {
          if (e instanceof Response) return e;
          return new Response(
            `Could not authorize this request: ${(e as Error).message ?? "unknown error"}`,
            { status: 500 },
          );
        }

        const body = (await request.json()) as { plan?: string; acceptRefundPolicy?: boolean };
        const plan = body.plan;
        if (plan !== "pro" && plan !== "elite" && plan !== "scan_pack" && plan !== "signals") {
          return new Response("plan must be 'scan_pack', 'signals', 'pro', or 'elite'", {
            status: 400,
          });
        }
        if (body.acceptRefundPolicy !== true) {
          return new Response("You must accept the refund policy before continuing to payment.", {
            status: 400,
          });
        }
        // Price is looked up server-side from PLAN_PRICES_USD — the client
        // only ever sends which plan, never an amount.
        void PLAN_PRICES_USD[plan];

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("email")
          .eq("id", userId)
          .maybeSingle();
        const email = profile?.email;
        if (!email) return new Response("No email on file for this account", { status: 400 });

        const requestUrl = new URL(request.url);
        const appUrl = (
          process.env.VITE_PUBLIC_APP_URL ||
          process.env.APP_URL ||
          requestUrl.origin
        ).replace(/\/$/, "");

        const reference = `rfg_${plan}_${userId.slice(0, 8)}_${Date.now()}`;

        let result;
        try {
          result = await initializeTransaction({
            email,
            product: plan,
            reference,
            callbackUrl: `${appUrl}/api/paystack-callback`,
            metadata: { user_id: userId, plan },
          });
        } catch (e) {
          return new Response(`Paystack request failed: ${(e as Error).message}`, { status: 502 });
        }

        if (!result.status || !result.data) {
          return new Response(result.message || "Could not start checkout", { status: 502 });
        }

        // A payment is only activated after Paystack verification, but its policy
        // acceptance must exist before the customer leaves for hosted checkout.
        const charge = getChargeAmountMinorUnits(plan);
        const db = supabaseAdmin as any;
        const { error: paymentError } = await db.from("payments").insert({
          user_id: userId,
          email,
          provider: "paystack",
          provider_reference: reference,
          product_code: plan,
          amount_usd: PLAN_PRICES_USD[plan],
          amount_zar: charge.currency === "ZAR" ? charge.amount / 100 : 0,
          status: "pending",
          refund_terms_accepted_at: new Date().toISOString(),
        });
        if (paymentError)
          return new Response(`Could not record checkout consent: ${paymentError.message}`, {
            status: 500,
          });

        return Response.json({ authorizationUrl: result.data.authorization_url, reference });
      },
    },
  },
});
