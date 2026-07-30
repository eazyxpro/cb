import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";

interface CatalogEntry {
  id: string;
  label: string;
  defaultModel: string;
  docs: string;
  requiresBaseUrl: boolean;
  baseURL: string;
  envKeys: string[];
}

interface ProviderState {
  enabled: boolean;
  model: string;
  baseURL: string;
  hasKey: boolean;
}

interface AiConfigView {
  primary: string;
  fallback?: string;
  emergency?: string;
  retries?: number;
  providers: Record<string, ProviderState>;
}

interface LogRow {
  id: string;
  created_at: string;
  provider: string | null;
  model: string | null;
  success: boolean;
  failure_reason: string | null;
  response_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  estimated_cost: number | null;
  purpose: string | null;
}

export function AiManagementPanel({
  authHeaders,
}: {
  authHeaders: () => Promise<Record<string, string>>;
}) {
  const [config, setConfig] = useState<AiConfigView | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [drafts, setDrafts] = useState<
    Record<string, { apiKey: string; model: string; baseURL: string }>
  >({});
  const [status, setStatus] = useState<Record<string, string>>({});
  const [models, setModels] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [routingStatus, setRoutingStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const headers = await authHeaders();
    const res = await fetch("/api/ai-providers", { headers });
    if (!res.ok) return;
    const data = await res.json();
    setConfig(data.config);
    setCatalog(data.catalog);
    setLogs(data.logs ?? []);
  }, [authHeaders]);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>, key: string) => {
    setBusy(key);
    try {
      const headers = { "content-type": "application/json", ...(await authHeaders()) };
      const res = await fetch("/api/ai-providers", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok)
        throw new Error(
          data?.error ||
            data?.message ||
            (await res.text().catch(() => "Request failed")) ||
            "Request failed",
        );
      if (data.config) setConfig(data.config);
      return data;
    } finally {
      setBusy(null);
    }
  };

  const draftFor = (id: string, provider?: ProviderState, entry?: CatalogEntry) =>
    drafts[id] ?? {
      apiKey: "",
      model: provider?.model || entry?.defaultModel || "",
      baseURL: provider?.baseURL || "",
    };

  const setDraft = (
    id: string,
    patch: Partial<{ apiKey: string; model: string; baseURL: string }>,
  ) =>
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...draftFor(
          id,
          config?.providers[id],
          catalog.find((c) => c.id === id),
        ),
        ...patch,
      },
    }));

  if (!config)
    return (
      <div className="glass rounded-2xl p-6 text-sm text-muted-foreground">
        Loading AI management…
      </div>
    );

  const activeProviderId = config.primary || "gemini";
  const activeEntry = catalog.find((entry) => entry.id === activeProviderId) ?? catalog[0];
  const activeProvider = activeEntry ? config.providers[activeEntry.id] : undefined;
  const activeDraft = activeEntry ? draftFor(activeEntry.id, activeProvider, activeEntry) : null;

  const envNamesFor = (entry: CatalogEntry) => [
    ...entry.envKeys,
    ...(entry.id === "bedrock" ? ["AWS_SECRET_ACCESS_KEY", "AWS_REGION"] : []),
  ];

  const copyEnvNames = async (entry: CatalogEntry) => {
    const lines = envNamesFor(entry);
    await navigator.clipboard.writeText(lines.join("\n"));
    setStatus((prev) => ({ ...prev, [entry.id]: "OK · copied ENV variable names" }));
  };

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-2xl p-5"
      >
        <h3 className="font-display text-lg font-black">AI routing</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Pick one provider for chart scans. Save it, then enter that provider's key below.
        </p>
        <div className="mt-4 max-w-md">
          <label className="block text-xs">
            <span className="font-semibold text-muted-foreground">Active AI provider</span>
            <select
              value={activeProviderId}
              onChange={(event) => setConfig({ ...config, primary: event.target.value })}
              className="mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm"
            >
              {catalog.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          onClick={async () => {
            setRoutingStatus(null);
            try {
              const data = await post(
                {
                  action: "save-routing",
                  primary: activeProviderId,
                },
                "routing",
              );
              if (data?.config) setConfig(data.config);
              setRoutingStatus("OK · routing saved");
              void load();
            } catch (error) {
              setRoutingStatus((error as Error).message || "Routing save failed");
            }
          }}
          disabled={busy === "routing"}
          className="glow-primary mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy === "routing" ? "Saving…" : "Save routing"}
        </button>
        {routingStatus && (
          <p
            className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
              routingStatus.startsWith("OK")
                ? "border-bull/40 bg-bull/10 text-bull"
                : "border-destructive/40 bg-destructive/10 text-destructive"
            }`}
          >
            <span>{routingStatus.startsWith("OK") ? "✓" : "✕"}</span>
            {routingStatus}
          </p>
        )}

      </motion.div>

      {activeEntry && activeDraft && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass rounded-2xl p-4"
        >
          <div>
            <div className="font-semibold">{activeEntry.label}</div>
            <div className="text-[11px] text-muted-foreground">
              {activeProvider?.hasKey ? "Key stored" : "No key stored yet"}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <input
              type="password"
              placeholder={activeProvider?.hasKey ? "•••••• (leave blank to keep)" : "API key"}
              value={activeDraft.apiKey}
              onChange={(event) => setDraft(activeEntry.id, { apiKey: event.target.value })}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
            {models[activeEntry.id]?.length ? (
              <select
                value={activeDraft.model || models[activeEntry.id][0] || activeEntry.defaultModel}
                onChange={(event) => setDraft(activeEntry.id, { model: event.target.value })}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              >
                {models[activeEntry.id].map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            ) : (
              <input
                placeholder={`${activeEntry.defaultModel} (model)`}
                value={activeDraft.model}
                onChange={(event) => setDraft(activeEntry.id, { model: event.target.value })}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              />
            )}
            {activeEntry.requiresBaseUrl && (
              <input
                placeholder="Base URL / region"
                value={activeDraft.baseURL}
                onChange={(event) => setDraft(activeEntry.id, { baseURL: event.target.value })}
                className="w-full rounded-md border bg-background px-3 py-2 text-xs"
              />
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={async () => {
                const data = await post(
                  { action: "save-provider", provider: activeEntry.id, ...activeDraft },
                  `s-${activeEntry.id}`,
                );
                if (data?.config) setConfig(data.config);
                setStatus((prev) => ({ ...prev, [activeEntry.id]: "OK · provider saved" }));
                void load();
              }}
              disabled={busy === `s-${activeEntry.id}`}
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Save provider
            </button>
            <button
              onClick={async () => {
                const data = await post(
                  { action: "discover", provider: activeEntry.id, ...activeDraft },
                  `d-${activeEntry.id}`,
                );
                if (data?.models?.length) {
                  setModels((prev) => ({ ...prev, [activeEntry.id]: data.models }));
                  setDraft(activeEntry.id, { model: activeDraft.model || data.models[0] });
                }
                setStatus((prev) => ({
                  ...prev,
                  [activeEntry.id]: data?.ok
                    ? `Discovered ${data.models?.length ?? 0} models · ${data.ms}ms`
                    : `Discover failed · ${data?.error ?? "key needed later"}`,
                }));
              }}
              disabled={busy === `d-${activeEntry.id}`}
              className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
            >
              Test / discover
            </button>
            <button
              onClick={async () => {
                const data = await post(
                  { action: "test", provider: activeEntry.id, ...activeDraft },
                  `x-${activeEntry.id}`,
                );
                setStatus((prev) => ({
                  ...prev,
                  [activeEntry.id]: data?.ok
                    ? `Connected · ${data.model} · ${data.ms}ms`
                    : `Not connected · ${data?.error ?? "check the key"}`,
                }));
              }}
              disabled={busy === `x-${activeEntry.id}`}
              className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
            >
              Check connection
            </button>
            <button
              onClick={() =>
                post({ action: "remove-key", provider: activeEntry.id }, `r-${activeEntry.id}`)
              }
              className="rounded-md border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
            >
              Remove key
            </button>
            <button
              onClick={() => void copyEnvNames(activeEntry)}
              className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent"
            >
              Copy ENV names
            </button>
          </div>
          <div className="mt-3 rounded-lg border bg-background/50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Environment variable names
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {envNamesFor(activeEntry).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(name);
                    setStatus((prev) => ({ ...prev, [activeEntry.id]: `OK · copied ${name}` }));
                  }}
                  className="rounded-md border border-primary/30 bg-primary/5 px-2 py-1 font-mono text-[11px] text-primary hover:bg-primary/10"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          {status[activeEntry.id] && (
            <p
              className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                status[activeEntry.id].startsWith("OK")
                  ? "border-bull/40 bg-bull/10 text-bull"
                  : "border-destructive/40 bg-destructive/10 text-destructive"
              }`}
            >
              <span>{status[activeEntry.id].startsWith("OK") ? "✓" : "✕"}</span>
              {status[activeEntry.id]}
            </p>
          )}

        </motion.div>
      )}

      <div className="glass rounded-2xl p-5">
        <h3 className="font-display text-lg font-black">AI request logs</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2">Time</th>
                <th>Purpose</th>
                <th>Provider</th>
                <th>Model</th>
                <th>Tokens</th>
                <th>ms</th>
                <th>Cost</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-t">
                  <td className="py-2">{new Date(log.created_at).toLocaleString()}</td>
                  <td>{log.purpose ?? "—"}</td>
                  <td>{log.provider ?? "—"}</td>
                  <td className="max-w-[160px] truncate">{log.model ?? "—"}</td>
                  <td>{(log.input_tokens ?? 0) + (log.output_tokens ?? 0)}</td>
                  <td>{log.response_ms ?? "—"}</td>
                  <td>{log.estimated_cost ? `$${Number(log.estimated_cost).toFixed(4)}` : "—"}</td>
                  <td className={log.success ? "text-bull" : "text-destructive"}>
                    {log.success ? "Success" : (log.failure_reason ?? "Failed").slice(0, 60)}
                  </td>
                </tr>
              ))}
              {!logs.length && (
                <tr>
                  <td colSpan={8} className="py-4 text-muted-foreground">
                    No AI requests logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
