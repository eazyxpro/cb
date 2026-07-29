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

  const options = [
    { id: "", label: "— none —" },
    ...catalog.map((c) => ({ id: c.id, label: c.label })),
  ];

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
          The scanner calls one function. This decides which provider answers, and who takes over
          when a provider fails.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {(["primary", "fallback", "emergency"] as const).map((slot) => (
            <label key={slot} className="block text-xs">
              <span className="font-semibold capitalize text-muted-foreground">
                {slot} provider
              </span>
              <select
                value={(config[slot] as string) ?? ""}
                onChange={(e) => setConfig({ ...config, [slot]: e.target.value })}
                className="mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm"
              >
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="block text-xs">
            <span className="font-semibold text-muted-foreground">Retries per provider</span>
            <input
              type="number"
              min={0}
              max={3}
              value={config.retries ?? 1}
              onChange={(e) => setConfig({ ...config, retries: Number(e.target.value) })}
              className="mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm"
            />
          </label>
        </div>
        <button
          onClick={async () => {
            setRoutingStatus(null);
            try {
              const data = await post(
                {
                  action: "save-routing",
                  primary: config.primary,
                  fallback: config.fallback ?? "",
                  emergency: config.emergency ?? "",
                  retries: config.retries ?? 1,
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
            className={`mt-2 text-xs ${routingStatus.startsWith("OK") ? "text-bull" : "text-destructive"}`}
          >
            {routingStatus}
          </p>
        )}
      </motion.div>

      <div className="grid gap-4 lg:grid-cols-2">
        {catalog.map((entry, i) => {
          const provider = config.providers[entry.id];
          const draft = draftFor(entry.id, provider, entry);
          return (
            <motion.div
              key={entry.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="glass rounded-2xl p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{entry.label}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {provider?.hasKey
                      ? "Key stored"
                      : "No key stored — env var fallback may still apply"}
                  </div>
                </div>
                <button
                  onClick={() =>
                    post({ action: "toggle-provider", provider: entry.id }, `t-${entry.id}`)
                  }
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    provider?.enabled
                      ? "bg-primary/20 text-primary"
                      : "border text-muted-foreground"
                  }`}
                >
                  {provider?.enabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              <div className="mt-3 space-y-2">
                <input
                  type="password"
                  placeholder={provider?.hasKey ? "•••••• (leave blank to keep)" : "API key"}
                  value={draft.apiKey}
                  onChange={(e) => setDraft(entry.id, { apiKey: e.target.value })}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
                {models[entry.id]?.length ? (
                  <select
                    value={draft.model || models[entry.id][0] || entry.defaultModel}
                    onChange={(e) => setDraft(entry.id, { model: e.target.value })}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    {models[entry.id].map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    placeholder={`${entry.defaultModel} (auto-filled after Test/Discover)`}
                    value={draft.model}
                    onChange={(e) => setDraft(entry.id, { model: e.target.value })}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                )}
                {entry.requiresBaseUrl && (
                  <input
                    placeholder="Base URL (e.g. https://LOCATION-aiplatform.googleapis.com/v1/projects/ID/locations/LOCATION/endpoints/openapi)"
                    value={draft.baseURL}
                    onChange={(e) => setDraft(entry.id, { baseURL: e.target.value })}
                    className="w-full rounded-md border bg-background px-3 py-2 text-xs"
                  />
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={() =>
                    post({ action: "save-provider", provider: entry.id, ...draft }, `s-${entry.id}`)
                  }
                  disabled={busy === `s-${entry.id}`}
                  className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  onClick={async () => {
                    const data = await post(
                      { action: "discover", provider: entry.id, ...draft },
                      `d-${entry.id}`,
                    );
                    if (data?.models?.length) {
                      setModels((prev) => ({ ...prev, [entry.id]: data.models }));
                      setDraft(entry.id, { model: draft.model || data.models[0] });
                    }
                    setStatus((prev) => ({
                      ...prev,
                      [entry.id]: data?.ok
                        ? `Discovered ${data.models?.length ?? 0} models · ${data.ms}ms`
                        : `Discover failed · ${data?.error ?? "key needed later"}`,
                    }));
                  }}
                  disabled={busy === `d-${entry.id}`}
                  className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                >
                  Test / discover
                </button>
                <button
                  onClick={async () => {
                    const data = await post(
                      { action: "test", provider: entry.id, ...draft },
                      `x-${entry.id}`,
                    );
                    setStatus((prev) => ({
                      ...prev,
                      [entry.id]: data?.ok
                        ? `Connected · ${data.model} · ${data.ms}ms`
                        : `Not connected yet · ${data?.error ?? "add the key when you have it"}`,
                    }));
                  }}
                  disabled={busy === `x-${entry.id}`}
                  className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
                >
                  Check connection
                </button>
                <button
                  onClick={() =>
                    post({ action: "remove-key", provider: entry.id }, `r-${entry.id}`)
                  }
                  className="rounded-md border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
                >
                  Remove key
                </button>
                <button
                  onClick={() => void copyEnvNames(entry)}
                  className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent"
                >
                  Copy Render ENV names
                </button>
                <a
                  href={entry.docs}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-muted-foreground underline"
                >
                  Get key later
                </a>
              </div>
              <div className="mt-3 rounded-lg border bg-background/50 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Render ENV variable names
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {envNamesFor(entry).map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(name);
                        setStatus((prev) => ({ ...prev, [entry.id]: `OK · copied ${name}` }));
                      }}
                      className="rounded-md border border-primary/30 bg-primary/5 px-2 py-1 font-mono text-[11px] text-primary hover:bg-primary/10"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              {status[entry.id] && (
                <p
                  className={`mt-2 text-[11px] ${status[entry.id].startsWith("OK") ? "text-bull" : "text-destructive"}`}
                >
                  {status[entry.id]}
                </p>
              )}
            </motion.div>
          );
        })}
      </div>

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
