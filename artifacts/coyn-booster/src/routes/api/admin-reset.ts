import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

/**
 * SAFE-BY-DESIGN CLEANUP.
 *
 * This endpoint may ONLY ever touch temporary/operational data:
 *   analyses (scan history + the deterministic AI reuse cache) and ai_logs.
 *
 * It must NEVER touch: strategies, strategy_documents, strategy_intakes,
 * storage buckets (PDFs), testimonials/reviews, payments, scan_entitlements,
 * app_settings, recommended_brokers, announcements, signals, signal_updates,
 * profiles or auth accounts. Anything not in TEMPORARY_TABLES is off-limits,
 * and the `guard` below makes that a hard runtime failure, not a convention.
 *
 * Note on "temporary scan images": chart screenshots are never persisted by
 * this platform. /api/analyze streams the uploaded images straight to the AI
 * provider and stores only a SHA-256 fingerprint of each one, so there is no
 * image storage to purge. Clearing scan history removes those fingerprints.
 */
const TEMPORARY_TABLES = ["analyses", "ai_logs"] as const;

type ResetMode = "scan-history" | "ai-cache" | "logs";

const VALID_MODES: ResetMode[] = ["scan-history", "ai-cache", "logs"];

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
        if (!VALID_MODES.includes(mode)) {
          return Response.json(
            {
              error:
                "Unknown cleanup mode. Only scan history, AI cache and old logs can be cleared.",
            },
            { status: 400 },
          );
        }
        const days = Math.max(0, Math.min(365, Math.floor(Number(body.days ?? 30))));
        const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

        if (body.confirm !== "RESET") {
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
            : days > 0
              ? `${count ?? 0} row(s) older than ${days} day(s) removed`
              : `${count ?? 0} row(s) removed`;
        };

        try {
          if (mode === "scan-history") {
            await clearOld("analyses");
          }

          if (mode === "ai-cache") {
            // Clears only the deterministic-reuse cache so the next upload gets
            // a fresh AI answer. Scan history itself is kept.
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
        } catch (error) {
          return toErrorResponse(error, "admin-reset");
        }

        return Response.json({
          ok: true,
          mode,
          days,
          removed,
          protected:
            "PDFs, strategies, AI knowledge, reviews, signals, members, trading journal, billing and payment configuration were not touched.",
        });
      },
    },
  },
});
