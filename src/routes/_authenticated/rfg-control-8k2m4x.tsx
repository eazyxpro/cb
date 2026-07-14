import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/components/AuthGate";

export const Route = createFileRoute("/_authenticated/rfg-control-8k2m4x")({
  head: () => ({
    meta: [
      { title: "RFG Control — RFG AI" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

async function apiFetch(url: string, init: RequestInit = {}) {
  const auth = await authHeaders();
  const headers = new Headers(init.headers);
  Object.entries(auth).forEach(([k, v]) => headers.set(k, v));
  return fetch(url, { ...init, headers });
}

interface Strategy {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  enabled: boolean;
  created_at: string;
  short_code?: string | null;
  weight?: number | null;
}

interface Doc {
  id: string;
  strategy_id: string;
  kind: string;
  title: string;
  mime: string | null;
  created_at: string;
  extracted_text: string | null;
}

interface Analysis {
  id: string;
  pair: string | null;
  verdict: string;
  confidence: string | null;
  confidence_score: number | null;
  image_count: number;
  created_at: string;
}

const DOC_KINDS: Array<{ value: string; label: string }> = [
  { value: "pdf", label: "PDF Strategy Guide" },
  { value: "note", label: "Note / Rule (text)" },
  { value: "chart", label: "Annotated Chart" },
  { value: "win_example", label: "Winning Example" },
  { value: "loss_example", label: "Losing Example" },
  { value: "correction", label: "Correction" },
];

function AdminPage() {
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [tab, setTab] = useState<"strategies" | "history">("strategies");
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [docsByStrategy, setDocsByStrategy] = useState<Record<string, Doc[]>>({});
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        navigate({ to: "/auth" });
        return;
      }
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id);
      const isAdmin = (roles ?? []).some((r) => r.role === "admin" || r.role === "super_admin");
      setAllowed(isAdmin);
      setChecked(true);
      if (!isAdmin) navigate({ to: "/" });
    })();
  }, [navigate]);

  const loadStrategies = useCallback(async () => {
    const res = await apiFetch("/api/strategies");
    if (res.ok) {
      const data = await res.json();
      setStrategies(data.strategies ?? []);
    }
  }, []);

  const loadDocs = useCallback(async (strategyId: string) => {
    const res = await apiFetch(`/api/documents?strategyId=${strategyId}`);
    if (res.ok) {
      const data = await res.json();
      setDocsByStrategy((p) => ({ ...p, [strategyId]: data.documents ?? [] }));
    }
  }, []);

  const loadHistory = useCallback(async () => {
    const res = await apiFetch("/api/history");
    if (res.ok) {
      const data = await res.json();
      setAnalyses(data.analyses ?? []);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    loadStrategies();
    loadHistory();
  }, [allowed, loadStrategies, loadHistory]);

  if (!checked) return <div className="p-20 text-center text-sm text-muted-foreground">Verifying access…</div>;
  if (!allowed) return null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">RFG Control</h1>
          <p className="text-sm text-muted-foreground">
            Knowledge base for the AI. Every upload is indexed and stored as searchable strategy text.
          </p>
        </div>
        <div className="rounded-md border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs text-primary">
          Super Admin
        </div>
      </div>


      <div className="mb-6 inline-flex rounded-lg border bg-surface p-1">
        <button
          onClick={() => setTab("strategies")}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${tab === "strategies" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          Strategies & Documents
        </button>
        <button
          onClick={() => setTab("history")}
          className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${tab === "history" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
        >
          Analysis History
        </button>
      </div>

      {tab === "strategies" && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <NewStrategyForm onCreated={loadStrategies} />
          <div className="space-y-3">
            {strategies.length === 0 && (
              <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
                No strategies yet. Create one on the left to get started.
              </div>
            )}
            <AnimatePresence>
              {strategies.map((s) => (
                <motion.div
                  key={s.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="glass overflow-hidden rounded-xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {s.short_code && (
                          <span className="rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 mono text-[10px] font-bold text-primary">
                            {s.short_code}
                          </span>
                        )}
                        <h3 className="truncate font-semibold">{s.name}</h3>
                        {s.category && (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase tracking-wider">
                            {s.category}
                          </span>
                        )}
                        <span className="text-[10px] text-muted-foreground">
                          Weight {s.weight ?? 1}
                        </span>
                      </div>
                      {s.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{s.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={s.enabled}
                          onChange={async (e) => {
                            await apiFetch("/api/strategies", {
                              method: "PATCH",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({ id: s.id, enabled: e.target.checked }),
                            });
                            loadStrategies();
                          }}
                        />
                        <span className={s.enabled ? "text-bull" : "text-muted-foreground"}>
                          {s.enabled ? "Enabled" : "Disabled"}
                        </span>
                      </label>
                      <button
                        onClick={async () => {
                          if (expandedId !== s.id) await loadDocs(s.id);
                          setExpandedId(expandedId === s.id ? null : s.id);
                        }}
                        className="rounded-md border px-3 py-1 text-xs hover:bg-accent"
                      >
                        {expandedId === s.id ? "Close" : "Manage docs"}
                      </button>
                      <button
                        onClick={async () => {
                          if (!confirm(`Delete "${s.name}" and all its documents?`)) return;
                          await apiFetch("/api/strategies", {
                            method: "DELETE",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ id: s.id }),
                          });
                          loadStrategies();
                        }}
                        className="rounded-md border border-destructive/50 px-3 py-1 text-xs text-destructive hover:bg-destructive/10"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  {expandedId === s.id && (
                    <DocsPanel
                      strategyId={s.id}
                      docs={docsByStrategy[s.id] ?? []}
                      onChange={() => loadDocs(s.id)}
                    />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {tab === "history" && (
        <div className="glass overflow-hidden rounded-xl">
          {analyses.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">No analyses yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-surface-elevated text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3">Time</th>
                  <th className="p-3">Pair</th>
                  <th className="p-3">Verdict</th>
                  <th className="p-3">Confidence</th>
                  <th className="p-3">Images</th>
                </tr>
              </thead>
              <tbody>
                {analyses.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-3 text-muted-foreground mono text-xs">
                      {new Date(a.created_at).toLocaleString()}
                    </td>
                    <td className="p-3 mono">{a.pair ?? "—"}</td>
                    <td className="p-3">{a.verdict}</td>
                    <td className="p-3">
                      {a.confidence} {a.confidence_score != null ? `(${a.confidence_score})` : ""}
                    </td>
                    <td className="p-3">{a.image_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </main>
  );
}

function NewStrategyForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [weight, setWeight] = useState(1);
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        await apiFetch("/api/strategies", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name,
            category,
            description,
            short_code: shortCode,
            weight,
          }),
        });
        setName("");
        setShortCode("");
        setCategory("");
        setDescription("");
        setWeight(1);
        setBusy(false);
        onCreated();
      }}
      className="glass sticky top-24 h-fit space-y-3 rounded-xl p-5"
    >
      <h2 className="font-semibold">New Strategy</h2>
      <div className="grid grid-cols-[1fr_90px] gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Eagle Way"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Code</label>
          <input
            value={shortCode}
            onChange={(e) => setShortCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="EW"
            className="w-full rounded-md border bg-background px-2 py-2 mono text-sm uppercase"
          />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Category</label>
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="e.g. Reversal, Scalping"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">
          Weight ({weight}) — how much this strategy counts toward the final signal
        </label>
        <input
          type="range"
          min={1}
          max={10}
          value={weight}
          onChange={(e) => setWeight(Number(e.target.value))}
          className="w-full"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Description</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short summary; the AI reads this too."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <button
        disabled={busy}
        className="glow-primary w-full rounded-md bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
        {busy ? "Creating…" : "Create Strategy"}
      </button>
    </form>
  );
}

function DocsPanel({
  strategyId,
  docs,
  onChange,
}: {
  strategyId: string;
  docs: Doc[];
  onChange: () => void;
}) {
  const [kind, setKind] = useState("pdf");
  const [title, setTitle] = useState("");
  const [noteText, setNoteText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const form = new FormData();
      form.set("strategyId", strategyId);
      form.set("kind", kind);
      form.set("title", title || (file?.name ?? "Untitled"));
      if (kind === "note") {
        if (!noteText.trim()) {
          setError("Note text required");
          setBusy(false);
          return;
        }
        form.set("noteText", noteText);
      } else {
        if (!file) {
          setError("File required");
          setBusy(false);
          return;
        }
        form.set("file", file);
      }
      const res = await apiFetch("/api/documents", { method: "POST", body: form });
      if (!res.ok) {
        setError(await res.text());
      } else {
        setTitle("");
        setNoteText("");
        setFile(null);
        onChange();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-t bg-surface-elevated/40 p-4">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[160px_1fr_auto]">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="rounded-md border bg-background px-2 py-2 text-sm"
        >
          {DOC_KINDS.map((k) => (
            <option key={k.value} value={k.value}>{k.label}</option>
          ))}
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (optional)"
          className="rounded-md border bg-background px-3 py-2 text-sm"
        />
        <button
          disabled={busy}
          className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Uploading…" : "Add"}
        </button>
        {kind === "note" ? (
          <textarea
            rows={3}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Paste rules, notes, or corrections here…"
            className="sm:col-span-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
        ) : (
          <input
            type="file"
            accept={kind === "pdf" ? "application/pdf,.pdf" : "image/*,application/pdf"}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="sm:col-span-3 rounded-md border bg-background px-3 py-2 text-sm"
          />
        )}
      </form>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

      <div className="mt-4 space-y-2">
        {docs.length === 0 && (
          <p className="text-xs text-muted-foreground">No documents uploaded yet.</p>
        )}
        {docs.map((d) => (
          <div
            key={d.id}
            className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2 text-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase tracking-wider">{d.kind}</span>
                <span className="truncate font-medium">{d.title}</span>
              </div>
              {d.extracted_text && (
                <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                  {d.extracted_text.slice(0, 200)}
                </p>
              )}
            </div>
            <button
              onClick={async () => {
                if (!confirm("Delete this document?")) return;
                await apiFetch("/api/documents", {
                  method: "DELETE",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ id: d.id }),
                });
                onChange();
              }}
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
