import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";

interface ModelMeta {
  id: string;
  label: string;
  stars: number;
  speed: string;
  reasoning: string;
  usage: string;
}

interface HealthRow {
  provider: string;
  requests: number;
  successRate: number;
  avgMs: number;
  cost: number;
  health: string;
}

interface CatalogEntry {
  id: string;
  label: string;
  defaultModel: string;
  docs: string;
  requiresBaseUrl: boolean;
  baseURL: string;
  envKeys: string[];
  models?: ModelMeta[];
  taskModels?: Record<string, string>;
}

interface ProviderState {
  enabled: boolean;
  model: string;
  baseURL: string;
  hasKey: boolean;
  fromEnv?: boolean;
  keyBroken?: boolean;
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

type Draft = { apiKey: string; model: string; baseURL: string };

export function AiManagementPanel({
  authHeaders,
}: {
  authHeaders: () => Promise<Record<string, string>>;
}) {
  const [config, setConfig] = useState<AiConfigView | null>(null);
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [status, setStatus] = useState<Record<string, string>>({});
  const [models, setModels] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [routingStatus, setRoutingStatus] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [health, setHealth] = useState<HealthRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const headers = await authHeaders();
      // Never let a hung backend leave this panel spinning forever.
      const res = await fetch("/api/ai-providers", {
        headers,
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        throw new Error(
          res.status === 401 || res.status === 403
            ? "Your admin session expired. Sign out and back in, then reopen AI Management."
            : detail || `AI Management could not load (HTTP ${res.status}).`,
        );
      }
      const data = await res.json();
      setConfig(data.config);
      setCatalog(data.catalog);
      setLogs(data.logs ?? []);
      setHealth(data.health ?? []);
      setSelectedProvider((prev) => prev || data.config?.primary || data.catalog?.[0]?.id || "");
    } catch (error) {
      setLoadError(
        (error as Error).name === "TimeoutError"
          ? "AI Management timed out while loading. Check your AI provider keys, then retry."
          : (error as Error).message,
      );
    } finally {
      setLoaded(true);
    }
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
      const responseText = await res.text();
      let data: any = {};
      if (responseText) {
        try {
          data = JSON.parse(responseText);
        } catch {
          data = {};
        }
      }
      if (!res.ok) throw new Error(data?.error || data?.message || responseText || "Request failed");
      if (data.config) setConfig(data.config);
      return data;
    } finally {
      setBusy(null);
    }
  };

  const draftFor = (id: string, provider?: ProviderState, entry?: CatalogEntry): Draft =>
    drafts[id] ?? {
      apiKey: "",
      model: provider?.model || entry?.defaultModel || "",
      baseURL: provider?.baseURL || "",
    };

  const setDraft = (id: string, patch: Partial<Draft>) =>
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
      <div className="glass space-y-3 rounded-2xl p-6 text-sm text-muted-foreground">
        {!loaded && <p>Loading AI management…</p>}
        {loaded && (
          <>
            <p className="font-semibold text-destructive">
              {loadError ?? "AI Management could not load."}
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
            >
              Retry
            </button>
          </>
        )}
      </div>
    );


  const activeEntry =
    catalog.find((entry) => entry.id === selectedProvider) ??
    catalog.find((entry) => entry.id === config.primary) ??
    catalog[0];
  const activeProvider = activeEntry ? config.providers[activeEntry.id] : undefined;
  const activeDraft = activeEntry ? draftFor(activeEntry.id, activeProvider, activeEntry) : null;

  const envNamesFor = (entry: CatalogEntry) => [
    ...entry.envKeys,
    ...(entry.id === "bedrock" ? ["AWS_SECRET_ACCESS_KEY", "AWS_REGION"] : []),
  ];

  const pill = (text: string) => (
    <p
      className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
        text.startsWith("OK") || text.startsWith("Connected") || text.startsWith("Discovered")
          ? "border-bull/40 bg-bull/10 text-bull"
          : "border-destructive/40 bg-destructive/10 text-destructive"
      }`}
    >
      <span>
        {text.startsWith("OK") || text.startsWith("Connected") || text.startsWith("Discovered")
          ? "✓"
          : "✕"}
      </span>
      {text}
    </p>
  );

  const routingSelect = (
    label: string,
    value: string,
    onChange: (next: string) => void,
    allowNone: boolean,
  ) => (
    <label className="block text-xs">
      <span className="font-semibold text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm"
      >
        {allowNone && <option value="">None</option>}
        {catalog.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-2xl p-5"
      >
        <h3 className="font-display text-lg font-black">AI health (last 7 days)</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Live status of every provider that has been used, so you can see at a glance what is
          working, how fast it is, and what it costs.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.map((entry) => {
            const row = health.find((item) => item.provider === entry.id);
            const state = config.providers[entry.id];
            const role =
              config.primary === entry.id
                ? "Primary"
                : config.fallback === entry.id
                  ? "Fallback"
                  : config.emergency === entry.id
                    ? "Emergency"
                    : "Standby";
            const healthy = row ? row.health === "Healthy" : state?.hasKey;
            return (
              <div key={entry.id} className="rounded-xl border bg-background/50 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">{entry.label}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      healthy
                        ? "bg-bull/15 text-bull"
                        : state?.hasKey
                          ? "bg-destructive/15 text-destructive"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {row ? row.health : state?.hasKey ? "Ready" : "No key"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] uppercase tracking-widest text-muted-foreground">
                  {role}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div>
                    <p className="font-bold">{row?.requests ?? 0}</p>
                    <p className="text-[10px] text-muted-foreground">Calls</p>
                  </div>
                  <div>
                    <p className="font-bold">{row ? `${row.successRate}%` : "—"}</p>
                    <p className="text-[10px] text-muted-foreground">Success</p>
                  </div>
                  <div>
                    <p className="font-bold">{row?.avgMs ? `${row.avgMs}ms` : "—"}</p>
                    <p className="text-[10px] text-muted-foreground">Speed</p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Spend: {row?.cost ? `$${row.cost.toFixed(4)}` : "$0.0000"}
                </p>
              </div>
            );
          })}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-2xl p-5"
      >
        <h3 className="font-display text-lg font-black">AI routing</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Primary runs first. If it fails, Fallback runs. If that fails, Emergency runs. Routing is
          saved in the database and survives refresh, logout and new deployments.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {routingSelect(
            "Primary",
            config.primary || "gemini",
            (next) => setConfig({ ...config, primary: next }),
            false,
          )}
          {routingSelect(
            "Fallback",
            config.fallback ?? "",
            (next) => setConfig({ ...config, fallback: next }),
            true,
          )}
          {routingSelect(
            "Emergency",
            config.emergency ?? "",
            (next) => setConfig({ ...config, emergency: next }),
            true,
          )}
          <label className="block text-xs">
            <span className="font-semibold text-muted-foreground">Automatic retries</span>
            <select
              value={String(config.retries ?? 1)}
              onChange={(event) => setConfig({ ...config, retries: Number(event.target.value) })}
              className="mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm"
            >
              <option value="0">0</option>
              <option value="1">1</option>
              <option value="2">2</option>
            </select>
          </label>
        </div>
        <button
          onClick={async () => {
            setRoutingStatus(null);
            try {
              await post(
                {
                  action: "save-routing",
                  primary: config.primary,
                  fallback: config.fallback ?? "",
                  emergency: config.emergency ?? "",
                  retries: config.retries ?? 1,
                },
                "routing",
              );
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
        {routingStatus && pill(routingStatus)}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-2xl p-4"
      >
        <label className="block text-xs">
          <span className="font-semibold text-muted-foreground">Configure provider key</span>
          <select
            value={activeEntry?.id ?? ""}
            onChange={(event) => setSelectedProvider(event.target.value)}
            className="mt-1 w-full max-w-md rounded-md border bg-background px-2 py-2 text-sm"
          >
            {catalog.map((entry) => {
              const state = config.providers[entry.id];
              return (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                  {state?.hasKey ? " · key stored" : ""}
                </option>
              );
            })}
          </select>
        </label>

        {activeEntry && activeDraft && (
          <>
            <div className="mt-4 text-[11px] text-muted-foreground">
              {activeProvider?.keyBroken
                ? "A key is stored but cannot be read with the current AI_KEYS_ENCRYPTION_SECRET. Enter the key again."
                : activeProvider?.fromEnv
                  ? "Using the key from your environment variables."
                  : activeProvider?.hasKey
                    ? "Key stored & locked. Unlock to change it, or Remove key to clear."
                    : "No key stored yet — paste a key and Save."}
            </div>

            <div className="mt-3 space-y-2">
              {(() => {
                const pid = activeEntry.id;
                const canEdit = !activeProvider?.hasKey || !!unlocked[pid] || activeProvider?.keyBroken;
                if (!canEdit) {
                  return (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 rounded-md border bg-background/60 px-3 py-2 font-mono text-sm text-muted-foreground">
                        •••••••• key stored · locked
                      </div>
                      <button
                        type="button"
                        onClick={() => setUnlocked((p) => ({ ...p, [pid]: true }))}
                        className="shrink-0 rounded-md border border-primary/40 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10"
                      >
                        Unlock to edit
                      </button>
                    </div>
                  );
                }
                return (
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      placeholder={activeProvider?.hasKey ? "Enter a new key to replace" : "Paste your API key here"}
                      value={activeDraft.apiKey}
                      onChange={(event) => setDraft(pid, { apiKey: event.target.value })}
                      className="flex-1 rounded-md border bg-background px-3 py-2 text-sm"
                    />
                    {activeProvider?.hasKey && !activeProvider?.keyBroken && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnlocked((p) => ({ ...p, [pid]: false }));
                          setDraft(pid, { apiKey: "" });
                        }}
                        className="shrink-0 rounded-md border px-3 py-2 text-xs font-semibold hover:bg-accent"
                      >
                        Lock
                      </button>
                    )}
                  </div>
                );
              })()}
              {(() => {
                const detected = models[activeEntry.id] ?? [];
                const known = activeEntry.models ?? [];
                const options = detected.length
                  ? detected.map((id) => ({
                      id,
                      label: known.find((m) => m.id === id)?.label ?? id,
                    }))
                  : known.map((m) => ({ id: m.id, label: m.label }));
                if (!options.length) {
                  return (
                    <input
                      placeholder={`${activeEntry.defaultModel} (model — detected automatically after save)`}
                      value={activeDraft.model}
                      onChange={(event) => setDraft(activeEntry.id, { model: event.target.value })}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                    />
                  );
                }
                return (
                  <select
                    value={activeDraft.model || options[0].id}
                    onChange={(event) => setDraft(activeEntry.id, { model: event.target.value })}
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                  >
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                );
              })()}
              {activeEntry.models?.length ? (
                <div className="rounded-lg border bg-background/40 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Model guide — the scanner picks the right one automatically
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {activeEntry.models.map((model) => (
                      <li key={model.id} className="text-[11px]">
                        <span className="font-semibold">{model.label}</span>{" "}
                        <span className="text-primary">{"★".repeat(model.stars)}</span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {model.speed} · {model.reasoning} reasoning · {model.usage}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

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
                  try {
                    const data = await post(
                      { action: "save-provider", provider: activeEntry.id, ...activeDraft },
                      `s-${activeEntry.id}`,
                    );
                    if (data?.models?.length) {
                      setModels((prev) => ({ ...prev, [activeEntry.id]: data.models }));
                      if (!activeDraft.model)
                        setDraft(activeEntry.id, { model: data.recommendedModel });
                    }
                    setDraft(activeEntry.id, { apiKey: "" });
                    setUnlocked((p) => ({ ...p, [activeEntry.id]: false }));
                    setStatus((prev) => ({
                      ...prev,
                      [activeEntry.id]: `OK · key saved securely${
                        data?.models?.length ? ` · ${data.models.length} models detected` : ""
                      }`,
                    }));
                    void load();
                  } catch (error) {
                    setStatus((prev) => ({
                      ...prev,
                      [activeEntry.id]: (error as Error).message || "Save failed",
                    }));
                  }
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
                      : `Discover failed · ${data?.error ?? "key needed first"}`,
                  }));
                }}
                disabled={busy === `d-${activeEntry.id}`}
                className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-accent disabled:opacity-50"
              >
                Detect models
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
                onClick={async () => {
                  await post(
                    { action: "remove-key", provider: activeEntry.id },
                    `r-${activeEntry.id}`,
                  );
                  setStatus((prev) => ({ ...prev, [activeEntry.id]: "OK · key removed" }));
                  void load();
                }}
                className="rounded-md border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
              >
                Remove key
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
            {status[activeEntry.id] && pill(status[activeEntry.id])}
          </>
        )}
      </motion.div>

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
