import { createFileRoute } from "@tanstack/react-router";

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

async function runRetention() {
  const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabaseAdmin = _saRaw as any;
  const db = supabaseAdmin as unknown as { from: (table: string) => any };
  const now = new Date().toISOString();
  const { data: expiredProfiles, error: profileError } = await db
    .from("profiles")
    .select("id")
    .not("retention_delete_after", "is", null)
    .lt("retention_delete_after", now);
  if (profileError) throw new Error(profileError.message);
  const ids = ((expiredProfiles ?? []) as Array<{ id: string }>).map((p) => p.id);
  if (ids.length) {
    await db.from("analyses").delete().in("user_id", ids);
    await db
      .from("profiles")
      .update({ has_unlimited_scans: false, plan_code: "expired", subscription_status: "expired" })
      .in("id", ids);
    await db.from("user_activity").insert({ action: "retention_cleanup", metadata: { user_count: ids.length } });
  }
  return { ok: true, purgedUsers: ids.length };
}

export const Route = createFileRoute("/api/retention")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isAuthorized(request)) return new Response("Unauthorized", { status: 401 });
        try { return Response.json(await runRetention()); }
        catch (e) { return new Response((e as Error).message, { status: 500 }); }
      },
      GET: async ({ request }) => {
        if (!isAuthorized(request)) return new Response("Unauthorized", { status: 401 });
        try { return Response.json(await runRetention()); }
        catch (e) { return new Response((e as Error).message, { status: 500 }); }
      },
    },
  },
});
