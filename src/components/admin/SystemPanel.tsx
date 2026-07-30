import { useState } from "react";
import { AlertTriangle, Check, Copy } from "lucide-react";

const ENV_TEMPLATE = `# ---------- EazyXPro environment variables ----------
# Paste into Render / Vercel / your host, then redeploy.

# --- Database & auth (required) ---
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_SUPABASE_PROJECT_ID=
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# --- AI: OpenRouter (PRIMARY, recommended) ---
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-5.5

# --- AI: Google AI Studio (SECONDARY / fallback) ---
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash

# --- AI: AWS Bedrock (EMERGENCY) ---
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_REGION=us-east-1
AWS_BEDROCK_MODEL=anthropic.claude-3-5-sonnet-20240620-v1:0
# Optional, only for temporary AWS credentials:
AWS_SESSION_TOKEN=

# --- Encryption for admin-saved API keys (required in production) ---
AI_KEYS_ENCRYPTION_SECRET=

# --- Payments (Paystack) ---
PAYSTACK_SECRET_KEY=
PAYSTACK_PUBLIC_KEY=
VITE_PAYSTACK_PUBLIC_KEY=

# --- Optional integrations ---
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
CRON_SECRET=
`;

function CopyBox({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="glass rounded-xl p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold">{label}</h3>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy all"}
        </button>
      </div>
      <pre className="max-h-96 overflow-auto rounded-lg border border-border/60 bg-black/50 p-3 text-[11px] leading-relaxed text-muted-foreground">
        {value}
      </pre>
    </div>
  );
}

const RESET_MODES = [
  { id: "scans", label: "Clear scans & AI logs", note: "Deletes every analysis and AI log." },
  { id: "signals", label: "Clear signals", note: "Deletes all signals and signal updates." },
  {
    id: "accounts",
    label: "Delete all accounts",
    note: "Deletes every user except the permanent super admins.",
  },
  { id: "everything", label: "Full production reset", note: "Everything above, in one go." },
] as const;

export function SystemPanel({
  authHeaders,
}: {
  authHeaders: () => Promise<Record<string, string>>;
}) {
  const [mode, setMode] = useState<(typeof RESET_MODES)[number]["id"]>("scans");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string>("");

  const runReset = async () => {
    if (!window.confirm("This permanently deletes data. Continue?")) return;
    setBusy(true);
    setResult("");
    try {
      const response = await fetch("/api/admin-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ mode, confirm }),
      });
      const data = await response.json().catch(() => ({}));
      setResult(
        response.ok
          ? `Done: ${Object.entries(data.removed ?? {})
              .map(([key, value]) => `${key} → ${value}`)
              .join(" · ")}`
          : (data.error ?? "Reset failed."),
      );
      if (response.ok) setConfirm("");
    } catch {
      setResult("Reset failed. Check the connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <CopyBox label="Environment variables (copy once, paste into your host)" value={ENV_TEMPLATE} />

      <div className="glass rounded-xl border border-destructive/40 p-4">
        <div className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="h-4 w-4" />
          <h3 className="text-sm font-bold">Danger zone — data & account reset</h3>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Use this to hand over a clean production platform. The permanent super admin accounts are
          always kept.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {RESET_MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                mode === item.id ? "border-primary bg-primary/10" : "border-border/60"
              }`}
            >
              <div className="font-bold">{item.label}</div>
              <div className="mt-1 text-muted-foreground">{item.note}</div>
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="Type RESET to confirm"
            className="rounded-lg border border-border/60 bg-black/40 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={busy || confirm !== "RESET"}
            onClick={runReset}
            className="rounded-lg bg-destructive px-4 py-2 text-xs font-bold text-destructive-foreground disabled:opacity-40"
          >
            {busy ? "Working…" : "Run reset"}
          </button>
        </div>
        {result && <p className="mt-3 text-xs text-muted-foreground">{result}</p>}
      </div>
    </div>
  );
}
