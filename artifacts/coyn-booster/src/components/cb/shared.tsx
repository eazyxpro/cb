import type { ReactNode } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Check,
  CircleHelp,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { CBAccountStatus, CBEAStatus } from "./types";

const statusCopy: Record<CBAccountStatus, { label: string; icon: typeof Wifi; tone: string }> = {
  connected: { label: "Connected", icon: Wifi, tone: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" },
  disconnected: { label: "Not connected", icon: WifiOff, tone: "text-zinc-300 bg-white/[0.05] border-white/15" },
  error: { label: "Connection issue", icon: AlertCircle, tone: "text-red-400 bg-red-500/10 border-red-500/30" },
};

const eaCopy: Record<CBEAStatus, { label: string; tone: string; note: string }> = {
  running: { label: "Running", tone: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30", note: "Your EA reports that it is running." },
  stopped: { label: "Stopped", tone: "text-red-400 bg-red-500/10 border-red-500/30", note: "The EA is not currently running." },
  "setup-required": { label: "Setup required", tone: "text-zinc-200 bg-white/[0.06] border-white/15", note: "Connect your Exness demo account in Settings to continue." },
};

export function CBMark({ compact = false }: { compact?: boolean }) {
  const size = compact ? 38 : 44;
  return (
    <span className="inline-flex items-center" aria-label="CB · Coyn Booster">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="drop-shadow-[0_0_12px_rgba(16,185,129,0.45)]"
      >
        <defs>
          <linearGradient id="cbRingGrad" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="50%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <linearGradient id="cbBgGrad" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#121A16" />
            <stop offset="100%" stopColor="#050706" />
          </linearGradient>
        </defs>
        {/* Outer hexagonal precision crest */}
        <polygon
          points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5"
          fill="url(#cbBgGrad)"
          stroke="url(#cbRingGrad)"
          strokeWidth="2.5"
        />
        {/* Inner architectural bevel */}
        <polygon
          points="32,8 52.5,20 52.5,44 32,56 11.5,44 11.5,20"
          fill="none"
          stroke="rgba(52,211,153,0.22)"
          strokeWidth="1"
        />
        {/* Geometric C arc */}
        <path
          d="M28.5 22.5H22.5C19.2 22.5 17 24.7 17 28V36C17 39.3 19.2 41.5 22.5 41.5H28.5"
          stroke="#FFFFFF"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Geometric B monogram */}
        <path
          d="M34 22.5H41.5C44.1 22.5 46 24.1 46 26.6C46 28.7 44.6 30.2 42.6 30.7C45 31.2 46.8 33 46.8 35.6C46.8 39 44.3 41.5 40.8 41.5H34V22.5Z"
          stroke="#34D399"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <line x1="34" y1="31.2" x2="42.5" y2="31.2" stroke="#34D399" strokeWidth="3" strokeLinecap="round" />
        {/* Upward breakout pulse accent */}
        <path
          d="M17 47.5L26 44L33 46.5L47 39.5"
          stroke="#10B981"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
      </svg>
    </span>
  );
}

export function CBPageFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <main className={`min-h-[100dvh] bg-[#050505] text-white ${className}`}>
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.14]"
        aria-hidden="true"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,.32) .7px, transparent .7px)",
          backgroundSize: "20px 20px",
          maskImage: "linear-gradient(to bottom, black, transparent 72%)",
        }}
      />
      <div className="relative">{children}</div>
    </main>
  );
}

export function CBTopBar({ user, active = "home", onSignOut, onNavigate }: {
  user?: { displayName: string; email: string };
  active?: "home" | "ea" | "settings" | "admin";
  onSignOut?: () => void;
  onNavigate?: (destination: "home" | "ea" | "settings") => void;
}) {
  const items: Array<{ id: "home" | "ea" | "settings"; label: string }> = [
    { id: "home", label: "Home" },
    { id: "ea", label: "EA" },
    { id: "settings", label: "Settings" },
  ];
  return (
    <header className="border-b border-white/10 bg-[#080808]/95 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-7">
        <CBMark />
        <nav aria-label="Member navigation" className="hidden items-center gap-1 md:flex">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`nav-${item.id}`}
              onClick={() => onNavigate?.(item.id)}
              disabled={!onNavigate}
              aria-current={active === item.id ? "page" : undefined}
              className={`rounded-lg px-3.5 py-2 text-sm transition-colors disabled:cursor-default ${
                active === item.id
                  ? "bg-white/10 font-semibold text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-white disabled:hover:bg-transparent disabled:hover:text-zinc-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        {user ? (
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-white">{user.displayName}</p>
              <p className="text-xs text-zinc-500">{user.email}</p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold text-emerald-300">
              {initials(user.displayName)}
            </span>
            {onSignOut && (
              <button
                type="button"
                data-testid="button-sign-out"
                onClick={onSignOut}
                className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:border-red-400/40 hover:text-red-300"
              >
                Sign out
              </button>
            )}
          </div>
        ) : (
          <span className="text-xs font-medium text-zinc-500">Account control</span>
        )}
      </div>
      <nav aria-label="Member navigation" className="grid grid-cols-3 border-t border-white/10 px-2 py-1 md:hidden">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`mobile-nav-${item.id}`}
            onClick={() => onNavigate?.(item.id)}
            disabled={!onNavigate}
            aria-current={active === item.id ? "page" : undefined}
            className={`py-2.5 text-xs font-semibold transition-colors disabled:cursor-default ${
              active === item.id ? "text-emerald-400" : "text-zinc-500 hover:text-white disabled:hover:text-zinc-500"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}

export function CBPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-[#0d0d0d] shadow-[0_16px_50px_-34px_rgba(0,0,0,.95)] ${className}`}>
      {children}
    </section>
  );
}

export function CBPageHeading({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.19em] text-emerald-400">{eyebrow}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.045em] text-white sm:text-[2.55rem]">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function AccountStatusPill({ status }: { status: CBAccountStatus }) {
  const item = statusCopy[status];
  const Icon = item.icon;
  return (
    <span
      data-testid="status-account-connection"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${item.tone}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {item.label}
    </span>
  );
}

export function EAStatusPill({ status }: { status: CBEAStatus }) {
  const item = eaCopy[status];
  return (
    <span
      data-testid="status-ea"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${item.tone}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "running" ? "bg-emerald-400" : status === "stopped" ? "bg-red-400" : "bg-zinc-400"
        }`}
      />
      {item.label}
    </span>
  );
}

export function AccountStatusNotice({ status }: { status: CBAccountStatus }) {
  if (status === "connected") return null;
  const error = status === "error";
  return (
    <div
      role="status"
      data-testid="notice-account-state"
      className={`flex gap-3 rounded-xl border p-4 ${
        error ? "border-red-500/30 bg-red-500/[0.08]" : "border-white/15 bg-white/[0.03]"
      }`}
    >
      {error ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      ) : (
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300" />
      )}
      <div>
        <p className={`text-sm font-semibold ${error ? "text-red-200" : "text-white"}`}>
          {error ? "We can’t read your account right now" : "Connect your Exness account to see live account stats"}
        </p>
        <p className="mt-1 text-xs leading-5 text-zinc-400">
          {error
            ? "Account values are hidden until a verified connection is available. Check your settings and try again."
            : "Your balance, equity, and open positions appear automatically once your Exness API connection is verified."}
        </p>
      </div>
    </div>
  );
}

export function DataValue({ value, currency, fractionDigits = 2 }: {
  value: number | null;
  currency?: string;
  fractionDigits?: number;
}) {
  if (value === null || !Number.isFinite(value)) {
    return <span className="text-zinc-600" aria-label="Not available">—</span>;
  }
  const formatted = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
  return <>{currency ? `${currency}\u00A0` : ""}{formatted}</>;
}

export function EmptyState({ title, description, icon = "help" }: {
  title: string;
  description: string;
  icon?: "help" | "activity" | "shield";
}) {
  const Icon = icon === "activity" ? Activity : icon === "shield" ? ShieldCheck : CircleHelp;
  return (
    <div
      className="grid justify-items-center rounded-xl border border-dashed border-white/15 px-5 py-9 text-center"
      data-testid="state-empty"
    >
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.05] text-zinc-400">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-5 text-zinc-500">{description}</p>
    </div>
  );
}

export function LoadingCards({ count = 3 }: { count?: number }) {
  return (
    <div aria-label="Loading account information" role="status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
          <div className="h-3 w-24 rounded bg-white/10" />
          <div className="mt-5 h-7 w-32 rounded bg-white/10" />
          <div className="mt-2 h-2.5 w-20 rounded bg-white/[0.06]" />
        </div>
      ))}
    </div>
  );
}

export function InertAction({ children, label, className = "" }: {
  children: ReactNode;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled
      title={label}
      aria-label={label}
      className={`inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-lg border border-white/10 px-4 py-2.5 text-sm font-semibold text-zinc-500 opacity-75 ${className}`}
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5" />
    </button>
  );
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "CB";
}

export function CheckLine({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <span className="flex items-center gap-2 text-sm text-zinc-300">
        <Check className="h-4 w-4 text-emerald-400" />
        {label}
      </span>
      <span className="text-xs text-zinc-400">{value}</span>
    </div>
  );
}

export function StatusDescription({ status }: { status: CBEAStatus }) {
  return <p className="text-xs leading-5 text-zinc-400">{eaCopy[status].note}</p>;
}
