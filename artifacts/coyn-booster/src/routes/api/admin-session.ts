import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";

export const Route = createFileRoute("/api/admin-session")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const auth = await authenticate(request);
          await requireAdmin(auth);
          return Response.json({ allowed: true });
        } catch (error) {
          return toErrorResponse(error, "admin-session");
        }
      },
    },
  },
});
