// Server-side helper for verifying the Supabase bearer token on route handlers.
// Route handlers can't use function middleware, so we do the same JWT check here.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface AuthedRequest {
  userId: string;
  supabase: ReturnType<typeof createClient<Database>>;
}

function makeSupabaseFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
    if (
      (key.startsWith("sb_publishable_") || key.startsWith("sb_secret_")) &&
      headers.get("Authorization") === `Bearer ${key}`
    ) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

export async function authenticate(request: Request): Promise<AuthedRequest> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Response("Server misconfigured", { status: 500 });

  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Response("Unauthorized", { status: 401 });
  }
  const token = authHeader.slice(7);
  if (!token || token.split(".").length !== 3) {
    throw new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient<Database>(url, key, {
    global: {
      fetch: makeSupabaseFetch(key),
      headers: { Authorization: `Bearer ${token}` },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) throw new Response("Unauthorized", { status: 401 });

  return { userId: data.user.id as string, supabase };
}

/** Accounts that always keep admin access, even if a role row is missing.
 *  Kept in sync with the handle_new_user() database trigger. */
const PERMANENT_ADMIN_EMAILS = [
  "eazyxpro@gmail.com",
  "richforeverglobal@gmail.com",
  "karabojosephmaledu@gmail.com",
  "90371maledu@gmail.com",
  "k4yddu@gmail.com",
  "coynbooster@gmail.com",
];

export async function requireAdmin(auth: AuthedRequest): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", auth.userId)
    .in("role", ["admin", "super_admin"]);
  // Surface the real reason instead of a blank 500 — a broken service key
  // here is what made every admin panel show "err".
  if (error) throw new Response(`Admin check failed: ${error.message}`, { status: 500 });
  if (data?.length) return;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("email")
    .eq("id", auth.userId)
    .maybeSingle();
  if (PERMANENT_ADMIN_EMAILS.includes((profile?.email ?? "").toLowerCase())) {
    await supabaseAdmin.from("user_roles").upsert(
      [
        { user_id: auth.userId, role: "super_admin" },
        { user_id: auth.userId, role: "admin" },
      ],
      { onConflict: "user_id,role" },
    );
    return;
  }
  throw new Response("Forbidden — this account does not have admin access.", { status: 403 });
}

export async function requireApproved(auth: AuthedRequest): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("status")
    .eq("id", auth.userId)
    .maybeSingle();
  if (error) throw new Response("Auth check failed", { status: 500 });
  if (!data || data.status !== "approved") throw new Response("Pending approval", { status: 403 });
}
