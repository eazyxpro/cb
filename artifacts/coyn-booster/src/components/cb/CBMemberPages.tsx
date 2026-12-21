import { useGetCBAdminSummary } from "@workspace/api-client-react";
import type { CBAdminSummary } from "@workspace/api-client-react";
import { useAuth, useClerk, useUser } from "@clerk/tanstack-react-start";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Award,
  Check,
  Clock,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Play,
  PlugZap,
  RefreshCw,
  Search,
  Server,
  Settings,
  Square,
  TrendingDown,
  TrendingUp,
  Unplug,
  UserRound,
  Zap,
} from "lucide-react";
import {
  currencyFlag,
  downloadCertificatePng,
  formatDuration,
  formatJohannesburgTime,
  printCertificatePdf,
} from "./certificateExport";
import {
  CBAdminView,
  CBLoadingView,
  CBMark,
  CBPageFrame,
  CBPanel,
  CBUser,
} from "./index";

type MemberScreen = "home" | "ea" | "settings";
type MarketMode = "synthetics" | "metals_crypto";
type VolatilityPair = "R_75" | "R_100" | "1HZ15V";
type TradingPair = "XAUUSDm" | "BTCUSDm" | VolatilityPair;
type ServerFilter = "all" | "demo" | "real";

const VOLATILITY_PAIRS: Array<{ id: VolatilityPair; label: string }> = [
  { id: "R_100", label: "V100" },
  { id: "R_75", label: "V75" },
  { id: "1HZ15V", label: "V15 (1s)" },
];

const STAKE_PRESETS = [0.5, 0.78, 2, 2.8, 5];
const TP_PRESETS = [50, 100, 200, 500, 1800];
const STOP_LOSS_PRESETS = [25, 50, 100, 300, 500];

interface ClientPosition {
  ticket: string;
  symbol: string;
  type: "BUY" | "SELL";
  volume: number;
  openPrice: number;
  currentPrice: number;
  sl: number | null;
  tp: number | null;
  profit: number;
  openTime: string;
}

interface ClientHistory {
  ticket: string;
  symbol: string;
  type: "BUY" | "SELL";
  volume: number;
  profit: number;
  closeTime: string;
}

interface ClientLiveQuote {
  symbol: TradingPair;
  bid: number;
  ask: number;
  mid: number;
  source: string;
  updatedAt: string;
}

interface ClientDigitAnalysis {
  symbol: VolatilityPair;
  sampleSize: number;
  lastDigits: number[];
  frequencies: number[];
  evenPct: number;
  oddPct: number;
  over1Pct: number;
  under8Pct: number;
  over5Pct?: number;
  under4Pct?: number;
  coldestDigit: number;
  hottestDigit: number;
  aiReason?: string;
  avoidedCount?: number;
  selectedDigit: number;
  signalReady: boolean;
  signalReason: string;
  recommendedContract: {
    contractType: string;
    barrier?: string;
    label: string;
    payoutMultiple?: string;
  };
}

interface ClientSessionRecord {
  sessionId: string;
  botName: string;
  status: "active" | "completed";
  accountId: string;
  accountMode: "demo" | "real";
  symbol: string;
  strategyLabel: string;
  startedAt: string;
  endedAt: string | null;
  startBalance: number;
  endBalance: number;
  trades: number;
  wins: number;
  losses: number;
  netPnl: number;
  tradeHistory?: Array<{
    contractId: string;
    sessionId?: string;
    symbol: string;
    digit: number;
    stake: number;
    payout: number;
    profit: number;
    won: boolean;
    closeTime: string;
  }>;
}

interface ClientBotState {
  connected: boolean;
  bridgeMode: "deriv-demo" | "deriv-real" | "metaapi" | "vps-worker" | "live-demo" | "bridge-pending";
  bridgeLive: boolean;
  bridgeNotice: string | null;
  liveQuote: ClientLiveQuote | null;
  analysis: unknown | null;
  digitAnalysis?: ClientDigitAnalysis | null;
  session?: ClientSessionRecord | null;
  sessionHistory?: ClientSessionRecord[];
  openContractsBlocked?: number;
  derivTradeType?: "digits";
  digitStrategy?: "auto";
  stakeMode?: "manual" | "auto";
  backgroundWorkerEnabled?: boolean;
  workerHeartbeatAt?: string | null;
  realTradingAllowed?: boolean;
  deriv?: {
    hasDemoToken: boolean;
    hasRealToken: boolean;
    hasAppId: boolean;
    demoReady: boolean;
    realReady: boolean;
  };
  accountNumber: string | null;
  accountIdLastFour: string | null;
  server: string | null;
  isDemo: boolean | null;
  botRunning: boolean;
  marketMode: MarketMode;
  activeSymbol: TradingPair;
  lotSize: number;
  stakeAmount: number;
  takeProfitUsd: number;
  maxLossUsd?: number;
  maxTradesPerSession?: number;
  currency: string | null;
  balance: number | null;
  equity: number | null;
  freeMargin: number | null;
  usedMargin: number | null;
  floatingProfit: number | null;
  positions: ClientPosition[];
  history: ClientHistory[];
  stats: {
    wins: number;
    losses: number;
    winRate: number | null;
    netClosedProfit: number;
  };
  lastCommandResult: string | null;
}

interface BrokerServerOption {
  name: string;
  env: "demo" | "real";
}

const LOT_SIZE_OPTIONS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1.0];

const POPULAR_MT5_SERVERS: BrokerServerOption[] = [
  { name: "Exness-MT5Trial9", env: "demo" },
  { name: "Exness-MT5Trial", env: "demo" },
  { name: "Exness-MT5Trial2", env: "demo" },
  { name: "Exness-MT5Trial3", env: "demo" },
  { name: "Exness-MT5Trial4", env: "demo" },
  { name: "Exness-MT5Trial5", env: "demo" },
  { name: "Exness-MT5Trial6", env: "demo" },
  { name: "Exness-MT5Trial7", env: "demo" },
  { name: "Exness-MT5Trial8", env: "demo" },
  { name: "Exness-MT5Trial10", env: "demo" },
  { name: "Exness-MT5Trial11", env: "demo" },
  { name: "Exness-MT5Trial12", env: "demo" },
  { name: "Exness-MT5Trial14", env: "demo" },
  { name: "Exness-MT5Trial15", env: "demo" },
  { name: "Exness-MT5Real", env: "real" },
  { name: "Exness-MT5Real2", env: "real" },
  { name: "Exness-MT5Real3", env: "real" },
  { name: "Exness-MT5Real4", env: "real" },
  { name: "Exness-MT5Real5", env: "real" },
  { name: "Exness-MT5Real6", env: "real" },
  { name: "Exness-MT5Real7", env: "real" },
  { name: "Exness-MT5Real8", env: "real" },
  { name: "Exness-MT5Real9", env: "real" },
  { name: "Exness-MT5Real10", env: "real" },
  { name: "Exness-MT5Real11", env: "real" },
  { name: "Exness-MT5Real12", env: "real" },
  { name: "Exness-MT5Real14", env: "real" },
  { name: "Exness-MT5Real15", env: "real" },
  { name: "Exness-MT5Real16", env: "real" },
  { name: "Exness-MT5Real17", env: "real" },
  { name: "Exness-MT5Real18", env: "real" },
  { name: "Exness-MT5Real19", env: "real" },
  { name: "Exness-MT5Real20", env: "real" },
];

function apiPath(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.replace(/\/$/, "")}${path}`;
}

function getUser(id?: string | null, displayName?: string | null, email?: string | null): CBUser {
  return {
    id: id || "signed-out",
    displayName: displayName?.trim() || "",
    email: email || "",
  };
}

function formatMoney(value: number | null, currency?: string | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  const formatted = Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency ? `${sign}${formatted} ${currency}` : `${sign}$${formatted}`;
}

function useMemberSession() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user: clerkUser } = useUser();
  const { signOut } = useClerk();
  const navigate = useNavigate();
  const user = getUser(clerkUser?.id, clerkUser?.fullName, clerkUser?.primaryEmailAddress?.emailAddress);

  useEffect(() => {
    if (isLoaded && !isSignedIn) void navigate({ to: "/sign-in", replace: true });
  }, [isLoaded, isSignedIn, navigate]);

  const onSignOut = () => {
    void signOut().then(() => navigate({ to: "/", replace: true }));
  };

  return { isLoaded, isSignedIn, user, onSignOut };
}

const STATE_CACHE_KEY = "cb_last_bot_state_v2";

function readCachedState(): ClientBotState | null {
  try {
    const raw = window.localStorage.getItem(STATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ClientBotState;
    return parsed?.connected ? parsed : null;
  } catch {
    return null;
  }
}

export function CBMemberPage({ screen: _screen }: { screen: MemberScreen }) {
  const { isLoaded, isSignedIn, user, onSignOut } = useMemberSession();
  // Keep the first server/client render identical; hydrate cached browser state after mount.
  const [state, setState] = useState<ClientBotState | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<"connect" | "bot">("connect");

  const persistState = useCallback((next: ClientBotState) => {
    setState(next);
    try {
      if (next.connected) {
        window.localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(STATE_CACHE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const fetchState = useCallback(
    async (initial = false) => {
      try {
        const res = await fetch(
          apiPath("/api/cb/client/state"),
          { credentials: "include" },
        );
        if (!res.ok) return;
        const data = (await res.json()) as ClientBotState;
        persistState(data);
        if (initial && data.connected) {
          setStep("bot");
        }
      } finally {
        if (initial) setLoading(false);
      }
    },
    [persistState],
  );

  useEffect(() => {
    const cached = readCachedState();
    if (cached?.connected) {
      setState(cached);
      setStep("bot");
    }
  }, []);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    void fetchState(true);
  }, [isLoaded, isSignedIn, fetchState]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || step !== "bot") return;
    const id = window.setInterval(() => {
      void fetchState(false);
    }, 3_500);
    return () => window.clearInterval(id);
  }, [isLoaded, isSignedIn, step, fetchState]);

  if (!isLoaded || !isSignedIn) {
    return (
      <CBPageFrame>
        <div className="grid min-h-screen place-items-center px-4">
          <CBMark />
        </div>
      </CBPageFrame>
    );
  }

  if (loading && !state) {
    return (
      <CBPageFrame>
        <div className="grid min-h-screen place-items-center px-4">
          <CBMark />
        </div>
      </CBPageFrame>
    );
  }

  if (step === "connect" || !state?.connected) {
    return (
      <ClientConnectStep
        initialAccountId={state?.accountNumber ?? ""}
        initialServer={state?.server ?? "Exness-MT5Trial9"}
        initialSymbol={state?.activeSymbol ?? "XAUUSDm"}
        initialLotSize={state?.lotSize ?? 0.02}
        canReturn={Boolean(state?.connected)}
        onReturn={state?.connected ? () => setStep("bot") : undefined}
        onSignOut={onSignOut}
        onConnected={(nextState) => {
          persistState(nextState);
          setStep("bot");
        }}
      />
    );
  }

  return (
    <ClientBotDashboard
      state={state}
      user={user}
      onBack={() => setStep("connect")}
      onSignOut={onSignOut}
      onStateUpdated={(next) => persistState(next)}
      onRefresh={() => void fetchState(false)}
      onDisconnected={(empty) => {
        persistState(empty);
        setStep("connect");
      }}
    />
  );
}

function ClientConnectStep({
  initialAccountId,
  initialServer,
  initialSymbol,
  initialLotSize,
  canReturn,
  onReturn,
  onSignOut,
  onConnected,
}: {
  initialAccountId: string;
  initialServer: string;
  initialSymbol: TradingPair;
  initialLotSize: number;
  canReturn: boolean;
  onReturn?: () => void;
  onSignOut: () => void;
  onConnected: (state: ClientBotState) => void;
}) {
  const [accountId, setAccountId] = useState(initialAccountId);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [server, setServer] = useState(initialServer || "Exness-MT5Trial9");
  const [symbol, setSymbol] = useState<TradingPair>(initialSymbol);
  const [lotSize, setLotSize] = useState<number>(initialLotSize || 0.02);
  const [serverQuery, setServerQuery] = useState("");
  const [filter, setFilter] = useState<ServerFilter>("all");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredServers = useMemo(() => {
    const q = serverQuery.trim().toLowerCase();
    return POPULAR_MT5_SERVERS.filter((item) => {
      if (filter !== "all" && item.env !== filter) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q);
    });
  }, [serverQuery, filter]);

  const trimmedQuery = serverQuery.trim();
  const exactPreset = POPULAR_MT5_SERVERS.some(
    (s) => s.name.toLowerCase() === trimmedQuery.toLowerCase(),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const cleanAccountId = accountId.trim();
    const cleanServer = server.trim();
    if (!/^[0-9]{1,20}$/.test(cleanAccountId)) {
      setError("Enter a valid numeric Account ID.");
      return;
    }
    if (!password) {
      setError("Enter your MT5 password.");
      return;
    }
    if (cleanServer.length < 2) {
      setError("Choose or paste your broker server.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiPath("/api/cb/client/connect"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: cleanAccountId,
          password,
          server: cleanServer,
          activeSymbol: symbol,
          lotSize,
        }),
      });
      const data = (await res.json()) as ClientBotState & { error?: string };
      if (!res.ok || !data.connected) {
        setError(
          data.error ||
            "Could not connect with those details. Check your Account ID, password, and server name.",
        );
        return;
      }
      setPassword("");
      onConnected(data);
    } catch {
      setError("Connection to CB server was interrupted. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <CBPageFrame>
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#050505]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            {canReturn && onReturn && (
              <button
                type="button"
                onClick={onReturn}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-white/30 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            <CBMark compact />
            <span className="text-sm font-bold tracking-tight text-white">CB</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/30 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <CBPanel className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <PlugZap className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-white">Connect Trading Account</h1>
              <p className="mt-0.5 text-xs text-zinc-400">
                Enter your Account ID, password, and pick or paste your broker server.
              </p>
            </div>
          </div>

          <form onSubmit={onSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-medium text-zinc-300">
              Account ID
              <input
                inputMode="numeric"
                autoComplete="off"
                pattern="[0-9]{1,20}"
                placeholder="Example: 492048762"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                required
                maxLength={20}
                className="h-11 rounded-lg border border-white/15 bg-[#050505] px-3 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-emerald-400"
              />
            </label>

            <label className="grid gap-1.5 text-xs font-medium text-zinc-300">
              Password
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Enter your broker password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  maxLength={128}
                  className="h-11 w-full rounded-lg border border-white/15 bg-[#050505] pl-3 pr-10 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <div className="grid gap-2 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-300">
                  Broker Server:{" "}
                  <span className="font-mono text-emerald-400">{server || "select below"}</span>
                </span>
                <div className="inline-flex rounded-lg border border-white/15 bg-[#050505] p-0.5 text-[11px]">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "demo", label: "Demo" },
                      { id: "real", label: "Real" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-md px-2.5 py-1 font-semibold transition ${
                        filter === tab.id
                          ? "bg-emerald-500 text-[#04130a]"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  autoComplete="off"
                  value={serverQuery}
                  onChange={(e) => {
                    setServerQuery(e.target.value);
                    if (e.target.value.trim()) setServer(e.target.value.trim());
                  }}
                  placeholder="Search or paste server — e.g. Exness-MT5Trial9"
                  className="h-11 w-full rounded-lg border border-white/15 bg-[#050505] pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-400"
                />
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-white/10 bg-[#050505] p-1.5">
                {trimmedQuery.length >= 2 && !exactPreset && (
                  <button
                    type="button"
                    onClick={() => setServer(trimmedQuery)}
                    className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                      server === trimmedQuery
                        ? "border border-emerald-500/40 bg-emerald-500/15 text-white"
                        : "text-zinc-300 hover:bg-white/[0.05]"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-mono">
                      <Server className="h-3.5 w-3.5 text-emerald-400" />
                      Use server: <strong className="text-emerald-300">{trimmedQuery}</strong>
                    </span>
                    {server === trimmedQuery && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  </button>
                )}

                <div className="grid gap-1 sm:grid-cols-2">
                  {filteredServers.map((option) => {
                    const selected = server === option.name;
                    return (
                      <button
                        key={option.name}
                        type="button"
                        onClick={() => {
                          setServer(option.name);
                          setServerQuery("");
                        }}
                        className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                          selected
                            ? "border border-emerald-500/45 bg-emerald-500/15 text-white"
                            : "border border-transparent text-zinc-300 hover:bg-white/[0.05]"
                        }`}
                      >
                        <span className="truncate font-mono">{option.name}</span>
                        <span className="ml-2 flex shrink-0 items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              option.env === "demo"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {option.env}
                          </span>
                          {selected && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <span className="text-[11px] text-zinc-500">
                Example: <span className="font-mono text-zinc-300">Exness-MT5Trial9</span> (demo) or{" "}
                <span className="font-mono text-zinc-300">Exness-MT5Real14</span> (real). You can search, pick, or paste any server.
              </span>
            </div>

            <label className="grid gap-1.5 text-xs font-medium text-zinc-300">
              Symbol
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value as TradingPair)}
                className="h-11 rounded-lg border border-white/15 bg-[#050505] px-3 text-sm font-semibold text-white outline-none focus:border-emerald-400"
              >
                <option value="XAUUSDm">XAUUSDm (Gold)</option>
                <option value="BTCUSDm">BTCUSDm (Bitcoin 24/7)</option>
              </select>
            </label>

            <label className="grid gap-1.5 text-xs font-medium text-zinc-300">
              Lot Size (type any size)
              <input
                type="number"
                inputMode="decimal"
                min={0.01}
                max={50}
                step="0.01"
                value={lotSize}
                onChange={(e) => setLotSize(Number(e.target.value) || 0.01)}
                className="h-11 rounded-lg border border-white/15 bg-[#050505] px-3 font-mono text-sm font-semibold text-white outline-none focus:border-emerald-400"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300 sm:col-span-2"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-bold text-[#04130a] transition hover:bg-emerald-400 disabled:opacity-50 sm:col-span-2"
            >
              <PlugZap className="h-4 w-4" />
              {submitting ? "Verifying with broker (up to 60s)…" : "Connect"}
            </button>
          </form>
        </CBPanel>
      </main>
    </CBPageFrame>
  );
}

const SAVED_SESSIONS_KEY = "cb_saved_sessions_v1";
const CERT_NAME_KEY = "cb_cert_holder_name_v1";

function loadSavedSessions(userId: string): ClientSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(`${SAVED_SESSIONS_KEY}:${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ClientSessionRecord[]) : [];
  } catch {
    return [];
  }
}

function ClientBotDashboard({
  state,
  user,
  onSignOut,
  onStateUpdated,
  onRefresh,
  onDisconnected,
}: {
  state: ClientBotState;
  user: CBUser;
  onBack: () => void;
  onSignOut: () => void;
  onStateUpdated: (next: ClientBotState) => void;
  onRefresh: () => void;
  onDisconnected: (empty: ClientBotState) => void;
}) {
  const isDigitsMatches = state.bridgeMode === "deriv-demo" || state.bridgeMode === "deriv-real";
  const [busy, setBusy] = useState(false);
  const [testingTrade, setTestingTrade] = useState(false);
  const [tradeFeedback, setTradeFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [menuTab, setMenuTab] = useState<"dashboard" | "sessions" | "profile" | "settings">("dashboard");
  const [savedSessions, setSavedSessions] = useState<ClientSessionRecord[]>(() =>
    typeof window !== "undefined" ? loadSavedSessions(user.id) : [],
  );
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [stakeDraft, setStakeDraft] = useState(String(state.stakeAmount ?? 2.8));
  const [takeProfitDraft, setTakeProfitDraft] = useState(String(state.takeProfitUsd ?? 100));
  const [stopLossDraft, setStopLossDraft] = useState(String(state.maxLossUsd ?? 50));
  const [certName, setCertName] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem(`${CERT_NAME_KEY}:${user.id}`) ||
        user.displayName ||
        "CB Trader"
      );
    } catch {
      return user.displayName || "CB Trader";
    }
  });

  function saveCertName(next: string) {
    setCertName(next);
    try {
      window.localStorage.setItem(`${CERT_NAME_KEY}:${user.id}`, next);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    setStakeDraft(String(state.stakeAmount ?? 2.8));
    setTakeProfitDraft(String(state.takeProfitUsd ?? 100));
    setStopLossDraft(String(state.maxLossUsd ?? 50));
  }, [state.stakeAmount, state.takeProfitUsd, state.maxLossUsd]);

  // Persist completed sessions locally + merge server sessionHistory so sessions NEVER disappear
  useEffect(() => {
    const incoming: ClientSessionRecord[] = [];
    if (state.session && state.session.status === "completed") {
      incoming.push(state.session);
    }
    if (Array.isArray(state.sessionHistory)) {
      incoming.push(...state.sessionHistory);
    }
    if (incoming.length === 0) return;

    setSavedSessions((prev) => {
      const map = new Map<string, ClientSessionRecord>();
      for (const s of [...incoming, ...prev]) {
        if (!map.has(s.sessionId)) map.set(s.sessionId, s);
      }
      const merged = Array.from(map.values())
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
        .slice(0, 50);
      try {
        window.localStorage.setItem(`${SAVED_SESSIONS_KEY}:${user.id}`, JSON.stringify(merged));
      } catch {
        // ignore storage quota errors
      }
      return merged;
    });
  }, [state.session, state.sessionHistory]);

  // Auto-clear setup-check feedback after 3.5 seconds to keep the dashboard clean.
  useEffect(() => {
    if (!tradeFeedback || tradeFeedback.kind !== "ok") return;
    const t = window.setTimeout(() => setTradeFeedback(null), 3_500);
    return () => window.clearTimeout(t);
  }, [tradeFeedback]);

  async function updateBot(payload: {
    running?: boolean;
    marketMode?: MarketMode;
    derivTradeType?: "digits";
    digitStrategy?: "auto";
    stakeMode?: "manual" | "auto";
    activeSymbol?: TradingPair;
    lotSize?: number;
    stakeAmount?: number;
    takeProfitUsd?: number;
    maxLossUsd?: number;
    maxTradesPerSession?: number;
  }) {
    setBusy(true);
    try {
      const res = await fetch(apiPath("/api/cb/client/bot"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const next = (await res.json()) as ClientBotState;
        onStateUpdated(next);
      } else {
        const error = (await res.json().catch(() => ({}))) as { error?: string };
        setTradeFeedback({
          kind: "err",
          text: error.error || "Could not save the bot settings.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function startBot() {
    await updateBot({ running: true });
  }

  async function runDemoTestTrade() {
    setTestingTrade(true);
    setTradeFeedback(null);
    try {
      const res = await fetch(apiPath("/api/cb/client/test-trade"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: state.activeSymbol }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: string;
        state?: ClientBotState;
      };
      if (!res.ok) {
        setTradeFeedback({
          kind: "err",
          text: data.error || "Could not check the strategy setup.",
        });
      } else {
        if (data.state) onStateUpdated(data.state);
        setTradeFeedback({
          kind: "ok",
          text: data.message || `Setup check passed for ${state.activeSymbol}. No trade placed.`,
        });
      }
    } catch {
      setTradeFeedback({
        kind: "err",
        text: "Could not reach CB server. Please try again.",
      });
    } finally {
      setTestingTrade(false);
    }
  }

  async function switchDerivMode(mode: "demo" | "real") {
    setBusy(true);
    setTradeFeedback(null);
    try {
      const res = await fetch(apiPath("/api/cb/client/deriv-mode"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) {
        const next = (await res.json()) as ClientBotState;
        onStateUpdated(next);
      } else {
        const error = (await res.json().catch(() => ({}))) as { error?: string };
        setTradeFeedback({ kind: "err", text: error.error || "Could not switch Deriv accounts." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    try {
      const res = await fetch(apiPath("/api/cb/client/disconnect"), {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        const empty = (await res.json()) as ClientBotState;
        onDisconnected(empty);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <CBPageFrame>
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#050505]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-2">
            <CBMark compact />
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
                { id: "sessions", label: `Sessions (${savedSessions.length})`, icon: Award },
                { id: "profile", label: "Profile", icon: UserRound },
                { id: "settings", label: "Settings", icon: Settings },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = menuTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMenuTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      : "border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {menuTab === "sessions" && (
          <CBPanel className="p-5">
            <div className="border-b border-white/10 pb-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-400">
                Session Certificates Library
              </p>
              <h1 className="mt-0.5 text-base font-bold text-white">
                Completed Trading Sessions ({savedSessions.length})
              </h1>
            </div>
            {savedSessions.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-white">No saved sessions yet</p>
                <p className="mt-1 text-xs text-zinc-500">
                  Run a bot session and stop it — the session P&amp;L record will be saved here for PNG or PDF download.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {savedSessions.map((sess) => (
                  <div
                    key={sess.sessionId}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#050505] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono text-lg font-extrabold ${
                            sess.netPnl >= 0 ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          {sess.netPnl >= 0 ? "+" : ""}
                          {formatMoney(sess.netPnl, state.currency)}
                        </span>
                        <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-300">
                          {sess.symbol} · {sess.accountMode.toUpperCase()}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-400">
                          {sess.wins} Wins · {sess.losses} Losses
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-500">
                        <span>ID: {sess.sessionId}</span>
                        <span>Running: {formatDuration(sess.startedAt, sess.endedAt)}</span>
                        <span>
                          {formatJohannesburgTime(sess.startedAt)} →{" "}
                          {sess.endedAt ? formatJohannesburgTime(sess.endedAt) : "—"} SAST
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSessionId((current) =>
                            current === sess.sessionId ? null : sess.sessionId,
                          )
                        }
                        aria-expanded={expandedSessionId === sess.sessionId}
                        className="inline-flex items-center rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-white/30"
                      >
                        {expandedSessionId === sess.sessionId ? "Hide trades" : `Trades (${sess.tradeHistory?.length ?? 0})`}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCertificatePng({
                            ...sess,
                            holderName: certName,
                            currency: state.currency || "USD",
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PNG
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          printCertificatePdf({
                            ...sess,
                            holderName: certName,
                            currency: state.currency || "USD",
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:border-white/30"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        PDF
                      </button>
                    </div>
                    {expandedSessionId === sess.sessionId && (
                      <div className="basis-full space-y-1.5 border-t border-white/10 pt-3">
                        {(sess.tradeHistory ?? []).length === 0 ? (
                          <p className="text-xs text-zinc-500">No settled trades were recorded for this session.</p>
                        ) : (
                          [...(sess.tradeHistory ?? [])]
                            .sort((a, b) => new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime())
                            .map((trade) => (
                              <div
                                key={`${sess.sessionId}-${trade.contractId}`}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-3 py-2 font-mono text-[11px]"
                              >
                                <span className="text-zinc-400">
                                  {formatJohannesburgTime(trade.closeTime)} · {trade.symbol} · Match {trade.digit} · Stake ${trade.stake.toFixed(2)}
                                </span>
                                <span className={trade.won ? "font-bold text-emerald-400" : "font-bold text-red-400"}>
                                  {trade.won ? "WIN" : "LOSS"} · {trade.profit >= 0 ? "+" : ""}{formatMoney(trade.profit, state.currency)}
                                </span>
                              </div>
                            ))
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CBPanel>
        )}

        {menuTab === "profile" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <CBPanel className="p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <UserRound className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Member Profile
                  </p>
                  <h2 className="text-base font-bold text-white">
                    {user.displayName || "CB Member"}
                  </h2>
                </div>
              </div>
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <dt className="text-zinc-500">Email</dt>
                  <dd className="font-mono text-zinc-200">{user.email || "—"}</dd>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <dt className="text-zinc-500">Connected Broker</dt>
                  <dd className="font-mono text-emerald-300">Deriv API</dd>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-2">
                  <dt className="text-zinc-500">Active Account</dt>
                  <dd className="font-mono text-zinc-200">
                    {state.isDemo ? "Demo" : "Real"} · {state.accountNumber ? `••••${state.accountNumber.slice(-4)}` : "—"}
                  </dd>
                </div>
                <div className="pt-1">
                  <label className="grid gap-1.5">
                    <span className="text-zinc-400 font-semibold">Name on Session Certificate</span>
                    <input
                      type="text"
                      value={certName}
                      onChange={(e) => saveCertName(e.target.value)}
                      placeholder="Enter name for your certificates"
                      maxLength={48}
                      className="h-9 rounded-lg border border-white/15 bg-[#050505] px-3 text-xs font-semibold text-white outline-none focus:border-emerald-400"
                    />
                  </label>
                </div>
              </dl>
            </CBPanel>

            <CBPanel className="p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <CreditCard className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Subscription
                  </p>
                  <h2 className="text-base font-bold text-white">CB Pro · Active</h2>
                </div>
              </div>
              <p className="mt-4 text-xs leading-5 text-zinc-400">
                Full access to Deriv Digits Matches on three selectable markets, Demo &amp; Real account switching, and PNG/PDF session records.
              </p>
            </CBPanel>
          </div>
        )}

        {menuTab === "settings" && (
          <CBPanel className="p-5 space-y-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Bot Settings
              </p>
              <h2 className="mt-0.5 text-base font-bold text-white">Account &amp; Stake Preferences</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-[#050505] p-4">
                <p className="text-xs font-semibold text-white">Default Stake Mode</p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Manual Stake is the default. Auto Stake calculates about 1% of the starting balance and stays flat for the session.
                </p>
                <div className="mt-3 inline-flex rounded-lg border border-white/15 bg-[#0d0d0d] p-0.5 text-xs">
                  <button
                    type="button"
                    disabled={busy || state.botRunning}
                    onClick={() => void updateBot({ stakeMode: "manual" })}
                    className={`rounded-md px-3 py-1.5 font-bold transition ${
                      (state.stakeMode ?? "manual") === "manual"
                        ? "bg-emerald-500 text-[#04130a]"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Manual Stake
                  </button>
                  <button
                    type="button"
                    disabled={busy || state.botRunning}
                    onClick={() => void updateBot({ stakeMode: "auto" })}
                    className={`rounded-md px-3 py-1.5 font-bold transition ${
                      state.stakeMode === "auto"
                        ? "bg-emerald-500 text-[#04130a]"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Balance Auto-Stake
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#050505] p-4">
                <p className="text-xs font-semibold text-white">Deriv Environment</p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Switch between your connected Deriv Demo and Real accounts directly.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void switchDerivMode("demo")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      state.isDemo === true
                        ? "bg-emerald-500 text-[#04130a]"
                        : "border border-white/15 text-zinc-300 hover:text-white"
                    }`}
                  >
                    Demo Account
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void switchDerivMode("real")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      state.isDemo === false
                        ? "bg-red-500 text-white"
                        : "border border-white/15 text-zinc-300 hover:text-white"
                    }`}
                  >
                    Real Account
                  </button>
                </div>
              </div>
            </div>
            <div className="border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out of CB
              </button>
            </div>
          </CBPanel>
        )}

        {menuTab === "dashboard" && (
        <>
        <CBPanel className="p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Account Balance
              </p>
              <div className="mt-1 flex items-center gap-2.5">
                <span className="text-2xl" aria-hidden="true">
                  {currencyFlag(state.currency)}
                </span>
                <p className="font-mono text-3xl font-extrabold tracking-tight text-white">
                  {formatMoney(state.balance, state.currency)}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                    state.botRunning
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-red-500/30 bg-red-500/10 text-red-300"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      state.botRunning ? "animate-pulse bg-emerald-400" : "bg-red-400"
                    }`}
                  />
                  {state.botRunning ? "Bot Running" : "Bot Stopped"}
                </span>

                {state.botRunning && (
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-300">
                    {state.backgroundWorkerEnabled
                      ? state.workerHeartbeatAt &&
                        Date.now() - new Date(state.workerHeartbeatAt).getTime() < 20_000
                        ? "Server worker connected"
                        : "Server worker starting"
                      : "Dashboard connection needed"}
                  </span>
                )}

                {state.deriv?.demoReady && state.deriv?.realReady && (
                  <div className="inline-flex rounded-lg border border-white/15 bg-[#050505] p-0.5 text-[11px]">
                    <button
                      type="button"
                      disabled={busy || state.botRunning}
                      onClick={() => void switchDerivMode("demo")}
                      className={`rounded-md px-2.5 py-1 font-bold transition ${
                        state.isDemo === true
                          ? "bg-emerald-500 text-[#04130a]"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Demo
                    </button>
                    <button
                      type="button"
                      disabled={busy || state.botRunning}
                      onClick={() => void switchDerivMode("real")}
                      className={`rounded-md px-2.5 py-1 font-bold transition ${
                        state.isDemo === false
                          ? "bg-red-500 text-white"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Real
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onRefresh}
                  aria-label="Refresh account"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:border-white/25 hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {state.botRunning ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void updateBot({ running: false })}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-500/20 transition hover:bg-red-400 disabled:opacity-50"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop Bot
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || state.isDemo === false}
                    onClick={() => void startBot()}
                    className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold shadow-lg transition disabled:opacity-50 ${
                      state.isDemo === false
                        ? "bg-zinc-700 text-zinc-300"
                        : "bg-emerald-500 text-[#04130a] shadow-emerald-500/20 hover:bg-emerald-400"
                    }`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    {state.isDemo === false ? "Real Trading Locked" : "Start Bot"}
                  </button>
                )}

                {(state.isDemo === true || state.bridgeMode === "deriv-real") && (
                  <button
                    type="button"
                    disabled={testingTrade}
                    onClick={() => void runDemoTestTrade()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {testingTrade ? "Checking…" : "Check Setup"}
                  </button>
                )}
              </div>
            </div>
          </div>

          {state.isDemo === false && !state.botRunning && (
            <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-2.5 text-xs text-amber-200">
              Real order entry is disabled during validation. Switch to Demo to run this strategy while its performance is tested.
            </div>
          )}

          <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#050505] p-3.5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <label className="grid min-w-40 gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Market
                <select
                  value={state.activeSymbol}
                  disabled={busy || state.botRunning}
                  onChange={(event) => void updateBot({ activeSymbol: event.target.value as VolatilityPair })}
                  className="h-9 rounded-lg border border-white/15 bg-[#0d0d0d] px-3 text-xs font-bold normal-case tracking-normal text-white outline-none focus:border-emerald-400"
                >
                  {VOLATILITY_PAIRS.map((pair) => (
                    <option key={pair.id} value={pair.id}>{pair.label}</option>
                  ))}
                </select>
              </label>
              <span className="font-mono text-[11px] text-zinc-400">
                    {state.isDemo ? "Demo" : "Real"} · {state.accountNumber ? `••••${state.accountNumber.slice(-4)}` : "—"} · Digits Matches · one tick
              </span>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#0a0a0a] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-white/15 bg-[#050505] p-0.5 text-[10px]">
                    <button
                      type="button"
                      disabled={busy || state.botRunning}
                      onClick={() => void updateBot({ stakeMode: "manual" })}
                      className={`rounded-md px-2.5 py-1 font-bold transition ${
                        (state.stakeMode ?? "manual") === "manual"
                          ? "bg-emerald-500 text-[#04130a]"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Manual Stake
                    </button>
                    <button
                      type="button"
                      disabled={busy || state.botRunning}
                      onClick={() => void updateBot({ stakeMode: "auto" })}
                      className={`rounded-md px-2.5 py-1 font-bold transition ${
                        state.stakeMode === "auto"
                          ? "bg-emerald-500 text-[#04130a]"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Balance Auto-Stake
                    </button>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-emerald-300">
                    ${state.stakeAmount.toFixed(2)} per trade
                  </span>
                </div>
                {state.stakeMode === "auto" ? (
                  <div className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
                    <p className="font-mono text-xs font-bold text-emerald-300">
                      Auto stake · about 1% of starting balance
                    </p>
                    <p className="mt-1 text-[10px] leading-4 text-zinc-400">
                      Chosen once when the session starts, then held flat for every trade. Pauses below $50; no Martingale.
                    </p>
                  </div>
                ) : (
                  <>
                    <label className="mt-2 grid gap-1 text-[10px] font-semibold text-zinc-400">
                      Flat stake amount (USD)
                      <input
                        type="number"
                        min={0.5}
                        max={1000}
                        step="0.01"
                        value={stakeDraft}
                        disabled={busy || state.botRunning}
                        onChange={(event) => setStakeDraft(event.target.value)}
                        onBlur={() => {
                          const amount = Number(stakeDraft);
                          if (Number.isFinite(amount) && amount >= 0.35 && amount !== state.stakeAmount) {
                            void updateBot({ stakeAmount: amount });
                          }
                        }}
                        className="h-9 w-full rounded-lg border border-white/15 bg-[#050505] px-3 font-mono text-sm font-bold text-white outline-none focus:border-emerald-400 disabled:opacity-50"
                      />
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {STAKE_PRESETS.map((amount) => (
                        <button
                          key={amount}
                          type="button"
                          disabled={busy || state.botRunning}
                          onClick={() => void updateBot({ stakeAmount: amount })}
                          className={`rounded px-2.5 py-1 font-mono text-[10px] font-bold transition ${
                            state.stakeAmount === amount
                              ? "bg-emerald-500 text-[#04130a]"
                              : "bg-white/[0.06] text-zinc-300 hover:bg-white/15"
                          }`}
                        >
                          ${amount}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-lg border border-white/10 bg-[#0a0a0a] p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1 text-[10px] font-semibold text-zinc-400">
                    Session take profit (USD)
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      step="1"
                      value={takeProfitDraft}
                      disabled={busy || state.botRunning}
                      onChange={(event) => setTakeProfitDraft(event.target.value)}
                      onBlur={() => {
                        const amount = Number(takeProfitDraft);
                        if (Number.isFinite(amount) && amount >= 1 && amount !== state.takeProfitUsd) {
                          void updateBot({ takeProfitUsd: amount });
                        }
                      }}
                      className="h-9 rounded-lg border border-white/15 bg-[#050505] px-3 font-mono text-sm font-bold text-white outline-none focus:border-emerald-400 disabled:opacity-50"
                    />
                  </label>
                  <label className="grid gap-1 text-[10px] font-semibold text-zinc-400">
                    Session stop loss (USD)
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      step="1"
                      value={stopLossDraft}
                      disabled={busy || state.botRunning}
                      onChange={(event) => setStopLossDraft(event.target.value)}
                      onBlur={() => {
                        const amount = Number(stopLossDraft);
                        if (Number.isFinite(amount) && amount >= 1 && amount !== state.maxLossUsd) {
                          void updateBot({ maxLossUsd: amount });
                        }
                      }}
                      className="h-9 rounded-lg border border-white/15 bg-[#050505] px-3 font-mono text-sm font-bold text-white outline-none focus:border-red-400 disabled:opacity-50"
                    />
                  </label>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {TP_PRESETS.map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        disabled={busy || state.botRunning}
                        onClick={() => void updateBot({ takeProfitUsd: amount })}
                        className={`rounded px-2 py-1 font-mono text-[10px] font-bold ${
                          state.takeProfitUsd === amount ? "bg-emerald-500 text-[#04130a]" : "bg-white/[0.06] text-zinc-300"
                        }`}
                      >
                        TP ${amount}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
                    Max runs
                    <select
                      value={state.maxTradesPerSession ?? 100}
                      disabled={busy || state.botRunning}
                      onChange={(event) => void updateBot({ maxTradesPerSession: Number(event.target.value) })}
                      className="h-8 rounded-lg border border-white/15 bg-[#050505] px-2 font-mono text-xs text-white"
                    >
                      <option value={20}>20</option>
                      <option value={100}>100</option>
                    </select>
                  </label>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {STOP_LOSS_PRESETS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      disabled={busy || state.botRunning}
                      onClick={() => void updateBot({ maxLossUsd: amount })}
                      className={`rounded px-2 py-1 font-mono text-[10px] font-bold ${
                        state.maxLossUsd === amount ? "bg-red-500/20 text-red-300" : "bg-white/[0.06] text-zinc-300"
                      }`}
                    >
                      SL ${amount}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[10px] leading-4 text-zinc-500">
              Flat stake only · no Martingale · digits 0–9 · minimum account balance $50. A Matches loss can lose the full stake; session limits can be exceeded by one settled trade.
            </p>
          </div>

          {state.digitAnalysis && (
            <div className="mt-3 space-y-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-200">Digits Matches · {state.activeSymbol}</span>
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  state.digitAnalysis.signalReady
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/15 text-amber-300"
                }`}>
                  {state.digitAnalysis.signalReady ? "Entry filter ready" : "Waiting"}
                </span>
              </div>
              <p className="text-[11px] text-zinc-300">
                Auto-selected digit <strong className="font-mono text-white">{state.digitAnalysis.selectedDigit}</strong>
                {" · "}{state.digitAnalysis.frequencies[state.digitAnalysis.selectedDigit] ?? 0}% of the last {state.digitAnalysis.sampleSize} ticks
              </p>
              <div className="grid grid-cols-5 gap-1 sm:grid-cols-10">
                {state.digitAnalysis.frequencies.map((frequency, digit) => (
                  <span
                    key={digit}
                    className={`rounded-md px-1.5 py-1 text-center font-mono text-[10px] ${
                      digit === state.digitAnalysis?.selectedDigit
                        ? "bg-emerald-500/25 text-emerald-200"
                        : "bg-white/[0.04] text-zinc-400"
                    }`}
                  >
                    {digit} · {frequency}%
                  </span>
                ))}
              </div>
              <p className="text-[10px] leading-4 text-zinc-500">
                {state.digitAnalysis.signalReason} Recent frequencies only select a digit; they do not predict the next tick or establish an edge.
              </p>
            </div>
          )}

          {state.bridgeNotice && !tradeFeedback && (
            <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300">
              {state.bridgeNotice}
            </div>
          )}

          {state.lastCommandResult && (
            <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300">
              <span className="font-semibold text-zinc-100">Latest bot update: </span>
              {state.lastCommandResult}
            </div>
          )}

          {tradeFeedback && (
            <div
              role="status"
              className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                tradeFeedback.kind === "ok"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-red-500/30 bg-red-500/10 text-red-200"
              }`}
            >
              {tradeFeedback.text}
            </div>
          )}
        </CBPanel>

        {state.session && (
          <CBPanel
            className={`p-5 ${
              state.session.status === "completed"
                ? "border-emerald-500/35 bg-gradient-to-br from-[#0c1510] via-[#0a0a0a] to-[#050505]"
                : "border-white/15 bg-[#0a0a0a]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-400">
                  {state.session.status === "completed"
                    ? "Session Certificate"
                    : "Active Bot Session"}
                </p>
                <h2 className="mt-0.5 text-sm font-bold text-white">
                  {state.session.botName} · {state.session.symbol}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCertificatePng({
                      ...state.session!,
                      holderName: certName,
                      currency: state.currency || "USD",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printCertificatePdf({
                      ...state.session!,
                      holderName: certName,
                      currency: state.currency || "USD",
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] font-bold text-zinc-200 transition hover:border-white/30 hover:text-white"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Save PDF
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-bold text-emerald-300">
                <Clock className="h-3.5 w-3.5" />
                Time Running: {formatDuration(state.session.startedAt, state.session.endedAt)}
              </span>
              <span>
                ID: <strong className="text-zinc-200">{state.session.sessionId}</strong> ·{" "}
                {state.session.accountMode === "real" ? "REAL" : "DEMO"} · ••••{state.session.accountId.slice(-4)}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-lg border border-white/10 bg-[#050505] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Session P/L
                </p>
                <p
                  className={`mt-1 font-mono text-xl font-bold ${
                    state.session.netPnl >= 0 ? "text-emerald-400" : "text-red-400"
                  }`}
                >
                  {state.session.netPnl >= 0 ? "+" : ""}
                  {formatMoney(state.session.netPnl, state.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#050505] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Wins &amp; Losses
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-white">
                  <span className="text-emerald-400">{state.session.wins} Wins</span>{" "}
                  <span className="text-zinc-600">·</span>{" "}
                  <span className="text-red-400">{state.session.losses} Losses</span>{" "}
                  <span className="text-xs text-zinc-400">
                    (
                    {state.session.trades > 0
                      ? `${Math.round((state.session.wins / state.session.trades) * 100)}%`
                      : "0%"}
                    )
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#050505] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Balance Start → End
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-zinc-200">
                  {formatMoney(state.session.startBalance, state.currency)} →{" "}
                  {formatMoney(state.session.endBalance, state.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#050505] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Session Time (SAST)
                </p>
                <p className="mt-1 font-mono text-xs font-bold text-zinc-200">
                  {formatJohannesburgTime(state.session.startedAt)} →{" "}
                  {state.session.endedAt
                    ? formatJohannesburgTime(state.session.endedAt)
                    : "Running"}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-zinc-500">
                  Johannesburg (UTC+2)
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#050505] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Runs Used / Remaining
                </p>
                <p className="mt-1 font-mono text-sm font-bold text-zinc-200">
                  {state.session.trades} / {state.maxTradesPerSession ?? 100}
                  <span className="ml-1 text-xs text-zinc-500">
                    · {Math.max(0, (state.maxTradesPerSession ?? 100) - state.session.trades)} left
                  </span>
                </p>
              </div>
            </div>
          </CBPanel>
        )}

        <CBPanel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-white">
                {isDigitsMatches ? "This Session’s Settled Trades" : "Live Trades & History"}
              </h2>
              <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold text-zinc-300">
                {isDigitsMatches
                  ? `${state.history.length} Settled`
                  : `${state.positions.length} Open · ${state.history.length} Closed`}
              </span>
            </div>
            <span className="text-xs text-zinc-400">
              Closed Net:{" "}
              <span
                className={`font-mono font-semibold ${
                  state.stats.netClosedProfit >= 0 ? "text-emerald-400" : "text-red-400"
                }`}
              >
                {formatMoney(state.stats.netClosedProfit, state.currency)}
              </span>
            </span>
          </div>

          {(state.openContractsBlocked ?? 0) > 0 && isDigitsMatches && (
            <div className="border-b border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs text-amber-200 sm:px-5">
              {state.openContractsBlocked} existing account contract{state.openContractsBlocked === 1 ? "" : "s"} must settle before the bot can start. This bot’s own one-tick contracts settle before the next trade; it does not use floating P&amp;L.
            </div>
          )}

          {state.positions.length === 0 && state.history.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-white">No settled trades in this session yet</p>
              <p className="mt-1 text-xs text-zinc-500">
                One-tick Matches contracts settle before the next trade. Earlier sessions stay separate in Session History.
              </p>
            </div>
          ) : (
            <div className="max-h-[460px] divide-y divide-white/10 overflow-y-auto">
              {state.positions.map((pos) => (
                <div
                  key={`open-${pos.ticket}`}
                  className="flex flex-wrap items-center justify-between gap-3 bg-emerald-500/[0.04] px-4 py-3 font-mono text-xs sm:px-5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-sans text-[10px] font-bold uppercase text-emerald-300">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                      OPEN
                    </span>
                    <span className="font-bold text-white">{pos.symbol}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                        pos.type === "BUY"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {pos.type === "BUY" ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {pos.type}
                    </span>
                    <span className="text-zinc-400">Stake ${pos.volume.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="hidden text-[11px] text-zinc-500 sm:inline">
                      {pos.openPrice} → {pos.currentPrice}
                    </span>
                    <span
                      className={`font-bold ${
                        pos.profit >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {pos.profit >= 0 ? "+" : ""}
                      {formatMoney(pos.profit, state.currency)}
                    </span>
                  </div>
                </div>
              ))}

              {state.history.map((item) => (
                <div
                  key={`hist-${item.ticket}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 font-mono text-xs hover:bg-white/[0.02] sm:px-5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-white/[0.06] px-2 py-0.5 font-sans text-[10px] font-bold uppercase text-zinc-400">
                      CLOSED
                    </span>
                    <span className="font-bold text-white">{item.symbol}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        item.type === "BUY"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300"
                      }`}
                    >
                      {item.type}
                    </span>
                    <span className="text-zinc-400">Stake ${item.volume.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-[11px] text-zinc-500">
                      {formatJohannesburgTime(item.closeTime)}
                    </span>
                    <span
                      className={`font-bold ${
                        item.profit >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {item.profit >= 0 ? "+" : ""}
                      {formatMoney(item.profit, state.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CBPanel>
        </>
        )}
      </main>
    </CBPageFrame>
  );
}

export function CBAdminPage() {
  const { isLoaded, isSignedIn, user, onSignOut } = useMemberSession();
  const adminQuery = useGetCBAdminSummary({
    query: { enabled: Boolean(isLoaded && isSignedIn), retry: false },
  });

  if (!isLoaded || !isSignedIn || adminQuery.isLoading) {
    return <CBLoadingView user={user} />;
  }

  if (adminQuery.isError) {
    const status = (adminQuery.error as { status?: number }).status;
    return (
      <CBPageFrame>
        <main className="mx-auto grid min-h-[70vh] max-w-2xl place-items-center px-4 py-10">
          <CBPanel className="w-full p-7 text-center sm:p-9">
            <LockKeyhole className="mx-auto h-8 w-8 text-red-400" />
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[.17em] text-red-400">Restricted area</p>
            <h1 className="mt-2 text-2xl font-semibold text-white">Admin access required</h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              {status === 403
                ? "This verified account is not on CB’s administrator list."
                : "CB could not verify administrator access. Try again after signing in."}
            </p>
          </CBPanel>
        </main>
      </CBPageFrame>
    );
  }

  return (
    <CBAdminView
      admin={adminQuery.data as CBAdminSummary}
      onSignOut={onSignOut}
    />
  );
}
