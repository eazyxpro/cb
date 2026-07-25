import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

type BillingProfile = {
  email: string;
  plan_code: string;
  subscription_status: string;
  subscription_expires_at: string | null;
  trial_started_at: string | null;
  trial_ends_at: string | null;
};

type BillingPayment = {
  id: string;
  provider_reference: string | null;
  product_code: string;
  amount_usd: number | null;
  amount_zar: number | null;
  status: string;
  verified_at: string | null;
  created_at: string;
};

export const Route = createFileRoute("/api/billing-summary")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (error) {
          return error instanceof Response ? error : new Response("Unable to authenticate request", { status: 500 });
        }

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
        const db = supabaseAdmin as any;
        const [profileResult, paymentsResult] = await Promise.all([
          db
            .from("profiles")
            .select("email, plan_code, subscription_status, subscription_expires_at, trial_started_at, trial_ends_at")
            .eq("id", userId)
            .maybeSingle(),
          db
            .from("payments")
            .select("id, provider_reference, product_code, amount_usd, amount_zar, status, verified_at, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false }),
        ] as const);
        const { data: profile, error: profileError } = profileResult as { data: BillingProfile | null; error: Error | null };
        const { data: payments, error: paymentsError } = paymentsResult as { data: BillingPayment[] | null; error: Error | null };

        if (profileError || paymentsError) {
          console.error("[billing-summary] Failed to load billing data", profileError ?? paymentsError);
          return new Response("Unable to load billing information", { status: 500 });
        }
        if (!profile) return new Response("Account profile not found", { status: 404 });

        const expiresAt = profile.subscription_expires_at ? new Date(profile.subscription_expires_at) : null;
        const trialEndsAt = profile.trial_ends_at ? new Date(profile.trial_ends_at) : null;
        const now = Date.now();
        const subscriptionActive =
          (profile.subscription_status === "active" || profile.subscription_status === "cancel_at_period_end") &&
          !!expiresAt &&
          expiresAt.getTime() > now;
        const trialActive = profile.plan_code === "free_trial" && !!trialEndsAt && trialEndsAt.getTime() > now;

        return Response.json({
          email: profile.email,
          planCode: profile.plan_code,
          subscriptionStatus: profile.subscription_status,
          subscriptionActive,
          subscriptionExpiresAt: profile.subscription_expires_at,
          nextBillingDate: subscriptionActive ? profile.subscription_expires_at : null,
          trialStartedAt: profile.trial_started_at,
          trialEndsAt: profile.trial_ends_at,
          trialActive,
          payments: payments ?? [],
        });
      },
    },
  },
});