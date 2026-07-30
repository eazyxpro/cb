import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

/** Accounts that can never be deleted by a reset. */
const PERMANENT_ADMINS = ["eazyxpro@gmail.com", "karabojosephmaledu@gmail.com"];

type ResetMode = "scans" | "signals" | "accounts" | "everything";

export const Route = createFileRoute("/api/admin-reset")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (error) {
          return error instanceof Response ? error : new Response("err", { status: 500 });
        }

        const body = (await request.json().catch(() => ({}))) as {
          mode?: ResetMode;
          confirm?: string;
        };
        const mode = body.mode ?? "scans";
        if (body.confirm !== "RESET") {
          return Response.json(
            { error: 'Type RESET to confirm. Nothing was deleted.' },
            { status: 400 },
          );
        }

        const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = raw as any;
        const removed: Record<string, string> = {};

        const wipe = async (table: string) => {
          const { error } = await db
            .from(table)
            .delete()
            .not("id", "is", null);
          removed[table] = error ? `skipped (${error.message})` : "cleared";
        };

        if (mode === "scans" || mode === "everything") {
          await wipe("analyses");
          await wipe("ai_logs");
        }
        if (mode === "signals" || mode === "everything") {
          await wipe("signal_updates");
          await wipe("signals");
        }

        if (mode === "accounts" || mode === "everything") {
          const { data: profiles } = await db.from("profiles").select("id, email").limit(2000);
          let deleted = 0;
          for (const profile of (profiles ?? []) as { id: string; email: string | null }[]) {
            if (PERMANENT_ADMINS.includes((profile.email ?? "").toLowerCase())) continue;
            const { error } = await db.auth.admin.deleteUser(profile.id);
            if (!error) deleted += 1;
          }
          removed.accounts = `${deleted} deleted (permanent super admins kept)`;
        }

        return Response.json({ ok: true, mode, removed });
      },
    },
  },
});
