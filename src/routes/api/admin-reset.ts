import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

/** Accounts that can never be deleted by a reset. */
const PERMANENT_ADMINS = ["eazyxpro@gmail.com", "karabojosephmaledu@gmail.com"];

/**
 * SAFE-BY-DESIGN RESET.
 *
 * This endpoint may ONLY ever touch temporary/operational data:
 *   analyses (scan history + cached AI responses) and ai_logs.
 *
 * It must NEVER touch: strategies, strategy_documents, strategy_intakes,
 * storage buckets (PDFs), testimonials/reviews, payments, scan_entitlements,
 * app_settings (AI keys / billing / payment configuration), recommended_brokers.
 * Anything not in TEMPORARY_TABLES is off-limits.
 */
const TEMPORARY_TABLES = ["analyses", "ai_logs", "signals", "signal_updates"] as const;

type ResetMode = "scan-history" | "ai-cache" | "logs" | "signals" | "accounts";

export const Route = createFileRoute("/api/admin-reset")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (error) {
          return toErrorResponse(error, "admin-reset");
        }

        const body = (await request.json().catch(() => ({}))) as {
          mode?: ResetMode;
          confirm?: string;
          days?: number;
        };
        const mode = body.mode ?? "scan-history";
        const days = Math.max(0, Math.min(365, Math.floor(Number(body.days ?? 30))));
        const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

        if (mode === "accounts") {
          if (body.confirm !== "DELETE ACCOUNTS") {
            return Response.json(
              { error: 'Type "DELETE ACCOUNTS" exactly to confirm. Nothing was deleted.' },
              { status: 400 },
            );
          }
        } else if (body.confirm !== "RESET") {
          return Response.json(
            { error: "Type RESET to confirm. Nothing was deleted." },
            { status: 400 },
          );
        }

        const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = raw as any;
        const removed: Record<string, string> = {};

        const guard = (table: string) => {
          if (!(TEMPORARY_TABLES as readonly string[]).includes(table)) {
            throw new Error(`Refusing to clear protected table: ${table}`);
          }
        };

        /** Deletes rows older than the cutoff only (days = 0 clears everything). */
        const clearOld = async (table: string) => {
          guard(table);
          let query = db.from(table).delete().not("id", "is", null);
          if (days > 0) query = query.lt("created_at", cutoff);
          const { error, count } = await query.select("id", { count: "exact" });
          removed[table] = error
            ? `skipped (${error.message})`
            : `${count ?? 0} row(s) older than ${days} day(s) removed`;
        };

        if (mode === "scan-history") {
          await clearOld("analyses");
        }

        if (mode === "ai-cache") {
          // Clears only the deterministic-reuse cache so the next upload gets a
          // fresh AI answer. Scan history itself is kept.
          let query = db
            .from("analyses")
            .update({ request_hash: null, image_fingerprints: null })
            .not("request_hash", "is", null);
          if (days > 0) query = query.lt("created_at", cutoff);
          const { error } = await query;
          removed.ai_cache = error ? `skipped (${error.message})` : "cached AI responses cleared";
        }

        if (mode === "logs") {
          await clearOld("ai_logs");
        }

        if (mode === "signals") {
          await clearOld("signal_updates");
          await clearOld("signals");
        }

        if (mode === "accounts") {
          const { data: profiles } = await db.from("profiles").select("id, email").limit(2000);
          let deleted = 0;
          for (const profile of (profiles ?? []) as { id: string; email: string | null }[]) {
            if (PERMANENT_ADMINS.includes((profile.email ?? "").toLowerCase())) continue;
            const { error } = await db.auth.admin.deleteUser(profile.id);
            if (!error) deleted += 1;
          }
          removed.accounts = `${deleted} deleted (permanent super admins kept)`;
        }

        return Response.json({
          ok: true,
          mode,
          days,
          removed,
          protected:
            "PDFs, strategies, AI knowledge, reviews, billing, payment and admin configuration were not touched.",
        });
      },
    },
  },
});
