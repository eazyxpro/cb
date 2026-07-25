import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const DEFAULT_MODEL = "gemini-2.5-flash";

// Cached in-memory copy of admin-configured key so we don't hit the DB on every request.
// Cleared by the /api/ai-config POST handler after an admin updates the key.
let cached: { key: string | null; model: string | null; loadedAt: number } | null = null;
const CACHE_TTL_MS = 60_000;

async function loadFromDb(): Promise<{ key: string | null; model: string | null }> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // app_settings is a well-known singleton row (id='default'). Cast loose because
    // the generated types don't include the two ai columns we added.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabaseAdmin as any)
      .from("app_settings")
      .select("gemini_api_key, gemini_model")
      .eq("id", "default")
      .maybeSingle();
    return {
      key: typeof data?.gemini_api_key === "string" && data.gemini_api_key.trim() ? data.gemini_api_key.trim() : null,
      model: typeof data?.gemini_model === "string" && data.gemini_model.trim() ? data.gemini_model.trim() : null,
    };
  } catch {
    return { key: null, model: null };
  }
}

export function clearAiGatewayCache() {
  cached = null;
}

async function getConfig() {
  if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
    return { key: cached.key, model: cached.model };
  }
  const db = await loadFromDb();
  cached = { ...db, loadedAt: Date.now() };
  return db;
}

export async function createAiGateway() {
  const db = await getConfig();
  const key = db.key || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      "Missing Gemini API key. An admin can paste one in the Admin dashboard → Integrations panel, or set GEMINI_API_KEY in the hosting environment.",
    );
  }
  return {
    provider: createOpenAICompatible({
      name: "google-gemini",
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
      supportsStructuredOutputs: false,
      headers: { Authorization: `Bearer ${key}` },
    }),
    model: db.model || process.env.GEMINI_MODEL || DEFAULT_MODEL,
  };
}

// Kept for backwards-compat with callers that still expect a constant.
export const CHAT_MODEL = process.env.GEMINI_MODEL || DEFAULT_MODEL;

export async function getAiConfigStatus() {
  const db = await getConfig();
  return {
    hasDbKey: Boolean(db.key),
    hasEnvKey: Boolean(process.env.GEMINI_API_KEY),
    model: db.model || process.env.GEMINI_MODEL || DEFAULT_MODEL,
    source: db.key ? "database" : process.env.GEMINI_API_KEY ? "environment" : "none",
  } as const;
}
