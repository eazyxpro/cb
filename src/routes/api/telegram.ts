import { createFileRoute } from "@tanstack/react-router";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import { getTelegramConfig } from "@/lib/telegram.server";

export const Route = createFileRoute("/api/telegram")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
        } catch (e) {
          return e instanceof Response ? e : new Response("err", { status: 500 });
        }
        const cfg = getTelegramConfig();
        return Response.json({ configured: cfg.configured, missing: cfg.missing });
      },
    },
  },
});
