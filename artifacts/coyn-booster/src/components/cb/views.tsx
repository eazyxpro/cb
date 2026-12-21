import { useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Bot,
  Check,
  ChevronRight,
  CircleHelp,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  LockKeyhole,
  Mail,
  MoreHorizontal,
  PlugZap,
  Radio,
  Settings2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { CBAdminSummary, CBMemberPageProps, CBUser } from "./types";
import {
  AccountStatusNotice,
  AccountStatusPill,
  CBMark,
  CBPageFrame,
  CBPageHeading,
  CBPanel,
  CBTopBar,
  CheckLine,
  DataValue,
  EAStatusPill,
  EmptyState,
  InertAction,
  LoadingCards,
  StatusDescription,
} from "./shared";

type NavigationTarget = "home" | "ea" | "settings";

function MemberLayout({ children, user, active, onSignOut, onNavigate }: {
  children: ReactNode;
  user: CBUser;
  active: NavigationTarget;
  onSignOut?: () => void;
  onNavigate?: (destination: NavigationTarget) => void;
}) {
  return (
    <CBPageFrame>
      <CBTopBar user={user} active={active} onSignOut={onSignOut} onNavigate={onNavigate} />
      <div className="mx-auto max-w-7xl space-y-7 px-4 py-7 pb-12 sm:px-7 sm:py-9">
        {children}
        <footer className="border-t border-white/10 pt-5 text-xs text-zinc-500">
          CB displays account data reported by your connected broker API. Trading involves risk and CB does not guarantee profit.
        </footer>
      </div>
    </CBPageFrame>
  );
}

function metricLabel(value: number | null, currency: string, format: "money" | "count" = "money") {
  if (value === null) return "Waiting for account data";
  if (format === "count") return "Reported by Exness";
  return currency;
}

function MetricTile({ label, value, currency, detail, icon: Icon, accent = false, precision = 2 }: {
  label: string; value: number | null; currency: string; detail: string;
  icon: typeof Wallet; accent?: boolean; precision?: number;
}) {
  return (
    <article
      data-testid={`metric-${label.toLowerCase().replaceAll(" ", "-")}`}
      className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4 transition-colors hover:border-white/20 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-zinc-400">{label}</p>
        <Icon className={`h-4 w-4 ${accent ? "text-emerald-400" : "text-zinc-500"}`} />
      </div>
      <p className={`mt-4 font-display text-[1.65rem] font-semibold tracking-[-0.045em] ${accent ? "text-emerald-400" : "text-white"}`}>
        <DataValue value={value} currency={value === null ? undefined : currency} fractionDigits={precision} />
      </p>
      <p className="mt-1.5 text-[11px] text-zinc-500">
        {value === null ? detail : metricLabel(value, currency, label === "Open positions" ? "count" : "money")}
      </p>
    </article>
  );
}

export function CBHomeView({ user, account, eaStatus, risk, onSignOut, onNavigate, afterContent }: CBMemberPageProps & {
  onSignOut?: () => void;
  onNavigate?: (destination: NavigationTarget) => void;
  afterContent?: ReactNode;
}) {
  const canRead = account.status === "connected";
  return (
    <MemberLayout user={user} active="home" onSignOut={onSignOut} onNavigate={onNavigate}>
      <CBPageHeading
        eyebrow="Home"
        title={`Welcome${user.displayName.trim() ? `, ${user.displayName.trim().split(/\s+/)[0]}` : ""}.`}
        description="Your Exness account stats, active pair focus, and Expert Advisor status."
        action={<AccountStatusPill status={account.status} />}
      />
      <AccountStatusNotice status={account.status} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Balance" value={canRead ? account.balance : null} currency={account.currency} detail="Connect to view balance" icon={Wallet} accent={canRead} />
        <MetricTile label="Equity" value={canRead ? account.equity : null} currency={account.currency} detail="Connect to view equity" icon={Activity} />
        <MetricTile label="Free margin" value={canRead ? account.freeMargin : null} currency={account.currency} detail="Connect to view free margin" icon={Gauge} />
        <MetricTile label="Open positions" value={canRead ? account.openPositionCount : null} currency={account.currency} detail="No account data available" icon={Banknote} precision={0} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
        <CBPanel className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-zinc-500">Today</p>
              <h2 className="mt-1 text-lg font-semibold text-white">Account movement</h2>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/[0.05] text-zinc-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          {canRead ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <PLMetric label="Realized P/L" value={account.todayRealizedPL} currency={account.currency} detail="Closed positions today" />
              <PLMetric label="Unrealized P/L" value={account.todayUnrealizedPL} currency={account.currency} detail="Open positions, as reported" />
            </div>
          ) : (
            <div className="mt-5">
              <EmptyState title="No account activity yet" description="Daily profit and loss values will appear once your Exness account is connected." icon="activity" />
            </div>
          )}
          {canRead && (
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-zinc-500">
              <span>Used margin</span>
              <span className="font-medium text-white"><DataValue value={account.usedMargin} currency={account.currency} /></span>
            </div>
          )}
        </CBPanel>
        <CBPanel className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-zinc-500">Automation</p>
              <h2 className="mt-1 text-lg font-semibold text-white">Expert Advisor</h2>
            </div>
            <Bot className="h-5 w-5 text-emerald-400" />
          </div>
          <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <div>
              <p className="text-xs text-zinc-500">Current status</p>
              <div className="mt-2"><EAStatusPill status={eaStatus} /></div>
            </div>
            <ShieldCheck className="h-5 w-5 text-zinc-500" />
          </div>
          <div className="mt-4 space-y-0 divide-y divide-white/10">
            <CheckLine label="Maximum positions" value={risk.maxPositions === null ? "Not set" : String(risk.maxPositions)} />
            <CheckLine label="Daily loss limit" value={risk.maxDailyLoss === null ? "Not set" : <DataValue value={risk.maxDailyLoss} currency={account.currency} />} />
            <CheckLine label="Emergency stop" value={risk.killSwitchEnabled === null ? "Not reported" : risk.killSwitchEnabled ? "Enabled" : "Disabled"} />
          </div>
          <button
            type="button"
            data-testid="button-view-ea-status"
            onClick={() => onNavigate?.("ea")}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-400 transition-colors hover:text-emerald-300"
          >
            Open EA desk <ChevronRight className="h-4 w-4" />
          </button>
        </CBPanel>
      </div>
      {afterContent}
    </MemberLayout>
  );
}

function PLMetric({ label, value, currency, detail }: { label: string; value: number | null; currency: string; detail: string }) {
  const negative = value !== null && value < 0;
  const positive = value !== null && value > 0;
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className={`mt-2 flex items-center gap-1.5 font-display text-xl font-semibold ${negative ? "text-red-400" : positive ? "text-emerald-400" : "text-white"}`}>
        {value !== null && (negative ? <ArrowDownRight className="h-4 w-4" /> : positive ? <ArrowUpRight className="h-4 w-4" /> : null)}
        <DataValue value={value} currency={value === null ? undefined : currency} />
      </p>
      <p className="mt-1 text-[11px] text-zinc-500">{detail}</p>
    </div>
  );
}

export function CBEAView({ user, account, eaStatus, executionMode, risk, onSignOut, onNavigate, afterContent }: CBMemberPageProps & {
  onSignOut?: () => void;
  onNavigate?: (destination: NavigationTarget) => void;
  afterContent?: ReactNode;
}) {
  return (
    <MemberLayout user={user} active="ea" onSignOut={onSignOut} onNavigate={onNavigate}>
      <CBPageHeading
        eyebrow="EA desk"
        title="Expert Advisor & confluence."
        description="Monitor your active pair, setup confluence, and safety limits in one place. Live order execution stays disabled until demo testing is verified."
        action={<EAStatusPill status={eaStatus} />}
      />
      {afterContent}
      <div className="grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
        <CBPanel className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Bot className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-white">Expert Advisor</h2>
                <EAStatusPill status={eaStatus} />
              </div>
              <p className="mt-1 text-sm leading-6 text-zinc-400"><StatusDescription status={eaStatus} /></p>
            </div>
          </div>
          <div className="mt-6 space-y-0 divide-y divide-white/10">
            <InfoRow icon={PlugZap} label="Broker connection" value={<AccountStatusPill status={account.status} />} />
            <InfoRow icon={Radio} label="Execution mode" value={executionMode === "demo" ? "Demo account" : "Live trading disabled"} />
            <InfoRow icon={Activity} label="Open positions" value={account.status === "connected" && account.openPositionCount !== null ? String(account.openPositionCount) : "Not available"} />
          </div>
        </CBPanel>
        <CBPanel className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-semibold text-white">Safety settings</h2>
              <p className="mt-1 text-xs text-zinc-500">Protection limits for this account</p>
            </div>
          </div>
          <div className="mt-4 divide-y divide-white/10">
            <SafetyValue label="Maximum open positions" value={risk.maxPositions === null ? "Not set" : String(risk.maxPositions)} />
            <SafetyValue label="Maximum daily loss" value={risk.maxDailyLoss === null ? "Not set" : <DataValue value={risk.maxDailyLoss} currency={account.currency} />} />
            <SafetyValue label="Emergency stop" value={risk.killSwitchEnabled === null ? "Not reported" : risk.killSwitchEnabled ? "Enabled" : "Disabled"} tone={risk.killSwitchEnabled ? "safe" : "neutral"} />
          </div>
          <p className="mt-4 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-zinc-400">
            Read-only status view. Order placement remains locked until demo verification is complete.
          </p>
        </CBPanel>
      </div>
      <CBPanel className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-zinc-500">Readiness</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Connection checklist</h2>
          </div>
          <CircleHelp className="h-5 w-5 text-zinc-500" />
        </div>
        <div className="mt-3 grid gap-x-8 sm:grid-cols-2">
          <ChecklistItem label="Exness API connection" ready={account.status === "connected"} />
          <ChecklistItem label="Expert Advisor status reported" ready={eaStatus !== "setup-required"} />
          <ChecklistItem label="Demo account verified" ready={executionMode === "demo"} />
          <ChecklistItem label="Live execution" ready={false} detail="Disabled in CB" />
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <InertAction label="Live trading controls stay locked during demo verification">
            <Settings2 className="h-4 w-4" />
            Demo execution bridge pending
          </InertAction>
        </div>
      </CBPanel>
    </MemberLayout>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Radio; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <span className="flex items-center gap-2.5 text-sm text-zinc-400"><Icon className="h-4 w-4 text-zinc-500" />{label}</span>
      <span className="text-right text-sm font-medium text-white">{value}</span>
    </div>
  );
}

function SafetyValue({ label, value, tone = "neutral" }: { label: string; value: React.ReactNode; tone?: "safe" | "neutral" }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <span className="text-sm text-zinc-400">{label}</span>
      <span className={`text-right text-sm font-medium ${tone === "safe" ? "text-emerald-400" : "text-white"}`}>{value}</span>
    </div>
  );
}

function ChecklistItem({ label, ready, detail }: { label: string; ready: boolean; detail?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/10 py-3">
      <span className="text-sm text-zinc-200">{label}</span>
      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${ready ? "text-emerald-400" : "text-zinc-500"}`}>
        {ready ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5 text-red-400" />}
        {detail ?? (ready ? "Ready" : "Not connected")}
      </span>
    </div>
  );
}

export function CBSettingsView({ user, account, eaStatus, executionMode, risk, onSignOut, onNavigate, afterContent }: CBMemberPageProps & {
  onSignOut?: () => void;
  onNavigate?: (destination: NavigationTarget) => void;
  afterContent?: ReactNode;
}) {
  return (
    <MemberLayout user={user} active="settings" onSignOut={onSignOut} onNavigate={onNavigate}>
      <CBPageHeading eyebrow="Settings" title="Account & broker setup" description="Manage your CB profile and Exness API connection." />
      <div className="grid gap-4 lg:grid-cols-[.85fr_1.15fr]">
        <CBPanel className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.06] text-white"><UserRound className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">Your profile</h2>
              <p className="mt-1 text-xs text-zinc-500">Signed-in member details</p>
            </div>
          </div>
          <div className="mt-5 space-y-4">
            <ProfileField label="Display name" value={user.displayName || "Not provided"} />
            <ProfileField label="Email address" value={user.email || "Not provided"} />
          </div>
          <div className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-zinc-500">
            Profile details are managed by your sign-in account.
          </div>
        </CBPanel>
        <CBPanel className="p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400"><PlugZap className="h-5 w-5" /></span>
            <div>
              <h2 className="font-semibold text-white">Broker connection</h2>
              <p className="mt-1 text-xs text-zinc-500">Read-only Exness API connection</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <div>
              <p className="text-sm font-medium text-white">Exness account</p>
              <p className="mt-1 text-xs text-zinc-500">
                {account.status === "connected" ? "Connected and reporting account data." : account.status === "error" ? "A connection error was reported." : "No Exness account connected yet."}
              </p>
            </div>
            <AccountStatusPill status={account.status} />
          </div>
          <div className="mt-4 grid gap-x-7 sm:grid-cols-2">
            <ProfileField label="Account currency" value={account.status === "connected" && account.currency ? account.currency : "Not available"} />
            <ProfileField label="Execution mode" value={executionMode === "demo" ? "Demo" : "Live trading disabled"} />
            <ProfileField label="EA status" value={<EAStatusPill status={eaStatus} />} />
            <ProfileField label="Account values" value={account.status === "connected" ? "Available" : "Hidden until connected"} />
          </div>
          <AccountStatusNotice status={account.status} />
          <div className="mt-4 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-zinc-400">
            <LockKeyhole className="mr-1.5 inline h-3.5 w-3.5 text-emerald-400" />
            CB never asks for your broker login password. Only an Exness API key is used.
          </div>
        </CBPanel>
      </div>
      {afterContent}
      <CBPanel className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/10 text-emerald-400"><ShieldCheck className="h-5 w-5" /></span>
          <div>
            <h2 className="font-semibold text-white">Risk guardrails</h2>
            <p className="mt-1 text-xs text-zinc-500">Current account limits</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <ReadOnlySetting label="Maximum positions" value={risk.maxPositions === null ? "Not set" : String(risk.maxPositions)} />
          <ReadOnlySetting label="Maximum daily loss" value={risk.maxDailyLoss === null ? "Not set" : <DataValue value={risk.maxDailyLoss} currency={account.currency} />} />
          <ReadOnlySetting label="Emergency stop" value={risk.killSwitchEnabled === null ? "Not reported" : risk.killSwitchEnabled ? "Enabled" : "Disabled"} />
        </div>
      </CBPanel>
    </MemberLayout>
  );
}

function ProfileField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 border-b border-white/10 pb-3">
      <p className="text-[11px] font-medium text-zinc-500">{label}</p>
      <div className="mt-1.5 break-words text-sm font-medium text-white">{value}</div>
    </div>
  );
}

function ReadOnlySetting({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-2 text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

export function CBPublicEntry({ onSignIn, onCreateAccount }: { onSignIn?: () => void; onCreateAccount?: () => void }) {
  return (
    <CBPageFrame>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-7">
        <CBMark />
        <button
          type="button"
          data-testid="button-public-sign-in"
          onClick={onSignIn}
          disabled={!onSignIn}
          className="rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:border-emerald-400/50 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Sign in
        </button>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-7 sm:pt-14">
        <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_.9fr] lg:gap-14">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.17em] text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Deriv Digits Matches · Flat-Stake Bot
            </p>
            <h1 className="mt-6 font-display text-4xl font-bold leading-[1.02] tracking-[-0.05em] text-white sm:text-6xl">
              Simple trading.<br />
              <span className="text-emerald-400">Clear control.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-zinc-400">
              CB automates one-tick Digits Matches on Deriv. Choose a market, flat stake, session target, loss limit, and run cap, then track settled trades and download a session record.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                data-testid="button-create-account"
                onClick={onCreateAccount}
                disabled={!onCreateAccount}
                className="group inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-[#04130a] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Sign up to be a member
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <button
                type="button"
                onClick={onSignIn}
                disabled={!onSignIn}
                className="inline-flex items-center justify-center rounded-xl border border-white/15 px-5 py-3.5 text-sm font-semibold text-white transition hover:border-white/30 hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Member sign in
              </button>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                V100, V75, or V15 (1s) · Digit Matches
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Manual stake default · balance-based auto stake
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d0d0d] p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[.16em] text-zinc-500">How CB works</p>
                <p className="mt-1 text-base font-semibold text-white">One automated Deriv strategy</p>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                Manual stake default
              </span>
            </div>
            <ul className="mt-5 space-y-4">
              <li className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400"><PlugZap className="h-4 w-4" /></span>
                <div>
                  <p className="text-sm font-semibold text-white">1. Pick your market &amp; flat stake</p>
                  <p className="text-xs leading-5 text-zinc-400">Choose V100, V75, or V15 (1s), then set stake and session limits. Manual stake is the default.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400"><Bot className="h-4 w-4" /></span>
                <div>
                  <p className="text-sm font-semibold text-white">2. Start Bot &amp; track your Session P&amp;L</p>
                  <p className="text-xs leading-5 text-zinc-400">CB selects a digit from recent ticks and places one-tick Matches contracts in Demo. The digit rule has not shown positive expectancy, so Real order entry is locked during validation.</p>
                </div>
              </li>
            </ul>
          </div>
        </section>

        <footer className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-5 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-400" />
            Trading involves risk. CB does not guarantee returns; this strategy is Demo-only during validation.
          </span>
          <span>© 2026 CB</span>
        </footer>
      </main>
    </CBPageFrame>
  );
}

export function CBSignInView({ onSubmit, onBack }: { onSubmit?: (credentials: { email: string; password: string }) => void; onBack?: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit?.({ email, password });
  }

  return (
    <CBPageFrame>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-7">
        <CBMark />
        {onBack && (
          <button type="button" onClick={onBack} className="rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white">
            Back
          </button>
        )}
      </header>
      <main className="mx-auto grid min-h-[75vh] max-w-md place-items-center px-4 py-8">
        <CBPanel className="w-full p-6 sm:p-7">
          <h1 className="font-display text-2xl font-semibold text-white">Sign in to CB</h1>
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="grid gap-1.5 text-xs font-medium text-zinc-300">
              Email
              <span className="relative flex items-center">
                <Mail className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500" />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="h-11 w-full rounded-lg border border-white/15 bg-[#050505] pl-9 pr-3 text-sm text-white outline-none focus:border-emerald-400" />
              </span>
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-zinc-300">
              Password
              <span className="relative flex items-center">
                <KeyRound className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500" />
                <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required className="h-11 w-full rounded-lg border border-white/15 bg-[#050505] pl-9 pr-10 text-sm text-white outline-none focus:border-emerald-400" />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 text-zinc-500 hover:text-white">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>
            <button type="submit" className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-[#04130a] hover:bg-emerald-400">
              Sign in
            </button>
          </form>
        </CBPanel>
      </main>
    </CBPageFrame>
  );
}

export function CBAdminView({ admin, onSignOut }: { admin: CBAdminSummary; onSignOut?: () => void }) {
  return (
    <CBPageFrame>
      <header className="border-b border-white/10 bg-[#080808]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-7">
          <div className="flex items-center gap-4">
            <CBMark />
            <span className="border-l border-white/15 pl-4 text-xs font-semibold text-emerald-400">Admin Portal</span>
          </div>
          {onSignOut && (
            <button type="button" onClick={onSignOut} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-zinc-300 transition hover:border-red-400/40 hover:text-red-300">
              Sign out
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-7">
        <CBPageHeading
          eyebrow="Admin only"
          title="CB Control Room"
          description="Direct admin portal for member accounts and internal strategies. Hidden from customer navigation."
          action={
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400">
              <LockKeyhole className="h-3.5 w-3.5" />
              Admin verified
            </span>
          }
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <AdminMetric label="Members" value={admin.memberCount} icon={Users} />
          <AdminMetric label="Connected accounts" value={admin.connectedAccountCount} icon={PlugZap} />
          <AdminMetric label="Strategies" value={admin.strategyCount} icon={SlidersHorizontal} />
        </div>
        <CBPanel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-semibold text-white">Members</h2>
              <p className="mt-1 text-xs text-zinc-500">Account and EA status</p>
            </div>
            <button type="button" disabled title="Member management actions are not connected" className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-500 opacity-60">
              <MoreHorizontal className="h-4 w-4" />
              Manage
            </button>
          </div>
          {admin.members.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[660px] text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.13em] text-zinc-500">
                    <th className="px-5 py-3 font-semibold">Member</th>
                    <th className="px-4 py-3 font-semibold">Account</th>
                    <th className="px-4 py-3 font-semibold">EA status</th>
                    <th className="px-5 py-3 text-right font-semibold">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {admin.members.map((member) => (
                    <tr key={member.id} data-testid={`row-member-${member.id}`} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-medium text-white">{member.displayName || "Name unavailable"}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">{member.email}</p>
                      </td>
                      <td className="px-4 py-3.5"><AccountStatusPill status={member.accountStatus} /></td>
                      <td className="px-4 py-3.5"><EAStatusPill status={member.eaStatus} /></td>
                      <td className="px-5 py-3.5 text-right">
                        <button type="button" disabled aria-label={`Actions for ${member.displayName}`} className="rounded-lg p-2 text-zinc-600 opacity-60">
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5">
              <EmptyState title="No member summaries" description="Member records will appear here when the database is connected." icon="activity" />
            </div>
          )}
        </CBPanel>
        <CBPanel className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-semibold text-white">Strategy administration</h2>
              <p className="mt-1 text-xs text-zinc-500">Internal strategies only; never visible to members</p>
            </div>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-400">Admin only</span>
          </div>
          {admin.strategies.length ? (
            <div className="divide-y divide-white/10">
              {admin.strategies.map((strategy) => (
                <div key={strategy.id} data-testid={`row-strategy-${strategy.id}`} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{strategy.name}</p>
                    {strategy.updatedAt && <p className="mt-1 text-xs text-zinc-500">Updated {strategy.updatedAt}</p>}
                  </div>
                  <span className="w-fit rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-300">{strategy.status}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-5">
              <EmptyState title="No strategy summaries" description="Internal strategy records will appear here once database credentials are configured." icon="shield" />
            </div>
          )}
        </CBPanel>
      </main>
    </CBPageFrame>
  );
}

function AdminMetric({ label, value, icon: Icon }: { label: string; value: number | null; icon: typeof Users }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0d0d0d] p-4">
      <div className="flex justify-between text-xs text-zinc-500">
        <span>{label}</span>
        <Icon className="h-4 w-4 text-emerald-400" />
      </div>
      <p className="mt-3 font-display text-2xl font-semibold text-white">{value === null ? "—" : value.toLocaleString()}</p>
    </div>
  );
}

export function CBLoadingView({ user, onNavigate }: { user: CBUser; onNavigate?: (destination: NavigationTarget) => void }) {
  return (
    <MemberLayout user={user} active="home" onNavigate={onNavigate}>
      <CBPageHeading eyebrow="Home" title="Loading your account" description="Checking for the latest Exness account status." />
      <LoadingCards count={4} />
    </MemberLayout>
  );
}

export function CBErrorView({ user, onRetry, onNavigate }: { user: CBUser; onRetry?: () => void; onNavigate?: (destination: NavigationTarget) => void }) {
  return (
    <MemberLayout user={user} active="home" onNavigate={onNavigate}>
      <CBPageHeading eyebrow="Account status" title="We can’t load your account." description="Your account information is unavailable right now. No values are being estimated." />
      <CBPanel className="p-5 sm:p-7">
        <div className="flex gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
            <Activity className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-white">Connection needs attention</h2>
            <p className="mt-1 max-w-xl text-xs leading-5 text-zinc-400">
              Check your Exness API connection in Settings or try again.
            </p>
            {onRetry && (
              <button type="button" data-testid="button-retry-account" onClick={onRetry} className="mt-4 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-bold text-[#04130a] transition hover:bg-emerald-400">
                Try again
              </button>
            )}
          </div>
        </div>
      </CBPanel>
    </MemberLayout>
  );
}

export function CBSetupEmptyState({ onOpenEA }: { onOpenEA?: () => void }) {
  return (
    <div className="grid min-h-[380px] place-items-center px-5 py-10">
      <div className="max-w-md text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
          <PlugZap className="h-5 w-5" />
        </span>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[.17em] text-emerald-400">First connection</p>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-.04em] text-white">Your account is not connected yet.</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          Connect your Exness demo account in Settings to view live balance, equity, and open positions.
        </p>
        {onOpenEA && (
          <button type="button" data-testid="button-open-ea-setup" onClick={onOpenEA} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 px-4 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/10">
            Open EA desk <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
