/**
 * EazyXPro — Universal AI Provider System.
 *
 * The scanner never talks to a single vendor. Every AI call goes through
 * `runAi()` (or the `AnalyzeChart()` helper), and this module decides which
 * provider, model and API key to use, retries, then fails over to the
 * configured fallback and emergency providers. Every attempt is logged to
 * `public.ai_logs`.
 *
 * Configuration lives in `app_settings.ai_providers` (managed from
 * Admin -> AI Management) and falls back to environment variables so the app
 * keeps working on any host (Lovable, Vercel, Render).
 */
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, type ModelMessage } from "ai";

export type ProviderId =
  | "gemini"
  | "vertex"
  | "openai"
  | "claude"
  | "grok"
  | "deepseek"
  | "qwen"
  | "llama"
  | "openrouter"
  | "bedrock"
  | "together"
  | "edenai"
  | "replicate"
  | "groq";

export interface ProviderDefinition {
  id: ProviderId;
  label: string;
  baseURL: string;
  defaultModel: string;
  envKeys: string[];
  /** Approximate USD per 1M tokens, only used for cost estimates in logs. */
  costPerMillion: { input: number; output: number };
  /** Some providers (Vertex) require the admin to supply their own base URL. */
  requiresBaseUrl?: boolean;
  apiStyle?: "openai" | "bedrock" | "replicate" | "edenai";
  docs: string;
}

const SEALED_PREFIX = "sealed:v1:";

async function deriveSecretKey() {
  const secret =
    process.env.AI_KEYS_ENCRYPTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!secret) return null;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function toBase64(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64url");
}

function fromBase64(value: string) {
  return new Uint8Array(Buffer.from(value, "base64url"));
}

async function encryptSecret(value?: string) {
  if (!value || value.startsWith(SEALED_PREFIX)) return value || "";
  const key = await deriveSecretKey();
  if (!key) return value;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(value),
  );
  return `${SEALED_PREFIX}${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`;
}

async function decryptSecret(value?: string) {
  if (!value) return "";
  if (!value.startsWith(SEALED_PREFIX)) return value;
  const key = await deriveSecretKey();
  if (!key) return "";
  const [ivRaw, cipherRaw] = value.slice(SEALED_PREFIX.length).split(".");
  if (!ivRaw || !cipherRaw) return "";
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(ivRaw) },
      key,
      fromBase64(cipherRaw),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return "";
  }
}

async function decryptConfigSecrets(config: AiConfig) {
  await Promise.all(
    Object.values(config.providers ?? {}).map(async (settings) => {
      if (settings?.apiKey) settings.apiKey = await decryptSecret(settings.apiKey);
    }),
  );
  return config;
}

async function encryptConfigSecrets(config: AiConfig) {
  const copy: AiConfig = { ...config, providers: { ...(config.providers ?? {}) } };
  await Promise.all(
    Object.entries(copy.providers).map(async ([id, settings]) => {
      if (!settings) return;
      copy.providers[id as ProviderId] = {
        ...settings,
        apiKey: await encryptSecret(settings.apiKey),
      };
    }),
  );
  return copy;
}

export const PROVIDER_CATALOG: ProviderDefinition[] = [
  {
    id: "gemini",
    label: "Google Gemini (AI Studio)",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.0-flash",
    envKeys: ["GEMINI_API_KEY", "GOOGLE_AI_API_KEY"],
    costPerMillion: { input: 0.1, output: 0.4 },
    docs: "https://aistudio.google.com/apikey",
  },
  {
    id: "vertex",
    label: "Google Vertex AI",
    baseURL: "",
    defaultModel: "google/gemini-2.0-flash",
    envKeys: ["VERTEX_API_KEY", "GOOGLE_VERTEX_API_KEY"],
    costPerMillion: { input: 0.1, output: 0.4 },
    requiresBaseUrl: true,
    docs: "https://cloud.google.com/vertex-ai/generative-ai/docs/multimodal/call-vertex-using-openai-library",
  },
  {
    id: "openai",
    label: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    envKeys: ["OPENAI_API_KEY"],
    costPerMillion: { input: 0.15, output: 0.6 },
    docs: "https://platform.openai.com/api-keys",
  },
  {
    id: "claude",
    label: "Anthropic Claude",
    baseURL: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-5",
    envKeys: ["ANTHROPIC_API_KEY", "CLAUDE_API_KEY"],
    costPerMillion: { input: 3, output: 15 },
    docs: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "grok",
    label: "xAI Grok",
    baseURL: "https://api.x.ai/v1",
    defaultModel: "grok-4-fast",
    envKeys: ["XAI_API_KEY", "GROK_API_KEY"],
    costPerMillion: { input: 0.2, output: 0.5 },
    docs: "https://console.x.ai",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    baseURL: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    envKeys: ["DEEPSEEK_API_KEY"],
    costPerMillion: { input: 0.27, output: 1.1 },
    docs: "https://platform.deepseek.com/api_keys",
  },
  {
    id: "qwen",
    label: "Qwen (DashScope)",
    baseURL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-vl-max",
    envKeys: ["QWEN_API_KEY", "DASHSCOPE_API_KEY"],
    costPerMillion: { input: 0.4, output: 1.2 },
    docs: "https://dashscope.console.aliyun.com",
  },
  {
    id: "llama",
    label: "Llama (Groq)",
    baseURL: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.2-90b-vision-preview",
    envKeys: ["GROQ_API_KEY", "LLAMA_API_KEY"],
    costPerMillion: { input: 0.2, output: 0.6 },
    docs: "https://console.groq.com/keys",
  },
  {
    id: "openrouter",
    label: "OpenRouter (any model)",
    baseURL: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.0-flash-001",
    envKeys: ["OPENROUTER_API_KEY"],
    costPerMillion: { input: 0.3, output: 0.9 },
    docs: "https://openrouter.ai/keys",
  },
  {
    id: "bedrock",
    label: "AWS Bedrock",
    baseURL: "https://bedrock-runtime.{region}.amazonaws.com",
    defaultModel: "anthropic.claude-3-5-sonnet-20240620-v1:0",
    envKeys: ["AWS_ACCESS_KEY_ID"],
    costPerMillion: { input: 3, output: 15 },
    apiStyle: "bedrock",
    docs: "https://docs.aws.amazon.com/bedrock/latest/userguide/model-ids.html",
  },
  {
    id: "together",
    label: "Together AI",
    baseURL: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-3.2-90B-Vision-Instruct-Turbo",
    envKeys: ["TOGETHER_API_KEY"],
    costPerMillion: { input: 0.9, output: 0.9 },
    docs: "https://api.together.xyz/settings/api-keys",
  },
  {
    id: "edenai",
    label: "Eden AI",
    baseURL: "https://api.edenai.run/v2",
    defaultModel: "openai/gpt-4o-mini",
    envKeys: ["EDENAI_API_KEY", "EDEN_AI_API_KEY"],
    costPerMillion: { input: 0.3, output: 0.9 },
    apiStyle: "edenai",
    docs: "https://app.edenai.run/user/api-settings",
  },
  {
    id: "replicate",
    label: "Replicate",
    baseURL: "https://api.replicate.com/v1",
    defaultModel: "meta/meta-llama-3.2-90b-vision-instruct",
    envKeys: ["REPLICATE_API_TOKEN", "REPLICATE_API_KEY"],
    costPerMillion: { input: 0.5, output: 0.5 },
    apiStyle: "replicate",
    docs: "https://replicate.com/account/api-tokens",
  },
  {
    id: "groq",
    label: "Groq",
    baseURL: "https://api.groq.com/openai/v1",
    defaultModel: "meta-llama/llama-4-scout-17b-16e-instruct",
    envKeys: ["GROQ_API_KEY"],
    costPerMillion: { input: 0.11, output: 0.34 },
    docs: "https://console.groq.com/keys",
  },
];

export function getProviderDefinition(id: string): ProviderDefinition | undefined {
  return PROVIDER_CATALOG.find((p) => p.id === id);
}

export interface ProviderSettings {
  enabled?: boolean;
  apiKey?: string;
  model?: string;
  baseURL?: string;
}

export interface AiConfig {
  primary: ProviderId;
  fallback?: ProviderId | "";
  emergency?: ProviderId | "";
  retries?: number;
  providers: Partial<Record<ProviderId, ProviderSettings>>;
}

export const DEFAULT_AI_CONFIG: AiConfig = {
  primary: "gemini",
  fallback: "openrouter",
  emergency: "",
  retries: 1,
  providers: {},
};

function envKeyFor(def: ProviderDefinition): string | undefined {
  for (const name of def.envKeys) {
    const value = process.env[name];
    if (value && value.trim()) return value.trim();
  }
  return undefined;
}

/** Resolved, ready-to-call provider. */
interface ResolvedProvider {
  id: ProviderId;
  model: string;
  apiKey: string;
  baseURL: string;
  def: ProviderDefinition;
}

export function resolveProvider(id: ProviderId, config: AiConfig): ResolvedProvider | null {
  const def = getProviderDefinition(id);
  if (!def) return null;
  const settings = config.providers?.[id] ?? {};
  if (settings.enabled === false) return null;
  const apiKey = (settings.apiKey && settings.apiKey.trim()) || envKeyFor(def) || "";
  const baseURL = (settings.baseURL && settings.baseURL.trim()) || def.baseURL;
  if (!apiKey || !baseURL) return null;
  const model =
    (settings.model && settings.model.trim()) ||
    (id === "gemini" ? process.env.GEMINI_MODEL?.trim() || def.defaultModel : def.defaultModel);
  const region = process.env.AWS_REGION || settings.baseURL?.trim() || "us-east-1";
  return {
    id,
    model,
    apiKey,
    baseURL: id === "bedrock" ? def.baseURL.replace("{region}", region) : baseURL,
    def,
  };
}

/** Reads the admin-managed configuration, merged with sane defaults. */
export async function loadAiConfig(): Promise<AiConfig> {
  try {
    const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");

    const supabaseAdmin = raw as any;
    const { data } = await supabaseAdmin
      .from("app_settings")
      .select("ai_providers, gemini_api_key, gemini_model")
      .eq("id", "default")
      .maybeSingle();

    const stored = (data?.ai_providers ?? {}) as Partial<AiConfig>;
    const config: AiConfig = {
      ...DEFAULT_AI_CONFIG,
      ...stored,
      providers: { ...(stored.providers ?? {}) },
    };
    // Backwards compatibility with the older single-key Gemini card.
    if (!config.providers.gemini?.apiKey && data?.gemini_api_key) {
      config.providers.gemini = {
        ...config.providers.gemini,
        apiKey: data.gemini_api_key,
        model: config.providers.gemini?.model || data.gemini_model || undefined,
      };
    }
    return decryptConfigSecrets(config);
  } catch (error) {
    console.error("[ai] failed to load provider config", error);
    return { ...DEFAULT_AI_CONFIG, providers: {} };
  }
}

export async function saveAiConfig(config: AiConfig): Promise<void> {
  const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");

  const supabaseAdmin = raw as any;
  const { error } = await supabaseAdmin.from("app_settings").upsert(
    {
      id: "default",
      ai_providers: await encryptConfigSecrets(config),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) throw new Error(error.message);
}

/** The ordered failover chain: primary -> fallback -> emergency -> any other enabled provider. */
export function buildChain(config: AiConfig): ResolvedProvider[] {
  const order: Array<ProviderId | "" | undefined> = [
    config.primary,
    config.fallback,
    config.emergency,
  ];
  const seen = new Set<string>();
  const chain: ResolvedProvider[] = [];
  for (const id of order) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const resolved = resolveProvider(id as ProviderId, config);
    if (resolved) chain.push(resolved);
  }
  for (const def of PROVIDER_CATALOG) {
    if (seen.has(def.id)) continue;
    if (config.providers?.[def.id]?.enabled !== true) continue;
    const resolved = resolveProvider(def.id, config);
    if (resolved) chain.push(resolved);
  }
  return chain;
}

async function logAttempt(entry: Record<string, unknown>) {
  try {
    const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");

    const supabaseAdmin = raw as any;
    await supabaseAdmin.from("ai_logs").insert(entry);
  } catch (error) {
    console.error("[ai] log write failed", error);
  }
}

export interface RunAiOptions {
  purpose: string;
  userId?: string | null;
  system?: string;
  messages: ModelMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  config?: AiConfig;
}

export interface RunAiResult {
  text: string;
  provider: ProviderId;
  model: string;
}

export class AiUnavailableError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly attempts: Array<{ provider: string; reason: string }>,
  ) {
    super(message);
    this.name = "AiUnavailableError";
  }
}

function statusOf(error: unknown): number | undefined {
  const err = error as {
    statusCode?: number;
    status?: number;
    lastError?: { statusCode?: number };
  };
  return err?.statusCode ?? err?.status ?? err?.lastError?.statusCode;
}

/**
 * Single entry point for every AI text/vision call in the app.
 * Retries the current provider, then walks the failover chain.
 */
export async function runAi(options: RunAiOptions): Promise<RunAiResult> {
  const config = options.config ?? (await loadAiConfig());
  const chain = buildChain(config);
  if (!chain.length) {
    throw new AiUnavailableError(
      "No AI provider is configured. Open Admin → AI Management and add at least one API key.",
      503,
      [],
    );
  }

  const retries = Math.max(0, Math.min(3, config.retries ?? 1));
  const attempts: Array<{ provider: string; reason: string }> = [];
  let lastStatus = 503;

  for (const provider of chain) {
    for (let attempt = 1; attempt <= retries + 1; attempt++) {
      const started = Date.now();
      try {
        const client = createOpenAICompatible({
          name: provider.id,
          apiKey: provider.apiKey,
          baseURL: provider.baseURL,
          supportsStructuredOutputs: false,
        });
        const result = await generateText({
          model: client(provider.model),
          system: options.system,
          temperature: options.temperature,
          maxOutputTokens: options.maxOutputTokens,
          messages: options.messages,
          maxRetries: 0,
        });
        const inputTokens = result.usage?.inputTokens ?? 0;
        const outputTokens = result.usage?.outputTokens ?? 0;
        void logAttempt({
          user_id: options.userId ?? null,
          purpose: options.purpose,
          provider: provider.id,
          model: provider.model,
          success: true,
          response_ms: Date.now() - started,
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          estimated_cost:
            (inputTokens / 1_000_000) * provider.def.costPerMillion.input +
            (outputTokens / 1_000_000) * provider.def.costPerMillion.output,
          attempt,
        });
        return { text: result.text, provider: provider.id, model: provider.model };
      } catch (error) {
        const status = statusOf(error);
        const reason = `${status ?? "ERR"}: ${(error as Error)?.message ?? "unknown error"}`.slice(
          0,
          500,
        );
        lastStatus = status ?? lastStatus;
        attempts.push({ provider: provider.id, reason });
        void logAttempt({
          user_id: options.userId ?? null,
          purpose: options.purpose,
          provider: provider.id,
          model: provider.model,
          success: false,
          failure_reason: reason,
          response_ms: Date.now() - started,
          attempt,
        });
        // 400/401/404 are configuration problems: retrying the same provider is pointless.
        if (status && [400, 401, 403, 404].includes(status)) break;
      }
    }
  }

  throw new AiUnavailableError(
    "All AI providers failed. Check Admin → AI Management for the failing keys.",
    lastStatus,
    attempts,
  );
}

/** The scanner's only AI entry point. */
export async function AnalyzeChart(options: Omit<RunAiOptions, "purpose">): Promise<RunAiResult> {
  return runAi({ ...options, purpose: "chart_analysis" });
}

/** Admin "Test provider" action. */

export async function discoverProviderModels(id: ProviderId, override?: ProviderSettings) {
  const config = await loadAiConfig();
  if (override) {
    config.providers = {
      ...config.providers,
      [id]: { ...config.providers?.[id], ...override, enabled: true },
    };
  }
  const resolved = resolveProvider(id, config);
  if (!resolved) return { ok: false, models: [], error: "Missing API key or base URL." };
  const started = Date.now();
  try {
    if (resolved.def.apiStyle === "bedrock") {
      const region = process.env.AWS_REGION || override?.baseURL || "us-east-1";
      return {
        ok: Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && region),
        models: [
          "anthropic.claude-3-5-sonnet-20240620-v1:0",
          "anthropic.claude-3-5-haiku-20241022-v1:0",
          "amazon.nova-pro-v1:0",
          "amazon.nova-lite-v1:0",
          "amazon.titan-text-premier-v1:0",
          "meta.llama3-2-90b-instruct-v1:0",
        ],
        capabilities: { vision: true, pdf: false, chat: true, image: false },
        ms: Date.now() - started,
      };
    }
    const res = await fetch(`${resolved.baseURL.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${resolved.apiKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok)
      throw new Error(
        `${res.status}: ${await res
          .text()
          .then((x) => x.slice(0, 200))
          .catch(() => res.statusText)}`,
      );
    const json = (await res.json()) as {
      data?: Array<{ id?: string; name?: string; architecture?: { modality?: string } }>;
      results?: Array<{ name?: string; owner?: string }>;
    };
    const rawModels = json.data ?? json.results ?? [];
    const models = rawModels
      .map((m) => ("id" in m ? m.id : undefined) || m.name)
      .filter((m): m is string => Boolean(m))
      .slice(0, 200);
    const joined = models.join(" ").toLowerCase();
    return {
      ok: true,
      models,
      capabilities: {
        vision: /vision|vl|gpt-4o|gemini|claude|llama-4|pixtral|qwen2\.5-vl/.test(joined),
        pdf: /gemini|claude|document|pdf/.test(joined),
        chat: models.length > 0,
        image: /image|dall|flux|stable|sdxl|imagen/.test(joined),
      },
      ms: Date.now() - started,
    };
  } catch (error) {
    return {
      ok: false,
      models: [],
      ms: Date.now() - started,
      error: (error as Error).message.slice(0, 400),
    };
  }
}

export async function testProvider(id: ProviderId, override?: ProviderSettings) {
  const config = await loadAiConfig();
  if (override) {
    config.providers = {
      ...config.providers,
      [id]: { ...config.providers?.[id], ...override, enabled: true },
    };
  }
  const resolved = resolveProvider(id, config);
  if (!resolved) return { ok: false, error: "Missing API key or base URL for this provider." };
  const started = Date.now();
  try {
    const client = createOpenAICompatible({
      name: resolved.id,
      apiKey: resolved.apiKey,
      baseURL: resolved.baseURL,
      supportsStructuredOutputs: false,
    });
    const { text } = await generateText({
      model: client(resolved.model),
      messages: [{ role: "user", content: "Reply with the single word: OK" }],
      maxOutputTokens: 16,
      maxRetries: 0,
    });
    return {
      ok: true,
      model: resolved.model,
      ms: Date.now() - started,
      reply: text.trim().slice(0, 60),
    };
  } catch (error) {
    return {
      ok: false,
      model: resolved.model,
      ms: Date.now() - started,
      error: `${statusOf(error) ?? "ERR"}: ${(error as Error).message}`.slice(0, 400),
    };
  }
}
