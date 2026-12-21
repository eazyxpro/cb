import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

function isMissingSchema(error: unknown) {
  const value = error as { code?: string; message?: string } | null;
  const message = value?.message ?? "";
  return (
    value?.code === "42703" ||
    value?.code === "42P01" ||
    value?.code === "PGRST205" ||
    message.includes("schema cache") ||
    message.includes("does not exist")
  );
}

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
          return error instanceof Response
            ? error
            : new Response("Unable to authenticate request", { status: 500 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;
        const [profileResult, paymentsResult] = await Promise.all([
          db
            .from("profiles")
            .select(
              "email, plan_code, subscription_status, subscription_expires_at, trial_started_at, trial_ends_at",
            )
            .eq("id", userId)
            .maybeSingle(),
          db
            .from("payments")
            .select(
              "id, provider_reference, product_code, amount_usd, amount_zar, status, verified_at, created_at",
            )
            .eq("user_id", userId)
            .order("created_at", { ascending: false }),
        ] as const);
        const { data: profile, error: profileError } = profileResult as {
          data: BillingProfile | null;
          error: Error | null;
        };
        const { data: payments, error: paymentsError } = paymentsResult as {
          data: BillingPayment[] | null;
          error: Error | null;
        };

        if (profileError && !isMissingSchema(profileError)) {
          console.error("[billing-summary] Failed to load profile billing data", profileError);
          return new Response("Unable to load billing information", { status: 500 });
        }
        if (paymentsError && !isMissingSchema(paymentsError)) {
          console.error("[billing-summary] Failed to load payments", paymentsError);
          return new Response("Unable to load billing information", { status: 500 });
        }

        let safeProfile = profile;
        if (!safeProfile && isMissingSchema(profileError)) {
          const { data: basicProfile } = await db
            .from("profiles")
            .select("email")
            .eq("id", userId)
            .maybeSingle();
          safeProfile = {
            email: basicProfile?.email ?? null,
            plan_code: "free_trial",
            subscription_status: "none",
            subscription_expires_at: null,
            trial_started_at: null,
            trial_ends_at: null,
          } as BillingProfile;
        }
        if (!safeProfile) return new Response("Account profile not found", { status: 404 });

        const expiresAt = safeProfile.subscription_expires_at
          ? new Date(safeProfile.subscription_expires_at)
          : null;
        const trialEndsAt = safeProfile.trial_ends_at ? new Date(safeProfile.trial_ends_at) : null;
        const now = Date.now();
        const subscriptionActive =
          (safeProfile.subscription_status === "active" ||
            safeProfile.subscription_status === "cancel_at_period_end") &&
          !!expiresAt &&
          expiresAt.getTime() > now;
        const trialActive =
          safeProfile.plan_code === "free_trial" && !!trialEndsAt && trialEndsAt.getTime() > now;

        return Response.json({
          email: safeProfile.email,
          planCode: safeProfile.plan_code,
          subscriptionStatus: safeProfile.subscription_status,
          subscriptionActive,
          subscriptionExpiresAt: safeProfile.subscription_expires_at,
          nextBillingDate: subscriptionActive ? safeProfile.subscription_expires_at : null,
          trialStartedAt: safeProfile.trial_started_at,
          trialEndsAt: safeProfile.trial_ends_at,
          trialActive,
          payments: isMissingSchema(paymentsError) ? [] : (payments ?? []),
        });
      },
    },
  },
});
