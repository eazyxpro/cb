import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";
import { initializeTransaction, PLAN_PRICES_USD } from "@/lib/paystack.server";

export const Route = createFileRoute("/api/paystack-checkout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }

        const body = (await request.json()) as { plan?: string };
        const plan = body.plan;
        if (plan !== "pro" && plan !== "elite") {
          return new Response("plan must be 'pro' or 'elite'", { status: 400 });
        }
        // Price is looked up server-side from PLAN_PRICES_USD — the client
        // only ever sends which plan, never an amount.
        void PLAN_PRICES_USD[plan];

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: profile } = await supabaseAdmin.from("profiles").select("email").eq("id", userId).maybeSingle();
        const email = profile?.email;
        if (!email) return new Response("No email on file for this account", { status: 400 });

        const appUrl = process.env.VITE_PUBLIC_APP_URL || process.env.APP_URL;
        if (!appUrl) return new Response("Server misconfigured: VITE_PUBLIC_APP_URL is not set", { status: 500 });

        const reference = `rfg_${plan}_${userId.slice(0, 8)}_${Date.now()}`;

        let result;
        try {
          result = await initializeTransaction({
            email,
            plan,
            reference,
            callbackUrl: `${appUrl.replace(/\/$/, "")}/api/paystack-callback`,
            metadata: { user_id: userId, plan },
          });
        } catch (e) {
          return new Response(`Paystack request failed: ${(e as Error).message}`, { status: 502 });
        }

        if (!result.status || !result.data) {
          return new Response(result.message || "Could not start checkout", { status: 502 });
        }

        return Response.json({ authorizationUrl: result.data.authorization_url, reference });
      },
    },
  },
});
