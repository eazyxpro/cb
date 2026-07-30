import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface SignalRow {
  id: string;
  pair: string;
  order_type: string;
  entry: string | null;
  stop_loss: string | null;
  tp1: string | null;
  tp2: string | null;
  tp3: string | null;
  risk_note: string | null;
  confidence: number | null;
  notes: string | null;
  status: string;
  audiences: string[];
  published_at: string | null;
  created_at: string;
}

interface UpdateRow {
  id: string;
  signal_id: string;
  kind: string;
  message: string | null;
  created_at: string;
}

const ORDER_TYPES: [string, string][] = [
  ["buy", "Buy (market)"],
  ["sell", "Sell (market)"],
  ["buy_limit", "Buy limit"],
  ["sell_limit", "Sell limit"],
  ["buy_stop", "Buy stop"],
  ["sell_stop", "Sell stop"],
];

const AUDIENCES: [string, string][] = [
  ["free_trial", "Free trial (3 per week)"],
  ["scanner", "Scanner package"],
  ["signals", "Signals package ($11/mo)"],
  ["pro", "Pro"],
  ["elite", "Elite"],
];

const UPDATE_KINDS: [string, string][] = [
  ["break_even", "Moved to break even"],
  ["partial_close", "Partial close"],
  ["tp1_hit", "TP1 hit"],
  ["tp2_hit", "TP2 hit"],
  ["tp3_hit", "TP3 hit"],
  ["sl_hit", "Stop loss hit"],
  ["re_entry", "Re-entry"],
  ["closed", "Closed"],
  ["note", "Note"],
];

const emptyForm = {
  pair: "",
  order_type: "buy",
  entry: "",
  stop_loss: "",
  tp1: "",
  tp2: "",
  tp3: "",
  risk_note: "",
  confidence: "",
  notes: "",
  audiences: ["signals", "pro", "elite"] as string[],
};

function signalText(signal: SignalRow) {
  const line = (label: string, value?: string | null) => (value ? `${label}: ${value}\n` : "");
  return (
    `${signal.pair} — ${signal.order_type.replace("_", " ").toUpperCase()}\n` +
    line("Entry", signal.entry) +
    line("Stop loss", signal.stop_loss) +
    line("TP1", signal.tp1) +
    line("TP2", signal.tp2) +
    line("TP3", signal.tp3) +
    line("Risk", signal.risk_note) +
    (signal.confidence != null ? `Confidence: ${signal.confidence}%\n` : "") +
    line("Notes", signal.notes)
  ).trim();
}

export function SignalsPanel({
  authHeaders,
}: {
  authHeaders: () => Promise<Record<string, string>>;
}) {
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [updates, setUpdates] = useState<UpdateRow[]>([]);
  const [form, setForm] = useState({ ...emptyForm });
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [pastedText, setPastedText] = useState("");

  const load = useCallback(async () => {
    const headers = await authHeaders();
    const res = await fetch("/api/admin-signals", { headers });
    if (!res.ok) {
      setStatus(`Could not load signals · ${await res.text().catch(() => res.status)}`);
      setLoaded(true);
      return;
    }
    const data = await res.json();
    setSignals(data.signals ?? []);
    setUpdates(data.updates ?? []);
    setLoaded(true);
  }, [authHeaders]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (
    method: string,
    body: Record<string, unknown>,
    query = "",
  ): Promise<boolean> => {
    setBusy(true);
    setStatus(null);
    try {
      const headers = { "content-type": "application/json", ...(await authHeaders()) };
      const res = await fetch(`/api/admin-signals${query}`, {
        method,
        headers,
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => "Request failed"));
      await load();
      return true;
    } catch (error) {
      setStatus((error as Error).message || "Request failed");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (publish: boolean) => {
    const ok = await send("POST", {
      ...form,
      confidence: form.confidence ? Number(form.confidence) : undefined,
      status: publish ? "published" : "draft",
    });
    if (ok) {
      setForm({ ...emptyForm });
      setStatus(publish ? "OK · signal published" : "OK · draft saved");
    }
  };

  const handleAiResult = (draft: any, verdict: string) => {
    setForm((current) => ({
      ...current,
      pair: draft.pair || current.pair,
      order_type: draft.order_type || current.order_type,
      entry: draft.entry,
      stop_loss: draft.stop_loss,
      tp1: draft.tp1,
      tp2: draft.tp2,
      tp3: draft.tp3,
      risk_note: draft.risk_note,
      confidence: draft.confidence != null ? String(draft.confidence) : "",
      notes: draft.notes,
    }));
    setStatus(
      verdict === "WAIT" || verdict === "NO_STRATEGY_MATCH"
        ? `Engine says ${verdict.replace(/_/g, " ")} — review carefully.`
        : `OK · draft filled (${verdict.replace(/_/g, " ")}). Review, then publish.`,
    );
  };

  const draftFromChart = async (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []).slice(0, 4);
    if (!files.length) return;
    setAiBusy(true);
    setStatus(null);
    try {
      const images = await Promise.all(
        files.map(
          (file) =>
            new Promise<{ dataUrl: string; mime: string }>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve({ dataUrl: String(reader.result), mime: file.type || "image/png" });
              reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
              reader.readAsDataURL(file);
            }),
        ),
      );
      const headers = { "content-type": "application/json", ...(await authHeaders()) };
      const res = await fetch("/api/admin-signals", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "analyze", images, tradingMode: "auto" }),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => "Analysis failed"));
      const { draft } = await res.json();
      handleAiResult(draft, draft.verdict);
    } catch (error) {
      setStatus((error as Error).message || "Chart analysis failed");
    } finally {
      setAiBusy(false);
    }
  };

  const draftFromText = async () => {
    if (!pastedText.trim()) return;
    setAiBusy(true);
    setStatus(null);
    try {
      const headers = { "content-type": "application/json", ...(await authHeaders()) };
      const res = await fetch("/api/admin-signals", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "analyze-text", message: pastedText }),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => "Text analysis failed"));
      const { draft } = await res.json();
      handleAiResult(draft, draft.verdict);
      setPastedText("");
    } catch (error) {
      setStatus((error as Error).message || "Text analysis failed");
    } finally {
      setAiBusy(false);
    }
  };

  const field = (label: string, key: keyof typeof emptyForm, placeholder = "") => (
    <label className="block text-xs">
      <span className="font-semibold text-muted-foreground">{label}</span>
      <input
        value={String(form[key] ?? "")}
        placeholder={placeholder}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
    </label>
  );

  const hasDraft = !!form.pair;

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-2xl p-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-black tracking-tight">Signal Studio</h3>
            <p className="text-xs text-muted-foreground">
              Automated signal entry via chart analysis or text parsing.
            </p>
          </div>
          {hasDraft && (
            <button
              onClick={() => {
                setForm({ ...emptyForm });
                setStatus(null);
              }}
              className="text-[10px] font-bold uppercase tracking-widest text-destructive hover:underline"
            >
              Clear Draft
            </button>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {/* Chart Upload */}
          <div className="rounded-xl border border-dashed bg-surface/40 p-5 text-center transition hover:border-primary/50">
            <p className="text-xs font-bold">Chart Upload</p>
            <p className="mt-1 text-[10px] text-muted-foreground">Drop chart screenshots here</p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-primary/10 px-4 py-2 text-xs font-bold text-primary hover:bg-primary/20">
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                disabled={aiBusy || busy}
                onChange={(event) => {
                  void draftFromChart(event.target.files);
                  event.target.value = "";
                }}
              />
              {aiBusy ? "Analyzing..." : "Select Files"}
            </label>
          </div>

          {/* Text Paste */}
          <div className="rounded-xl border border-dashed bg-surface/40 p-5 flex flex-col">
            <p className="text-xs font-bold">Copy-Paste Workflow</p>
            <textarea
              placeholder="Paste raw signal text (e.g. from Telegram)..."
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              className="mt-2 min-h-[60px] flex-1 rounded-lg border bg-background/50 p-2 text-[11px] focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              onClick={() => void draftFromText()}
              disabled={aiBusy || busy || !pastedText.trim()}
              className="mt-2 w-full rounded-lg bg-primary py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-50"
            >
              {aiBusy ? "Parsing..." : "Parse Text"}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {hasDraft && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-6 border-t pt-6"
            >
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
                Review & Publish
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {field("Pair", "pair", "XAUUSD")}
                <label className="block text-xs">
                  <span className="font-semibold text-muted-foreground">Order type</span>
                  <select
                    value={form.order_type}
                    onChange={(event) => setForm({ ...form, order_type: event.target.value })}
                    className="mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm"
                  >
                    {ORDER_TYPES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {field("Entry", "entry", "2412.50")}
                {field("Stop loss", "stop_loss", "2405.00")}
                {field("TP1", "tp1")}
                {field("TP2", "tp2")}
                {field("TP3", "tp3")}
                {field("Risk", "risk_note", "1% per trade")}
                {field("Confidence %", "confidence", "82")}
                <label className="block text-xs sm:col-span-2 lg:col-span-3">
                  <span className="font-semibold text-muted-foreground">Notes</span>
                  <input
                    value={form.notes}
                    onChange={(event) => setForm({ ...form, notes: event.target.value })}
                    className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm"
                  />
                </label>
              </div>

              <div className="mt-4">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Audience
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AUDIENCES.map(([value, label]) => {
                    const active = form.audiences.includes(value);
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            audiences: active
                              ? form.audiences.filter((item) => item !== value)
                              : [...form.audiences, value],
                          })
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border text-muted-foreground hover:bg-accent"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  onClick={() => void submit(true)}
                  disabled={busy}
                  className="glow-primary rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {busy ? "Working…" : "Publish Now"}
                </button>
                <button
                  onClick={() => void submit(false)}
                  disabled={busy}
                  className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent disabled:opacity-50"
                >
                  Save Draft
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {status && (
          <p
            className={`mt-4 inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              status.startsWith("OK")
                ? "border-bull/40 bg-bull/10 text-bull"
                : "border-destructive/40 bg-destructive/10 text-destructive"
            }`}
          >
            <span>{status.startsWith("OK") ? "✓" : "✕"}</span>
            {status}
          </p>
        )}
      </motion.div>

      {/* Signals List */}
      <div className="space-y-3">
        {!loaded && (
          <div className="glass rounded-2xl p-5 text-sm text-muted-foreground">
            Loading history…
          </div>
        )}
        {loaded && !signals.length && (
          <div className="glass rounded-2xl p-5 text-sm text-muted-foreground text-center py-12">
            No signals published yet.
          </div>
        )}
        {signals.map((signal) => (
          <motion.div
            key={signal.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass rounded-2xl p-4 overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-display text-base font-black uppercase">
                  {signal.pair} · {signal.order_type.replace("_", " ")}
                </div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-widest mt-0.5">
                  {signal.status} · {new Date(signal.published_at ?? signal.created_at).toLocaleDateString()} · {signal.audiences.join(", ")}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(signalText(signal));
                    setStatus("OK · signal copied");
                  }}
                  className="rounded border px-2 py-1 text-[10px] font-bold uppercase hover:bg-accent"
                >
                  Copy
                </button>
                <button
                  onClick={() =>
                    void send(
                      "PATCH",
                      { action: signal.status === "published" ? "unpublish" : "publish" },
                      `?id=${signal.id}`,
                    )
                  }
                  className="rounded border px-2 py-1 text-[10px] font-bold uppercase hover:bg-accent"
                >
                  {signal.status === "published" ? "Draft" : "Publish"}
                </button>
                <button
                  onClick={async () => {
                    if (!confirm("Delete this signal?")) return;
                    setBusy(true);
                    const headers = await authHeaders();
                    await fetch(`/api/admin-signals?id=${signal.id}`, {
                      method: "DELETE",
                      headers,
                    });
                    setBusy(false);
                    void load();
                  }}
                  className="rounded border border-destructive/40 px-2 py-1 text-[10px] font-bold uppercase text-destructive hover:bg-destructive/10"
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-2 grid-cols-3 lg:grid-cols-6">
              {[
                ["Entry", signal.entry],
                ["SL", signal.stop_loss],
                ["TP1", signal.tp1],
                ["TP2", signal.tp2],
                ["TP3", signal.tp3],
                ["Risk", signal.risk_note],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border bg-background/50 px-2 py-1.5">
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground mb-0.5">
                    {label}
                  </div>
                  <div className="font-bold text-xs truncate">{value || "—"}</div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-4">
              {UPDATE_KINDS.map(([kind, label]) => (
                <button
                  key={kind}
                  onClick={() =>
                    void send("POST", { action: "add-update", signal_id: signal.id, kind })
                  }
                  disabled={busy}
                  className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50 transition"
                >
                  {label}
                </button>
              ))}
            </div>

            {updates.filter((update) => update.signal_id === signal.id).length > 0 && (
              <ul className="mt-3 space-y-1 text-[10px] border-l-2 border-primary/20 pl-3">
                {updates
                  .filter((update) => update.signal_id === signal.id)
                  .map((update) => (
                    <li key={update.id} className="text-muted-foreground">
                      <span className="text-foreground font-semibold uppercase mr-2">
                        {update.kind.replace(/_/g, " ")}
                      </span>
                      {update.message && `· ${update.message} `}
                      <span className="opacity-50">
                        {new Date(update.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </li>
                  ))}
              </ul>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
