import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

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

type PaymentRow = {
  id: string;
  email: string;
  product_code: string;
  amount_usd: number;
  amount_zar: number;
  status: string;
  verified_at: string | null;
  created_at: string;
  provider_reference: string | null;
};

export const Route = createFileRoute("/api/admin-billing")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (error) {
          return error instanceof Response
            ? error
            : new Response("Unable to authenticate request", { status: 500 });
        }

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        const supabaseAdmin = _saRaw as any;
        const db = supabaseAdmin as any;
        const [{ data: payments, error: paymentsError }, { data: profiles, error: profilesError }] =
          await Promise.all([
            db
              .from("payments")
              .select(
                "id, email, product_code, amount_usd, amount_zar, status, verified_at, created_at, provider_reference",
              )
              .order("created_at", { ascending: false })
              .limit(100),
            db.from("profiles").select("plan_code, subscription_status, subscription_expires_at"),
          ]);

        if (paymentsError && !isMissingSchema(paymentsError))
          return new Response(paymentsError.message ?? "Unable to load payments", { status: 500 });
        if (profilesError && !isMissingSchema(profilesError))
          return new Response(profilesError.message ?? "Unable to load billing analytics", {
            status: 500,
          });

        const now = Date.now();
        const rows = (isMissingSchema(paymentsError) ? [] : (payments ?? [])) as PaymentRow[];
        const successfulPayments = rows.filter((payment) => payment.status === "success");

        const profileRows = (isMissingSchema(profilesError) ? [] : (profiles ?? [])) as Array<
          Record<string, any>
        >;
        const activeProfiles = profileRows.filter(
          (profile) =>
            (profile.subscription_status === "active" ||
              profile.subscription_status === "cancel_at_period_end") &&
            !!profile.subscription_expires_at &&
            new Date(profile.subscription_expires_at).getTime() > now,
        );
        const proSubscribers = activeProfiles.filter(
          (profile) => profile.plan_code === "pro",
        ).length;
        const eliteSubscribers = activeProfiles.filter(
          (profile) => profile.plan_code === "elite",
        ).length;

        return Response.json({
          summary: {
            totalRevenueUsd: successfulPayments.reduce(
              (total, payment) => total + Number(payment.amount_usd ?? 0),
              0,
            ),
            totalRevenueZar: successfulPayments.reduce(
              (total, payment) => total + Number(payment.amount_zar ?? 0),
              0,
            ),
            paymentCount: successfulPayments.length,
            activeSubscribers: activeProfiles.length,
            cancelledAtPeriodEnd: activeProfiles.filter(
              (profile) => profile.subscription_status === "cancel_at_period_end",
            ).length,
            proSubscribers,
            eliteSubscribers,
            monthlyRecurringRevenueUsd: proSubscribers * 45 + eliteSubscribers * 199,
          },
          payments: rows,
        });
      },
    },
  },
});
