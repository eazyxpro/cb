import { createFileRoute } from "@tanstack/react-router";
import { toErrorResponse } from "@/lib/api-error.server";
import { authenticate, requireAdmin } from "@/lib/server-auth.server";
import {
  DEFAULT_AI_CONFIG,
  PROVIDER_CATALOG,
  VISIBLE_PROVIDERS,
  discoverProviderModels,
  getAiHealth,
  loadAiConfig,
  saveAiConfig,
  testProvider,
  type AiConfig,
  type ProviderId,
} from "@/lib/ai-providers.server";

async function guardAdmin(request: Request) {
  const auth = await authenticate(request);
  await requireAdmin(auth);
  return auth;
}

/** Never send stored keys back to the browser — only whether one exists. */
function redact(config: AiConfig) {
  const providers: Record<string, unknown> = {};
  for (const entry of PROVIDER_CATALOG) {
    const settings = config.providers?.[entry.id] ?? {};
    const envKey = entry.envKeys.some((name) => Boolean(process.env[name]?.trim()));
    providers[entry.id] = {
      enabled: settings?.enabled ?? false,
      model: settings?.model ?? "",
      baseURL: settings?.baseURL ?? "",
      hasKey: Boolean(settings?.apiKey) || envKey,
      fromEnv: envKey && !settings?.apiKey,
      keyBroken: Boolean(settings?.keyBroken),
    };
  }
  return { ...config, providers };
}

function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && PROVIDER_CATALOG.some((provider) => provider.id === value);
}

export const Route = createFileRoute("/api/ai-providers")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await guardAdmin(request);
        } catch (e) {
          return toErrorResponse(e, "ai-providers");
        }
        const config = await loadAiConfig();
        const { supabaseAdmin: raw } = await import("@/integrations/supabase/client.server");

        const supabaseAdmin = raw as any;
        const { data: logs, error: logsError } = await supabaseAdmin
          .from("ai_logs")
          .select(
            "id, created_at, provider, model, success, failure_reason, response_ms, input_tokens, output_tokens, estimated_cost, purpose",
          )
          .order("created_at", { ascending: false })
          .limit(40);
        if (logsError) return new Response(logsError.message, { status: 500 });
        return Response.json({
          config: redact(config),
          catalog: VISIBLE_PROVIDERS.map((entry) => ({
            id: entry.id,
            label: entry.label,
            defaultModel: entry.defaultModel,
            docs: entry.docs,
            envKeys: entry.envKeys,
            requiresBaseUrl: Boolean(entry.requiresBaseUrl),
            baseURL: entry.baseURL,
            models: entry.modelMeta ?? [],
            taskModels: entry.taskModels ?? {},
          })),
          health: await getAiHealth(),
          logs: logs ?? [],
        });
      },
      POST: async ({ request }) => {
        try {
          await guardAdmin(request);
        } catch (e) {
          return toErrorResponse(e, "ai-providers");
        }
        try {
        const body = (await request.json().catch(() => null)) as {
          action?: string;
          provider?: ProviderId;
          apiKey?: string;
          model?: string;
          baseURL?: string;
          config?: AiConfig;
          primary?: ProviderId;
          fallback?: ProviderId | "";
          emergency?: ProviderId | "";
          retries?: number;
        } | null;
        if (!body?.action) return new Response("action required", { status: 400 });

        if (body.action === "discover" && body.provider) {
          const result = await discoverProviderModels(body.provider, {
            apiKey: body.apiKey || undefined,
            model: body.model || undefined,
            baseURL: body.baseURL || undefined,
          });
          return Response.json(result);
        }

        if (body.action === "test" && body.provider) {
          const result = await testProvider(body.provider, {
            apiKey: body.apiKey || undefined,
            model: body.model || undefined,
            baseURL: body.baseURL || undefined,
          });
          return Response.json(result);
        }

        const current = await loadAiConfig();

        if (body.action === "save-provider" && body.provider) {
          if (!isProviderId(body.provider))
            return new Response("unknown provider", { status: 400 });
          const existing = current.providers?.[body.provider] ?? {};
          current.providers = {
            ...current.providers,
            [body.provider]: {
              ...existing,
              enabled: true,
              // An empty apiKey means "keep the stored one".
              apiKey: body.apiKey ? body.apiKey.trim() : existing.apiKey,
              model: body.model?.trim() || existing.model,
              baseURL: body.baseURL?.trim() ?? existing.baseURL,
            },
          };
          // Saving a key must never rewrite routing. Routing is saved separately.
          const savedConfig = await saveAiConfig(current);
          const detected = await discoverProviderModels(body.provider, {
            apiKey: body.apiKey || undefined,
            model: body.model || undefined,
            baseURL: body.baseURL || undefined,
          }).catch(() => null);
          return Response.json({
            ok: true,
            config: redact(savedConfig),
            models: detected?.models ?? [],
            recommendedModel: detected?.recommendedModel ?? "",
          });
        }

        if (body.action === "toggle-provider" && body.provider) {
          if (!isProviderId(body.provider))
            return new Response("unknown provider", { status: 400 });
          const existing = current.providers?.[body.provider] ?? {};
          current.providers = {
            ...current.providers,
            [body.provider]: { ...existing, enabled: !existing.enabled },
          };
          const savedConfig = await saveAiConfig(current);
          return Response.json({ ok: true, config: redact(savedConfig) });
        }

        if (body.action === "remove-key" && body.provider) {
          if (!isProviderId(body.provider))
            return new Response("unknown provider", { status: 400 });
          const existing = current.providers?.[body.provider] ?? {};
          current.providers = {
            ...current.providers,
            [body.provider]: { ...existing, apiKey: "", keyBroken: false, enabled: false },
          };
          const savedConfig = await saveAiConfig(current);
          return Response.json({ ok: true, config: redact(savedConfig) });
        }

        if (body.action === "save-routing") {
          const primary = isProviderId(body.primary) ? body.primary : DEFAULT_AI_CONFIG.primary;
          const fallback =
            isProviderId(body.fallback) && body.fallback !== primary ? body.fallback : "";
          const emergency =
            isProviderId(body.emergency) &&
            body.emergency !== primary &&
            body.emergency !== fallback
              ? body.emergency
              : "";
          const next: AiConfig = {
            ...current,
            primary,
            fallback,
            emergency,
            retries: Math.max(0, Math.min(2, Number(body.retries ?? current.retries ?? 1))),
            providers: {
              ...(current.providers ?? {}),
              [primary]: { ...(current.providers?.[primary] ?? {}), enabled: true },
              ...(fallback
                ? { [fallback]: { ...(current.providers?.[fallback] ?? {}), enabled: true } }
                : {}),
              ...(emergency
                ? { [emergency]: { ...(current.providers?.[emergency] ?? {}), enabled: true } }
                : {}),
            },
          };
          const savedConfig = await saveAiConfig(next);
          return Response.json({ ok: true, config: redact(savedConfig) });
        }

        return new Response("unknown action", { status: 400 });
        } catch (error) {
          return toErrorResponse(error, "ai-providers");
        }
      },
    },
  },
});
