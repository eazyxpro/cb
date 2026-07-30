import { useState } from "react";
import { AlertTriangle, Check, Copy } from "lucide-react";

const ENV_TEMPLATE = `# ================= EazyXPro environment variables =================
# Paste into Render / Vercel -> Environment Variables, then redeploy.
# Lines starting with # are notes, they are ignored.

# ---------- 1. REQUIRED: database + auth ----------
# Where: Lovable -> Cloud -> Settings. Copy the values shown there.
# The VITE_ ones are safe to be public. The SERVICE_ROLE one is TOP SECRET.
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxxxxxx
VITE_SUPABASE_PROJECT_ID=xxxxxxxxxxxx
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxxxxxx
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxxxxxxxxxxxxxxx

# ---------- 2. REQUIRED: your site address ----------
# Where: your own live URL. No slash at the end.
# Used for links inside emails, share links and payment redirects.
APP_URL=https://eazyxpro.com

# ---------- 3. REQUIRED: one AI key (pick at least one) ----------
# OPENROUTER = PRIMARY brain (best charts + reasoning, one key, all models).
# Where: openrouter.ai -> Sign in -> Keys -> Create key -> add credit.
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx
OPENROUTER_MODEL=openai/gpt-5.5

# GOOGLE = SECONDARY brain, free tier available, used if OpenRouter fails.
# Where: aistudio.google.com -> Get API key -> Create API key.
GEMINI_API_KEY=AIzaSyXXXXXXXXXXXXXXXXXXXXXXXX
GEMINI_MODEL=gemini-2.0-flash

# ---------- 4. OPTIONAL: AWS Bedrock (emergency 3rd brain) ----------
# SKIP THIS unless you actually want a 3rd backup. The app works fine without it.
# Where: aws.amazon.com -> sign in -> IAM -> Users -> Create user
#        -> attach policy "AmazonBedrockFullAccess"
#        -> Security credentials -> Create access key -> "Application running outside AWS"
# AWS then shows you the two values below ONCE. Copy them right there.
AWS_ACCESS_KEY_ID=AKIAXXXXXXXXXXXXXXXX
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
AWS_REGION=us-east-1
AWS_BEDROCK_MODEL=anthropic.claude-3-5-sonnet-20240620-v1:0
# AWS_SESSION_TOKEN: LEAVE THIS OUT. It is only for temporary AWS logins
# that expire after a few hours. A normal access key does not need it.

# ---------- 5. REQUIRED in production: key encryption ----------
# Any long random text you invent. Used to encrypt API keys you save in the admin panel.
# If you ever change it, saved keys stop working and must be re-entered.
AI_KEYS_ENCRYPTION_SECRET=change-me-to-a-long-random-string-4f8a2c

# ---------- 6. OPTIONAL: payments (only if you sell plans) ----------
# Where: dashboard.paystack.com -> Settings -> API Keys & Webhooks.
PAYSTACK_SECRET_KEY=sk_live_xxxxxxxxxxxxxxxx
PAYSTACK_PUBLIC_KEY=pk_live_xxxxxxxxxxxxxxxx
VITE_PAYSTACK_PUBLIC_KEY=pk_live_xxxxxxxxxxxxxxxx

# ---------- REMOVED ----------
# TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID: not used any more.
# Signals are delivered inside the website at /signals.
# CRON_SECRET: not needed, nothing is scheduled from outside.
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
  {
    id: "scan-history",
    label: "Clear old scan history",
    note: "Deletes uploaded chart scans older than the age you choose.",
  },
  {
    id: "ai-cache",
    label: "Clear old AI cache",
    note: "Forgets cached AI answers so the next upload is analysed fresh. History is kept.",
  },
  { id: "logs", label: "Clear old logs", note: "Deletes AI request logs older than the age below." },
  {
    id: "signals",
    label: "Clear old signals",
    note: "Deletes published signals and their updates older than the age below.",
  },
  {
    id: "accounts",
    label: "Delete all accounts",
    note: 'Deletes every user except the permanent super admins. Needs "DELETE ACCOUNTS".',
  },
] as const;

const AGE_OPTIONS = [
  { days: 7, label: "Older than 7 days" },
  { days: 30, label: "Older than 30 days" },
  { days: 90, label: "Older than 90 days" },
  { days: 0, label: "Everything (no age limit)" },
] as const;


export function SystemPanel({
  authHeaders,
}: {
  authHeaders: () => Promise<Record<string, string>>;
}) {
  const [mode, setMode] = useState<(typeof RESET_MODES)[number]["id"]>("scan-history");
  const [days, setDays] = useState<number>(30);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string>("");
  const requiredWord = mode === "accounts" ? "DELETE ACCOUNTS" : "RESET";

  const runReset = async () => {
    if (!window.confirm("This permanently deletes data. Continue?")) return;
    setBusy(true);
    setResult("");
    try {
      const response = await fetch("/api/admin-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ mode, confirm, days }),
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
          This only clears temporary data. Your PDFs, strategies, AI knowledge, reviews, billing and
          payment configuration are never touched, and the permanent super admins are always kept.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {RESET_MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode(item.id);
                setConfirm("");
              }}
              className={`rounded-xl border p-3 text-left text-xs transition ${
                mode === item.id ? "border-primary bg-primary/10" : "border-border/60"
              }`}
            >
              <div className="font-bold">{item.label}</div>
              <div className="mt-1 text-muted-foreground">{item.note}</div>
            </button>
          ))}
        </div>
        {mode !== "accounts" && (
          <div className="mt-4 flex flex-wrap gap-2">
            {AGE_OPTIONS.map((option) => (
              <button
                key={option.days}
                type="button"
                onClick={() => setDays(option.days)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition ${
                  days === option.days
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border/60 text-muted-foreground"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder={`Type ${requiredWord} to confirm`}
            className="rounded-lg border border-border/60 bg-black/40 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={busy || confirm !== requiredWord}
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
