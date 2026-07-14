import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import { STRATEGY_LIBRARY } from "@/lib/strategy-library.server";

export const Route = createFileRoute("/api/strategy-library")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        return Response.json({
          builtin: STRATEGY_LIBRARY.map((s) => ({
            name: s.name,
            source: s.source,
            chars: s.content.length,
          })),
        });
      },
    },
  },
});
