import { createFileRoute } from "@tanstack/react-router";
import { authenticate } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/cancel-subscription")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let userId: string;
        try {
          const auth = await authenticate(request);
          userId = auth.userId;
        } catch (error) {
          return error instanceof Response
            ? error
            : new Response("Unable to authenticate request", { status: 500 });
        }

        const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabaseAdmin = _saRaw as any;
        const { data: profile, error: profileError } = await supabaseAdmin
          .from("profiles")
          .select("subscription_status, subscription_expires_at")
          .eq("id", userId)
          .maybeSingle();

        if (profileError) return new Response(profileError.message, { status: 500 });
        const expiresAt = profile?.subscription_expires_at
          ? new Date(profile.subscription_expires_at)
          : null;
        if (
          profile?.subscription_status !== "active" ||
          !expiresAt ||
          expiresAt.getTime() <= Date.now()
        ) {
          return new Response("There is no active subscription to cancel", { status: 409 });
        }

        const { error } = await supabaseAdmin
          .from("profiles")
          .update({ subscription_status: "cancel_at_period_end" })
          .eq("id", userId);
        if (error) return new Response(error.message, { status: 500 });

        await supabaseAdmin.from("user_activity").insert({
          actor_user_id: userId,
          target_user_id: userId,
          action: "subscription_cancellation_requested",
          metadata: { subscription_expires_at: profile.subscription_expires_at },
        });

        return Response.json({ ok: true, accessEndsAt: profile.subscription_expires_at });
      },
    },
  },
});
