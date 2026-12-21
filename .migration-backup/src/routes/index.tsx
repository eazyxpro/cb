import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  ExternalLink,
  Home,
  LockKeyhole,
  Play,
  Settings2,
  ShieldCheck,
  Square,
  Wifi,
} from "lucide-react";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  component: TradingDashboardPreview,
});

type DashboardView = "overview" | "bot" | "strategies";

const strategies = [
  "AlphaFX Price Action Practical Guide v2",
  "Candle Range Theory PDF Download",
  "CarlFx BluePrint",
  "Eagle way by Bacardi Fx 3",
  "FSTRADERS",
  "Giant killer Strategy$$$",
  "Lesson 2 Trading Tactics 2",
  "Lesson 3 The engulfing bar as an entry signal",
  "Lesson 3 Trading Tactics 3",
  "Lesson 4 Higher Time Frame Case Study",
  "NJAT Structure & Timeframes",
  "NJAT Week 1 Observation",
  "OnePatternOneMillion",
  "PRICE ORDER DELIVERY by Fuad",
  "Pabifx Domain 2",
  "Structure First",
  "WCFX SnD Basics",
];

const navigation: Array<{
  id: DashboardView;
  label: string;
  icon: typeof Home;
}> = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "bot", label: "Bot settings", icon: Bot },
  { id: "strategies", label: "Strategy library", icon: BookOpen },
];

function TradingDashboardPreview() {
  const [view, setView] = useState<DashboardView>("overview");
  const [profitLimitEnabled, setProfitLimitEnabled] = useState(false);
  const [lossLimitEnabled, setLossLimitEnabled] = useState(false);
  const [lotSize, setLotSize] = useState("");
  const [maxOrders, setMaxOrders] = useState("");
  const [profitTarget, setProfitTarget] = useState("");
  const [lossLimit, setLossLimit] = useState("");

  useEffect(() => {
    const syncViewFromHash = () => {
      const next = window.location.hash.slice(1);
      if (next === "bot" || next === "strategies" || next === "overview") setView(next);
    };
    syncViewFromHash();
    window.addEventListener("hashchange", syncViewFromHash);
    return () => window.removeEventListener("hashchange", syncViewFromHash);
  }, []);

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4 sm:items-center">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-primary sm:mt-0" />
        <div>
          <p className="font-semibold text-primary">Preview only — no trading is connected</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Replit authentication, runtime AI, and the MT5 terminal bridge still need configuration.
            No account data is shown or collected here.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-border/70 bg-card/80 p-3">
          <div className="hidden px-3 pb-3 pt-2 lg:block">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Trading desk
            </p>
          </div>
          <nav aria-label="Dashboard" className="grid grid-cols-3 gap-2 lg:grid-cols-1">
            {navigation.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                aria-current={view === id ? "page" : undefined}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm transition-colors lg:justify-start ${
                  view === id
                    ? "bg-primary/15 font-semibold text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
                {view === id && <ChevronRight className="ml-auto hidden h-4 w-4 lg:block" />}
              </button>
            ))}
          </nav>

          <div className="mt-4 hidden rounded-xl border border-border/70 bg-background/60 p-4 lg:block">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Wifi className="h-4 w-4 text-warn" />
              Terminal connection
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Waiting for an MT5 terminal to pair.
            </p>
          </div>
        </aside>

        <section id={view} className="min-w-0">
          {view === "overview" && (
            <Overview
              onOpenBot={() => setView("bot")}
              onOpenStrategies={() => setView("strategies")}
            />
          )}
          {view === "bot" && (
            <BotSettings
              profitLimitEnabled={profitLimitEnabled}
              lossLimitEnabled={lossLimitEnabled}
              onProfitToggle={() => setProfitLimitEnabled((enabled) => !enabled)}
              onLossToggle={() => setLossLimitEnabled((enabled) => !enabled)}
              lotSize={lotSize}
              maxOrders={maxOrders}
              profitTarget={profitTarget}
              lossLimit={lossLimit}
              onLotSizeChange={setLotSize}
              onMaxOrdersChange={setMaxOrders}
              onProfitTargetChange={setProfitTarget}
              onLossLimitChange={setLossLimit}
            />
          )}
          {view === "strategies" && <StrategyLibrary />}
        </section>
      </div>
    </main>
  );
}

function Overview({
  onOpenBot,
  onOpenStrategies,
}: {
  onOpenBot: () => void;
  onOpenStrategies: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-muted-foreground">Home / Trading overview</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Trading overview</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Account performance and automated trading status.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start rounded-full border border-warn/30 bg-warn/10 px-3 py-1.5 text-xs font-medium text-warn sm:self-auto">
          <span className="h-2 w-2 rounded-full bg-warn" />
          MT5 not connected
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={CircleDollarSign} label="Balance" value="—" detail="Connect MT5 to load" />
        <Metric icon={Activity} label="Equity" value="—" detail="Waiting for account data" />
        <Metric icon={CircleDollarSign} label="Floating P/L" value="—" detail="No live positions" />
        <Metric icon={Bot} label="Open positions" value="—" detail="Terminal not paired" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Expert Advisor</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                The bot will run in your MT5 terminal, not in this website tab.
              </p>
            </div>
            <span className="rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
              Stopped
            </span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled
              title="Available after the MT5 bridge is implemented"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground opacity-50"
            >
              <Play className="h-4 w-4" />
              Start bot
            </button>
            <button
              type="button"
              disabled
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-muted-foreground opacity-50"
            >
              <Square className="h-4 w-4" />
              Stop bot
            </button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Trading controls stay disabled until a demo terminal is connected and safety checks are
            implemented.
          </p>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-bull" />
            <h2 className="text-lg font-semibold">Safety status</h2>
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            <StatusRow label="Demo-only execution" status="Not configured" />
            <StatusRow label="Maximum order limit" status="Not configured" />
            <StatusRow label="Loss protection" status="Not configured" />
            <StatusRow label="Duplicate-order guard" status="Not implemented" />
          </ul>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Recent activity</h2>
              <p className="mt-1 text-sm text-muted-foreground">Orders and bot events</p>
            </div>
            <Clock3 className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="mt-5 rounded-xl border border-dashed border-border p-6 text-center">
            <p className="text-sm font-medium">No activity to show</p>
            <p className="mt-1 text-xs text-muted-foreground">
              No trading account is connected in this preview.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Strategy library</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                16 PDFs and 17 embedded strategy entries found in the repository.
              </p>
            </div>
            <BookOpen className="h-5 w-5 text-primary" />
          </div>
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-warn/30 bg-warn/10 p-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              10 embedded texts stop at 6,000 characters; one library entry has no matching PDF in
              the folder. Review source documents before automating any strategy.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStrategies}
            className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            View strategy inventory <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenBot}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <Settings2 className="h-4 w-4" />
        Review bot settings
      </button>

      <a
        href="https://one.exnessonelink.com/a/autoazauiy"
        target="_blank"
        rel="noreferrer"
        className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card/80 p-5 transition-colors hover:border-primary/60 sm:flex-row sm:items-center sm:justify-between sm:p-6"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Recommended broker
          </p>
          <h2 className="mt-1 text-lg font-semibold">Exness</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Broker signup link provided by Coyn Booster. Trading involves risk.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-xl border border-border px-4 py-2 text-sm font-semibold sm:self-auto">
          Visit Exness <ExternalLink className="h-4 w-4" />
        </span>
      </a>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="rounded-2xl border border-border/70 bg-card/80 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-4 font-display text-3xl font-bold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </article>
  );
}

function StatusRow({ label, status }: { label: string; status: string }) {
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-xs text-warn">{status}</span>
    </li>
  );
}

function BotSettings({
  profitLimitEnabled,
  lossLimitEnabled,
  onProfitToggle,
  onLossToggle,
  lotSize,
  maxOrders,
  profitTarget,
  lossLimit,
  onLotSizeChange,
  onMaxOrdersChange,
  onProfitTargetChange,
  onLossLimitChange,
}: {
  profitLimitEnabled: boolean;
  lossLimitEnabled: boolean;
  onProfitToggle: () => void;
  onLossToggle: () => void;
  lotSize: string;
  maxOrders: string;
  profitTarget: string;
  lossLimit: string;
  onLotSizeChange: (value: string) => void;
  onMaxOrdersChange: (value: string) => void;
  onProfitTargetChange: (value: string) => void;
  onLossLimitChange: (value: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Bot / Settings</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Bot settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Preview controls only. Changes stay in this browser session and are not saved.
        </p>
      </div>

      <div className="rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <LockKeyhole className="h-5 w-5 text-primary" />
          <div>
            <h2 className="font-semibold">Connect an MT5 terminal</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Pairing will be handled by the EA running inside MT5. Do not enter broker passwords
              into this preview.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <PreviewInput label="Account login" placeholder="Read from paired terminal" disabled />
          <PreviewInput label="Broker server" placeholder="Exness demo server" disabled />
          <PreviewInput label="Account type" placeholder="Demo required first" disabled />
        </div>
        <button
          type="button"
          disabled
          className="mt-4 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-muted-foreground opacity-50"
        >
          Verify MT5 connection
        </button>
      </div>

      <div className="rounded-2xl border border-border/70 bg-card/80 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Settings2 className="h-5 w-5 text-primary" />
          <h2 className="font-semibold">Risk and order settings</h2>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <PreviewInput
            label="Lot size"
            placeholder="e.g. 0.01"
            value={lotSize}
            onChange={onLotSizeChange}
          />
          <PreviewInput
            label="Maximum open orders"
            placeholder="e.g. 1"
            value={maxOrders}
            onChange={onMaxOrdersChange}
          />
          <LimitInput
            label="Overall profit target"
            enabled={profitLimitEnabled}
            value={profitTarget}
            placeholder="Blank means disabled"
            onToggle={onProfitToggle}
            onChange={onProfitTargetChange}
          />
          <LimitInput
            label="Overall loss limit"
            enabled={lossLimitEnabled}
            value={lossLimit}
            placeholder="Blank means disabled"
            onToggle={onLossToggle}
            onChange={onLossLimitChange}
          />
        </div>
        <div className="mt-5 rounded-xl border border-warn/30 bg-warn/10 p-3 text-xs leading-relaxed text-muted-foreground">
          These values are not persisted or sent to a broker. Profit/loss baseline and emergency
          shutdown rules must be defined before any bot can start.
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground opacity-50"
          >
            <Play className="h-4 w-4" />
            Start bot
          </button>
          <button
            type="button"
            disabled
            className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-semibold text-muted-foreground opacity-50"
          >
            <Square className="h-4 w-4" />
            Stop bot
          </button>
        </div>
      </div>
    </div>
  );
}

function PreviewInput({
  label,
  placeholder,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  placeholder: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <input
        type="text"
        inputMode={
          label.toLowerCase().includes("lot") || label.toLowerCase().includes("order")
            ? "decimal"
            : "text"
        }
        value={value}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        placeholder={placeholder}
        disabled={disabled}
        className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
    </label>
  );
}

function LimitInput({
  label,
  enabled,
  value,
  placeholder,
  onToggle,
  onChange,
}: {
  label: string;
  enabled: boolean;
  value: string;
  placeholder: string;
  onToggle: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={label} className="text-sm font-medium">
          {label}
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={onToggle}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            enabled
              ? "border-bull/40 bg-bull/10 text-bull"
              : "border-border bg-background text-muted-foreground"
          }`}
        >
          <Check className={`h-3.5 w-3.5 ${enabled ? "" : "invisible"}`} />
          {enabled ? "On" : "Off"}
        </button>
      </div>
      <input
        id={label}
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={!enabled}
        className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
    </div>
  );
}

function StrategyLibrary() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Bot / Strategies</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Strategy library</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Existing documents and embedded strategy text are preserved in this preview.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric
          icon={BookOpen}
          label="PDFs in repository"
          value="16"
          detail="Original files preserved"
        />
        <Metric
          icon={Bot}
          label="Embedded entries"
          value="17"
          detail="Bundled in the scan library"
        />
        <Metric
          icon={AlertTriangle}
          label="Truncated extracts"
          value="10"
          detail="6,000 characters each"
        />
      </div>

      <div className="rounded-2xl border border-warn/30 bg-warn/10 p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" />
          <div>
            <p className="font-semibold">Needs source review before automated execution</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              The AlphaFX library entry has no matching PDF in the repository. The Eagle Way source
              is labeled as a DOCX although the repository contains a PDF. Ten embedded extracts end
              at exactly 6,000 characters. These materials have not been converted into executable
              rules.
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/70 bg-card/80">
        <div className="border-b border-border/70 px-5 py-4">
          <h2 className="font-semibold">Bundled strategies</h2>
        </div>
        <ul className="divide-y divide-border/60">
          {strategies.map((name, index) => (
            <li key={name} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="truncate text-sm">{name}</span>
              </div>
              <span className="shrink-0 rounded-full border border-bull/30 bg-bull/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-bull">
                Embedded
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
