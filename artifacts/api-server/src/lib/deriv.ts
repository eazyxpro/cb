import type { Mt5HistoryItem, Mt5PositionItem } from "@workspace/db";
import type { LiveQuote } from "./cb-demo-engine";
import {
  evaluateAllInOneStrategies,
  type MultiStrategyAnalysis,
} from "./strategy-engine";

const DERIV_REST_BASE = "https://api.derivws.com";
const DERIV_PUBLIC_WS = "wss://api.derivws.com/trading/v1/options/ws/public";

export type DerivAccountMode = "demo" | "real";
export type VolatilitySymbol =
  | "R_10"
  | "R_25"
  | "R_50"
  | "R_75"
  | "R_100"
  | "1HZ15V"
  | "1HZ100V";
export type TradingSymbol = "XAUUSDm" | "BTCUSDm" | VolatilitySymbol;
export type DerivDigitStrategy = "auto";

export interface DerivDigitAnalysis {
  symbol: VolatilitySymbol;
  sampleSize: number;
  lastDigits: number[];
  frequencies: number[]; // length 10, percentages 0-100
  evenPct: number;
  oddPct: number;
  over1Pct: number;
  under8Pct: number;
  over5Pct: number;
  under4Pct: number;
  coldestDigit: number;
  hottestDigit: number;
  aiReason: string;
  avoidedCount: number;
  selectedDigit: number;
  signalReady: boolean;
  signalReason: string;
  recommendedContract: {
    contractType: "DIGITMATCH";
    barrier?: string;
    label: string;
    payoutMultiple: string;
  };
}

const DERIV_VOLATILITY_SYMBOLS = new Set<VolatilitySymbol>([
  "R_10",
  "R_25",
  "R_50",
  "R_75",
  "R_100",
  "1HZ15V",
  "1HZ100V",
]);

export function isVolatilitySymbol(sym: string): sym is VolatilitySymbol {
  return DERIV_VOLATILITY_SYMBOLS.has(sym as VolatilitySymbol);
}

export interface DerivAccountInfo {
  accountId: string;
  mode: DerivAccountMode;
  currency: string;
  balance: number | null;
  status: string;
}

export interface DerivLiveSnapshot {
  accountId: string;
  mode: DerivAccountMode;
  currency: string;
  balance: number;
  equity: number;
  floatingProfit: number;
  openContractCount: number;
  positions: Mt5PositionItem[];
  history: Mt5HistoryItem[];
  wins: number;
  losses: number;
  netClosedProfit: number;
}

export function getDerivConfig(mode: DerivAccountMode): {
  token: string | null;
  appId: string | null;
  ready: boolean;
} {
  const token =
    mode === "real"
      ? process.env.DERIV_REAL_API_TOKEN?.trim() || null
      : process.env.DERIV_DEMO_API_TOKEN?.trim() || null;
  const appId = process.env.DERIV_APP_ID?.trim() || null;
  return {
    token,
    appId,
    ready: Boolean(token && appId),
  };
}

export function getDerivStatusSummary() {
  const demo = getDerivConfig("demo");
  const real = getDerivConfig("real");
  return {
    hasDemoToken: Boolean(demo.token),
    hasRealToken: Boolean(real.token),
    hasAppId: Boolean(demo.appId),
    demoReady: demo.ready,
    realReady: real.ready,
  };
}

export function mapSymbolToDeriv(symbol: TradingSymbol): string {
  if (symbol === "BTCUSDm") return "cryBTCUSD";
  if (symbol === "XAUUSDm") return "frxXAUUSD";
  return symbol;
}

export function mapDerivToSymbol(underlying: string): string {
  if (/BTC/i.test(underlying)) return "BTCUSDm";
  if (/XAU/i.test(underlying)) return "XAUUSDm";
  return underlying;
}

export function lotSizeToDerivStake(lotSize: number): number {
  const clean = Number.isFinite(lotSize) ? Math.min(5, Math.max(0.01, lotSize)) : 0.02;
  return Math.max(10, Math.round(clean * 500));
}

export function clampStake(value: unknown, fallback = 1): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.min(1000, Math.max(1, num)).toFixed(2));
}

export function clampTakeProfit(value: unknown, fallback = 5): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.min(5000, Math.max(1, num)).toFixed(2));
}

interface DerivCandle {
  open: number;
  high: number;
  low: number;
  close: number;
}

const derivCandleCache = new Map<
  VolatilitySymbol,
  { candles: DerivCandle[]; fetchedAt: number }
>();

// Fast 15-second cache for Deriv account list + bot-only contract tracking
const accountListCache = new Map<
  DerivAccountMode,
  { accounts: DerivAccountInfo[]; fetchedAt: number }
>();
const botContractIdsByUser = new Map<string, Set<string>>();
const contractPeakProfit = new Map<string, number>();

export function registerDerivBotContract(userId: string, contractId: string) {
  if (!contractId) return;
  let set = botContractIdsByUser.get(userId);
  if (!set) {
    set = new Set<string>();
    botContractIdsByUser.set(userId, set);
  }
  set.add(contractId);
}

export function getDerivBotContracts(userId: string): Set<string> {
  return botContractIdsByUser.get(userId) ?? new Set<string>();
}

export function restoreDerivBotContracts(userId: string, contractIds: string[]) {
  botContractIdsByUser.set(
    userId,
    new Set(contractIds.filter((contractId) => contractId.length > 0)),
  );
}

export function updateContractPeakProfit(contractId: string, profit: number): number {
  const prev = contractPeakProfit.get(contractId) ?? 0;
  const next = Math.max(prev, profit);
  contractPeakProfit.set(contractId, next);
  return next;
}

export function clearContractPeakProfit(contractId: string) {
  contractPeakProfit.delete(contractId);
}

export const ALL_VOLATILITY_SYMBOLS: VolatilitySymbol[] = [
  "R_100",
  "R_75",
  "1HZ15V",
  "1HZ100V",
  "R_50",
  "R_25",
  "R_10",
];

// Parallel scanner across all 6 Deriv Volatility indices — picks the highest-confluence live pair automatically
export async function scanBestDerivVolatility(): Promise<{
  symbol: VolatilitySymbol;
  quote: LiveQuote | null;
  analysis: MultiStrategyAnalysis;
  scannedCount: number;
}> {
  const results = await Promise.all(
    ALL_VOLATILITY_SYMBOLS.map(async (sym) => {
      const res = await analyzeDerivVolatility(sym);
      return { symbol: sym, ...res };
    }),
  );

  // Sort by: actionable signal (BUY/SELL) first, then highest confluence %
  results.sort((a, b) => {
    const aReady = a.analysis.bias !== "WAIT" ? 1 : 0;
    const bReady = b.analysis.bias !== "WAIT" ? 1 : 0;
    if (aReady !== bReady) return bReady - aReady;
    return b.analysis.confluence - a.analysis.confluence;
  });

  const best = results[0]!;
  return {
    symbol: best.symbol,
    quote: best.quote,
    analysis: best.analysis,
    scannedCount: results.length,
  };
}

const derivTickScalpCache = new Map<
  VolatilitySymbol,
  { prices: number[]; fetchedAt: number }
>();

// Legacy volatility analysis utilities remain available for historical reports; the member bot uses Digits Matches.
export async function analyzeDerivVolatility(symbol: VolatilitySymbol): Promise<{
  quote: LiveQuote | null;
  analysis: MultiStrategyAnalysis;
}> {
  let prices = derivTickScalpCache.get(symbol)?.prices ?? [];
  const age = Date.now() - (derivTickScalpCache.get(symbol)?.fetchedAt ?? 0);

  if (prices.length < 30 || age > 1_500) {
    try {
      const fresh = await new Promise<number[]>((resolve) => {
        const ws = new WebSocket(DERIV_PUBLIC_WS);
        const timer = setTimeout(() => {
          try {
            ws.close();
          } catch {
            // ignore
          }
          resolve([]);
        }, 4_000);

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              ticks_history: symbol,
              adjust_start_time: 1,
              count: 60,
              end: "latest",
              style: "ticks",
              req_id: 1,
            }),
          );
        };
        ws.onmessage = (ev) => {
          try {
            const m = JSON.parse(String(ev.data)) as {
              history?: { prices?: Array<number | string> };
            };
            clearTimeout(timer);
            ws.close();
            if (Array.isArray(m.history?.prices)) {
              resolve(m.history.prices.map(Number).filter(Number.isFinite));
            } else {
              resolve([]);
            }
          } catch {
            clearTimeout(timer);
            ws.close();
            resolve([]);
          }
        };
        ws.onerror = () => {
          clearTimeout(timer);
          resolve([]);
        };
      });

      if (fresh.length >= 30) {
        prices = fresh;
        derivTickScalpCache.set(symbol, { prices, fetchedAt: Date.now() });
      }
    } catch {
      // use cached ticks
    }
  }

  const last = prices[prices.length - 1];
  const quote: LiveQuote | null =
    typeof last === "number"
      ? {
          symbol,
          bid: last,
          ask: last,
          mid: last,
          source: `Deriv ${symbol}`,
          updatedAt: new Date().toISOString(),
        }
      : null;

  if (prices.length < 30) {
    return {
      quote,
      analysis: {
        symbol,
        bias: "WAIT",
        confluence: 0,
        ema9: null,
        ema21: null,
        rsi14: null,
        atr14: null,
        statusText: `Loading live ${symbol} ticks…`,
        signals: [],
      },
    };
  }

  const n = prices.length;
  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

  // 1. Tick Velocity Surge (last 5 ticks net move)
  const velDiff = prices[n - 1]! - prices[n - 6]!;
  const velVote: "BUY" | "SELL" | "WAIT" =
    velDiff > 0 ? "BUY" : velDiff < 0 ? "SELL" : "WAIT";

  // 2. Micro-Structure Breakout (position vs prior 15-tick high/low)
  const win15 = prices.slice(n - 16, n - 1);
  const hi15 = Math.max(...win15);
  const lo15 = Math.min(...win15);
  const mid15 = (hi15 + lo15) / 2;
  const brkVote: "BUY" | "SELL" | "WAIT" =
    last! >= hi15 - (hi15 - lo15) * 0.25
      ? "BUY"
      : last! <= lo15 + (hi15 - lo15) * 0.25
        ? "SELL"
        : last! > mid15
          ? "BUY"
          : "SELL";

  // 3. Tick Orderflow Imbalance (last 12 tick steps)
  let upTicks = 0;
  let dnTicks = 0;
  for (let i = n - 12; i < n; i++) {
    const d = prices[i]! - prices[i - 1]!;
    if (d > 0) upTicks++;
    else if (d < 0) dnTicks++;
  }
  const flwVote: "BUY" | "SELL" | "WAIT" =
    upTicks >= 7 ? "BUY" : dnTicks >= 7 ? "SELL" : "WAIT";

  // 4. Fast vs Slow Tick Slope (6-tick mean vs 20-tick mean)
  const fastMean = avg(prices.slice(n - 6));
  const slowMean = avg(prices.slice(n - 20));
  const slpVote: "BUY" | "SELL" | "WAIT" =
    fastMean > slowMean ? "BUY" : fastMean < slowMean ? "SELL" : "WAIT";

  // 5. Momentum Acceleration (last 3 ticks vs prior 3 ticks)
  const dNow = prices[n - 1]! - prices[n - 4]!;
  const dPrev = prices[n - 4]! - prices[n - 7]!;
  const accVote: "BUY" | "SELL" | "WAIT" =
    dNow > 0 && dNow >= dPrev * 0.5
      ? "BUY"
      : dNow < 0 && dNow <= dPrev * 0.5
        ? "SELL"
        : "WAIT";

  // 6. Volatility Expansion (5-tick range expanding vs 25-tick average 5-tick range)
  const rNow = Math.max(...prices.slice(n - 5)) - Math.min(...prices.slice(n - 5));
  let rSum = 0;
  for (let k = 0; k < 5; k++) {
    const seg = prices.slice(n - 25 + k * 5, n - 20 + k * 5);
    rSum += Math.max(...seg) - Math.min(...seg);
  }
  const avgRange = rSum / 5;
  const expVote: "BUY" | "SELL" | "WAIT" =
    rNow >= avgRange * 0.85 ? velVote : "WAIT";

  const signals: MultiStrategyAnalysis["signals"] = [
    { name: "VEL", vote: velVote },
    { name: "BRK", vote: brkVote },
    { name: "FLW", vote: flwVote },
    { name: "SLP", vote: slpVote },
    { name: "ACC", vote: accVote },
    { name: "EXP", vote: expVote },
  ];

  const buys = signals.filter((s) => s.vote === "BUY").length;
  const sells = signals.filter((s) => s.vote === "SELL").length;
  const agreeing = Math.max(buys, sells);
  const bias: "BUY" | "SELL" | "WAIT" =
    buys >= 4 && buys > sells ? "BUY" : sells >= 4 && sells > buys ? "SELL" : "WAIT";
  const confluence = Math.round((agreeing / 6) * 100);

  return {
    quote,
    analysis: {
      symbol,
      bias,
      confluence,
      ema9: Number(fastMean.toFixed(2)),
      ema21: Number(slowMean.toFixed(2)),
      rsi14: null,
      atr14: Number(rNow.toFixed(2)),
      statusText:
        bias === "WAIT"
          ? `Scalping ${symbol} · ${agreeing}/6 tick confluences (${confluence}%) — waiting for 4+ burst`
          : `${bias} Scalp Ready on ${symbol} · ${agreeing}/6 tick confluences (${confluence}%)`,
      signals,
    },
  };
}

export async function listDerivAccounts(
  mode: DerivAccountMode,
  bypassCache = false,
): Promise<DerivAccountInfo[]> {
  const cached = accountListCache.get(mode);
  if (!bypassCache && cached && Date.now() - cached.fetchedAt < 10_000) {
    return cached.accounts;
  }

  const cfg = getDerivConfig(mode);
  if (!cfg.token || !cfg.appId) {
    throw new Error(
      !cfg.appId
        ? "DERIV_APP_ID is required in Replit Environment Variables to connect your Deriv API token."
        : `Missing Deriv ${mode} API token in Replit Secrets.`,
    );
  }

  const res = await fetch(`${DERIV_REST_BASE}/trading/v1/options/accounts`, {
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Deriv-App-ID": cfg.appId,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      text.trim() || `Deriv API rejected the ${mode} token (HTTP ${res.status}).`,
    );
  }

  const json = (await res.json()) as {
    data?: Array<{
      account_id?: string;
      id?: string;
      account_type?: string;
      currency?: string;
      balance?: number | string;
      status?: string;
    }>;
  };

  const rows = Array.isArray(json.data) ? json.data : [];
  const accounts: DerivAccountInfo[] = rows.map((item) => ({
    accountId: String(item.account_id ?? item.id ?? ""),
    mode:
      String(item.account_type ?? "").toLowerCase() === "real" ? "real" : "demo",
    currency: String(item.currency ?? "USD"),
    balance:
      item.balance !== undefined && Number.isFinite(Number(item.balance))
        ? Number(item.balance)
        : null,
    status: String(item.status ?? "active"),
  }));
  accountListCache.set(mode, { accounts, fetchedAt: Date.now() });
  return accounts;
}

export async function getPrimaryDerivAccount(
  mode: DerivAccountMode,
): Promise<DerivAccountInfo> {
  const accounts = await listDerivAccounts(mode);
  const match =
    accounts.find((a) => a.mode === mode && a.status === "active") ??
    accounts.find((a) => a.mode === mode);
  if (!match) {
    throw new Error(`No active Deriv ${mode} account was found for your token.`);
  }
  return match;
}

export async function requestDerivOtpUrl(
  mode: DerivAccountMode,
  accountId: string,
): Promise<string> {
  const cfg = getDerivConfig(mode);
  if (!cfg.token || !cfg.appId) {
    throw new Error("Deriv API credentials are not fully configured.");
  }

  const res = await fetch(
    `${DERIV_REST_BASE}/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Deriv-App-ID": cfg.appId,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text.trim() || `Deriv OTP request failed (HTTP ${res.status}).`);
  }

  const json = (await res.json()) as { data?: { url?: string } };
  if (!json.data?.url) {
    throw new Error("Deriv did not return a WebSocket OTP URL.");
  }
  return json.data.url;
}

async function runDerivWsRequests(
  otpUrl: string,
  payloads: Array<Record<string, unknown>>,
  timeoutMs = 10_000,
): Promise<Map<number, Record<string, unknown>>> {
  return await new Promise((resolve, reject) => {
    const ws = new WebSocket(otpUrl);
    const results = new Map<number, Record<string, unknown>>();
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {
        // ignore
      }
      resolve(results);
    }, timeoutMs);

    ws.onopen = () => {
      payloads.forEach((p, idx) => {
        ws.send(JSON.stringify({ ...p, req_id: idx + 1 }));
      });
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        const reqId = Number(msg.req_id);
        if (Number.isFinite(reqId)) {
          results.set(reqId, msg);
        }
        if (results.size >= payloads.length) {
          clearTimeout(timer);
          ws.close();
          resolve(results);
        }
      } catch {
        // ignore malformed frame
      }
    };

    ws.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Could not connect to Deriv WebSocket."));
    };
  });
}

export async function readDerivSnapshot(
  mode: DerivAccountMode,
  botOnlyContractIds?: Set<string>,
): Promise<DerivLiveSnapshot> {
  const account = await getPrimaryDerivAccount(mode);
  const otpUrl = await requestDerivOtpUrl(mode, account.accountId);

  const snapshotRequests: Array<Record<string, unknown>> = [{ portfolio: 1 }];
  if (!botOnlyContractIds || botOnlyContractIds.size > 0) {
    snapshotRequests.push({ profit_table: 1, description: 1, limit: 35 });
  }
  const initial = await runDerivWsRequests(
    otpUrl,
    snapshotRequests,
    4_000,
  );

  const portfolioMsg = initial.get(1);
  const profitMsg = initial.get(2);

  const rawContracts = Array.isArray(
    (portfolioMsg?.portfolio as { contracts?: unknown[] } | undefined)?.contracts,
  )
    ? ((portfolioMsg?.portfolio as { contracts: Array<Record<string, unknown>> }).contracts)
    : [];
  const openContractCount = rawContracts.length;

  const filteredContracts = botOnlyContractIds
    ? rawContracts.filter((c) => botOnlyContractIds.has(String(c.contract_id ?? "")))
    : rawContracts;

  const positions: Mt5PositionItem[] = [];
  if (filteredContracts.length > 0) {
    const pocOtp = await requestDerivOtpUrl(mode, account.accountId);
    const pocPayloads = filteredContracts.slice(0, 10).map((c) => ({
      proposal_open_contract: 1,
      contract_id: Number(c.contract_id),
    }));
    const pocMap = await runDerivWsRequests(pocOtp, pocPayloads, 7_000);

    filteredContracts.slice(0, 10).forEach((c, idx) => {
      const poc = (pocMap.get(idx + 1)?.proposal_open_contract ?? {}) as Record<string, unknown>;
      const contractType = String(poc.contract_type ?? c.contract_type ?? "MULTUP").toUpperCase();
      const buyPrice = Number(poc.buy_price ?? c.buy_price ?? 0);
      const profit = Number(poc.profit ?? 0);
      const underlying = String(poc.underlying_symbol ?? c.symbol ?? "R_100");
      const entrySpot = Number(poc.entry_spot ?? 0);
      const currentSpot = Number(poc.current_spot ?? entrySpot);
      const limitOrder = (poc.limit_order ?? {}) as {
        stop_loss?: { value?: number };
        take_profit?: { value?: number };
      };

      positions.push({
        ticket: String(c.contract_id ?? poc.contract_id ?? ""),
        symbol: mapDerivToSymbol(underlying),
        type: contractType.includes("DOWN") || contractType.includes("PUT") ? "SELL" : "BUY",
        volume: Number(buyPrice.toFixed(2)),
        openPrice: Number.isFinite(entrySpot) ? Number(entrySpot.toFixed(2)) : 0,
        currentPrice: Number.isFinite(currentSpot) ? Number(currentSpot.toFixed(2)) : 0,
        sl: limitOrder.stop_loss?.value ? Number(limitOrder.stop_loss.value) : null,
        tp: limitOrder.take_profit?.value ? Number(limitOrder.take_profit.value) : null,
        profit: Number.isFinite(profit) ? Number(profit.toFixed(2)) : 0,
        openTime: c.purchase_time
          ? new Date(Number(c.purchase_time) * 1000).toISOString()
          : new Date().toISOString(),
      });
    });
  }

  const rawTxns = Array.isArray(
    (profitMsg?.profit_table as { transactions?: unknown[] } | undefined)?.transactions,
  )
    ? ((profitMsg?.profit_table as { transactions: Array<Record<string, unknown>> }).transactions)
    : [];

  // Only show closed trades executed by CB Bot (never old manual Deriv history)
  const botTxns = botOnlyContractIds
    ? rawTxns.filter((t) => botOnlyContractIds.has(String(t.contract_id ?? "")))
    : rawTxns;

  let wins = 0;
  let losses = 0;
  let netClosedProfit = 0;
  const history: Mt5HistoryItem[] = botTxns.map((t) => {
    const buyPrice = Number(t.buy_price ?? 0);
    const sellPrice = Number(t.sell_price ?? 0);
    const profit = Number((sellPrice - buyPrice).toFixed(2));
    netClosedProfit += profit;
    if (profit >= 0) wins++;
    else losses++;

    const shortcode = String(t.shortcode ?? "");
    const isSell = /DOWN|PUT/i.test(shortcode);
    const symMatch = shortcode.match(/(1HZ15V|1HZ100V|R_100|R_75|R_50|R_25|R_10|cryBTCUSD|frxXAUUSD)/i);
    const sym = symMatch
      ? mapDerivToSymbol(symMatch[1])
      : String(t.underlying_symbol ?? "DERIV");

    return {
      ticket: String(t.contract_id ?? t.transaction_id ?? ""),
      symbol: sym,
      type: isSell ? "SELL" : "BUY",
      volume: Number(buyPrice.toFixed(2)),
      profit,
      closeTime: t.sell_time
        ? new Date(Number(t.sell_time) * 1000).toISOString()
        : "",
    };
  });

  netClosedProfit = Number(netClosedProfit.toFixed(2));
  const balance = account.balance ?? 0;
  const floatingProfit = Number(
    positions.reduce((sum, p) => sum + p.profit, 0).toFixed(2),
  );
  const equity = Number((balance + floatingProfit).toFixed(2));

  return {
    accountId: account.accountId,
    mode: account.mode,
    currency: account.currency,
    balance,
    equity,
    floatingProfit,
    openContractCount,
    positions,
    history,
    wins,
    losses,
    netClosedProfit,
  };
}

export async function analyzeDerivDigits(
  symbol: VolatilitySymbol,
  _strategy: DerivDigitStrategy = "auto",
  sessionStartedAt?: string,
): Promise<DerivDigitAnalysis> {
  const { prices, pipSize } = await new Promise<{ prices: number[]; pipSize: number }>(
    (resolve) => {
      const ws = new WebSocket(DERIV_PUBLIC_WS);
      const timer = setTimeout(() => {
        try {
          ws.close();
        } catch {
          // ignore
        }
        resolve({ prices: [], pipSize: 2 });
      }, 3_500);

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            ticks_history: symbol,
            adjust_start_time: 1,
            count: 100,
            end: "latest",
            style: "ticks",
            req_id: 1,
          }),
        );
      };

      ws.onmessage = (ev) => {
        try {
          const m = JSON.parse(String(ev.data)) as {
            pip_size?: number;
            history?: { prices?: number[]; times?: number[] };
          };
          clearTimeout(timer);
          ws.close();
          const pip = Number.isFinite(Number(m.pip_size)) ? Number(m.pip_size) : 2;
          const list = Array.isArray(m.history?.prices)
            ? m.history.prices.map(Number).filter(Number.isFinite)
            : [];
          const times = Array.isArray(m.history?.times)
            ? m.history.times.map(Number)
            : [];
          const cutoff = sessionStartedAt
            ? Math.floor(new Date(sessionStartedAt).getTime() / 1000) + 1
            : null;
          const freshPrices =
            cutoff === null
              ? list
              : Number.isFinite(cutoff) && times.length === list.length
                ? list.filter((_, index) => times[index] >= cutoff)
                : [];
          resolve({ prices: freshPrices, pipSize: pip });
        } catch {
          clearTimeout(timer);
          ws.close();
          resolve({ prices: [], pipSize: 2 });
        }
      };

      ws.onerror = () => {
        clearTimeout(timer);
        resolve({ prices: [], pipSize: 2 });
      };
    },
  );

  const digits = prices.map((p) => {
    const str = p.toFixed(pipSize);
    return Number(str[str.length - 1]);
  });

  const sample = digits.slice(-100);
  const counts = Array<number>(10).fill(0);
  for (const d of sample) {
    if (d >= 0 && d <= 9) counts[d]++;
  }
  const total = sample.length || 1;
  const frequencies = counts.map((c) => Number(((c / total) * 100).toFixed(1)));

  const recent20 = sample.slice(-20);
  const recentCounts = Array<number>(10).fill(0);
  for (const digit of recent20) recentCounts[digit] += 1;
  let coldestDigit = 0;
  let hottestDigit = 0;
  for (let i = 1; i < 10; i++) {
    if (
      counts[i] < counts[coldestDigit] ||
      (counts[i] === counts[coldestDigit] && recentCounts[i] < recentCounts[coldestDigit])
    ) {
      coldestDigit = i;
    }
    if (counts[i] > counts[hottestDigit]) hottestDigit = i;
  }

  const evenCount = counts[0] + counts[2] + counts[4] + counts[6] + counts[8];
  const over1Count = total - counts[0] - counts[1];
  const under8Count = total - counts[8] - counts[9];
  const over2Count = total - counts[0] - counts[1] - counts[2];
  const under7Count = total - counts[7] - counts[8] - counts[9];
  const over3Count = total - counts[0] - counts[1] - counts[2] - counts[3];
  const under6Count = total - counts[6] - counts[7] - counts[8] - counts[9];
  const over5Count = counts[6] + counts[7] + counts[8] + counts[9];
  const under4Count = counts[0] + counts[1] + counts[2] + counts[3];

  const evenPct = Number(((evenCount / total) * 100).toFixed(1));
  const oddPct = Number((100 - evenPct).toFixed(1));
  const over1Pct = Number(((over1Count / total) * 100).toFixed(1));
  const under8Pct = Number(((under8Count / total) * 100).toFixed(1));
  const over2Pct = Number(((over2Count / total) * 100).toFixed(1));
  const under7Pct = Number(((under7Count / total) * 100).toFixed(1));
  const over3Pct = Number(((over3Count / total) * 100).toFixed(1));
  const under6Pct = Number(((under6Count / total) * 100).toFixed(1));
  const over5Pct = Number(((over5Count / total) * 100).toFixed(1));
  const under4Pct = Number(((under4Count / total) * 100).toFixed(1));

  const minimumSampleSize = sessionStartedAt ? 20 : 100;
  const totalFrequencyLimit =
    sample.length >= 100 ? 8 : Math.max(1, Math.floor(sample.length * 0.08));
  const signalReady =
    sample.length >= minimumSampleSize &&
    counts[coldestDigit] <= totalFrequencyLimit &&
    recentCounts[coldestDigit] <= 1;
  const signalReason = sample.length < minimumSampleSize
    ? `Waiting for ${minimumSampleSize} ${sessionStartedAt ? "fresh session ticks" : "ticks"}; received ${sample.length}.`
    : `Digit ${coldestDigit} appeared ${counts[coldestDigit]}/${sample.length} times and ${recentCounts[coldestDigit]}/20 recently.`;
  const label = `Match ${coldestDigit}`;

  return {
    symbol,
    sampleSize: sample.length,
    lastDigits: digits.slice(-15),
    frequencies,
    evenPct,
    oddPct,
    over1Pct,
    under8Pct,
    over5Pct,
    under4Pct,
    coldestDigit,
    hottestDigit,
    aiReason: `Auto-selected ${label} from recent digit counts. This history is not a prediction.`,
    avoidedCount: 0,
    selectedDigit: coldestDigit,
    signalReady,
    signalReason,
    recommendedContract: {
      contractType: "DIGITMATCH",
      barrier: String(coldestDigit),
      label,
      payoutMultiple: "Live quote required",
    },
  };
}

// Read-only quote and connection check. This function never buys a contract.
export async function checkDerivBotHealth(input: {
  mode: DerivAccountMode;
  symbol: VolatilitySymbol;
  stake: number;
}): Promise<{ ok: true; message: string }> {
  const [account, digitInfo] = await Promise.all([
    getPrimaryDerivAccount(input.mode),
    analyzeDerivDigits(input.symbol, "auto"),
  ]);
  if (!digitInfo.signalReady) throw new Error(digitInfo.signalReason);
  const otpUrl = await requestDerivOtpUrl(input.mode, account.accountId);
  const stake = Number(Math.min(500, Math.max(0.35, Number(input.stake) || 1)).toFixed(2));
  const { contractType, barrier, label } = digitInfo.recommendedContract;

  const propMap = await runDerivWsRequests(
    otpUrl,
    [
      {
        proposal: 1,
        amount: stake,
        basis: "stake",
        contract_type: contractType,
        ...(barrier !== undefined ? { barrier } : {}),
        currency: account.currency || "USD",
        underlying_symbol: input.symbol,
        duration: 1,
        duration_unit: "t",
      },
    ],
    5_000,
  );
  const propRes = propMap.get(1);
  if (propRes?.error) {
    throw new Error(
      String((propRes.error as { message?: string }).message ?? "Deriv proposal check failed."),
    );
  }
  const prop = propRes?.proposal as { ask_price?: number; payout?: number } | undefined;
  const payout = Number(prop?.payout ?? 0);
  const netWin = Number((payout - stake).toFixed(2));
  return {
    ok: true,
    message: `Matches check passed · ${input.symbol} · ${label} · $${stake.toFixed(2)} stake · quoted net win $${netWin.toFixed(2)}. No order sent.`,
  };
}

export async function executeDerivDigitTrade(input: {
  mode: DerivAccountMode;
  symbol: VolatilitySymbol;
  strategy: DerivDigitStrategy;
  stake: number;
  digitInfo?: DerivDigitAnalysis;
}): Promise<{
  contractId: string;
  label: string;
  digit: number;
  stake: number;
  payout: number;
  profit: number;
  won: boolean;
  exitSpot: number | null;
  message: string;
}> {
  const [account, digitInfo] = await Promise.all([
    getPrimaryDerivAccount(input.mode),
    input.digitInfo
      ? Promise.resolve(input.digitInfo)
      : analyzeDerivDigits(input.symbol, input.strategy),
  ]);
  if (!digitInfo.signalReady) throw new Error(digitInfo.signalReason);
  if (digitInfo.recommendedContract.contractType !== "DIGITMATCH") {
    throw new Error("The active strategy is Digits Matches only.");
  }
  const otpUrl = await requestDerivOtpUrl(input.mode, account.accountId);
  const stake = Number(Math.min(500, Math.max(0.35, Number(input.stake) || 1)).toFixed(2));
  const { contractType, barrier, label } = digitInfo.recommendedContract;
  let quotedPayout = 0;

  const settled = await new Promise<{
    contractId: string;
    payout: number;
    profit: number;
    won: boolean;
    exitSpot: number | null;
  }>((resolve, reject) => {
    const ws = new WebSocket(otpUrl);
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {
        // ignore
      }
      reject(new Error(`Timed out waiting for 1-tick settlement on ${input.symbol}.`));
    }, 12_000);

    let activeContractId = "";

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          proposal: 1,
          amount: stake,
          basis: "stake",
          contract_type: contractType,
          ...(barrier !== undefined ? { barrier } : {}),
          currency: account.currency || "USD",
          underlying_symbol: input.symbol,
          duration: 1,
          duration_unit: "t",
          req_id: 1,
        }),
      );
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (msg.req_id === 1) {
          if (msg.error) {
            clearTimeout(timer);
            ws.close();
            reject(
              new Error(
                String(
                  (msg.error as { message?: string }).message ??
                    `Deriv rejected ${label} proposal.`,
                ),
              ),
            );
            return;
          }
          const prop = msg.proposal as { id?: string; ask_price?: number; payout?: number } | undefined;
          if (!prop?.id) {
            clearTimeout(timer);
            ws.close();
            reject(new Error("Deriv did not return a digit proposal."));
            return;
          }
          quotedPayout = Number(prop.payout ?? 0);
          ws.send(
            JSON.stringify({
              buy: prop.id,
              price: prop.ask_price ?? stake,
              req_id: 2,
            }),
          );
        } else if (msg.req_id === 2) {
          if (msg.error) {
            clearTimeout(timer);
            ws.close();
            reject(
              new Error(
                String((msg.error as { message?: string }).message ?? "Deriv buy failed."),
              ),
            );
            return;
          }
          const buy = msg.buy as { contract_id?: number } | undefined;
          activeContractId = String(buy?.contract_id ?? "");
          if (!activeContractId) {
            clearTimeout(timer);
            ws.close();
            reject(new Error("Deriv did not return a contract ID."));
            return;
          }
          // Subscribe to instant 1-tick settlement on the exact same WebSocket
          ws.send(
            JSON.stringify({
              proposal_open_contract: 1,
              contract_id: Number(activeContractId),
              subscribe: 1,
              req_id: 3,
            }),
          );
        } else if (msg.msg_type === "proposal_open_contract") {
          const poc = msg.proposal_open_contract as {
            is_sold?: number;
            profit?: number;
            status?: string;
            exit_spot?: number;
          } | undefined;
          if (poc && poc.is_sold === 1) {
            clearTimeout(timer);
            ws.close();
            const profit = Number(Number(poc.profit ?? 0).toFixed(2));
            resolve({
              contractId: activeContractId,
              payout: quotedPayout,
              profit,
              won: poc.status === "won" || profit > 0,
              exitSpot: Number.isFinite(Number(poc.exit_spot)) ? Number(poc.exit_spot) : null,
            });
          }
        }
      } catch (err) {
        clearTimeout(timer);
        ws.close();
        reject(err instanceof Error ? err : new Error("Malformed Deriv digit response."));
      }
    };

    ws.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Could not connect to Deriv WebSocket for 1-tick digit trade."));
    };
  });

  accountListCache.delete(input.mode);

  const sign = settled.profit >= 0 ? "+" : "";
  return {
    contractId: settled.contractId,
    label,
    digit: Number(barrier),
    stake,
    payout: settled.payout,
    profit: settled.profit,
    won: settled.won,
    exitSpot: settled.exitSpot,
    message: `${settled.won ? "WIN" : "LOSS"} · ${input.symbol} ${label} ($${stake.toFixed(2)} stake) -> ${sign}$${settled.profit.toFixed(2)} (settled in 1 tick · #${settled.contractId}).`,
  };
}

export async function closeDerivContract(
  mode: DerivAccountMode,
  contractId: string,
): Promise<{ message: string; soldFor: number }> {
  const numericId = Number(contractId);
  if (!Number.isFinite(numericId)) {
    throw new Error("Invalid Deriv contract ID.");
  }

  const account = await getPrimaryDerivAccount(mode);
  const otpUrl = await requestDerivOtpUrl(mode, account.accountId);
  const resMap = await runDerivWsRequests(
    otpUrl,
    [{ sell: numericId, price: 0 }],
    10_000,
  );
  const sellRes = resMap.get(1);
  if (sellRes?.error) {
    throw new Error(
      String((sellRes.error as { message?: string }).message ?? "Deriv could not close this contract."),
    );
  }

  const sold = sellRes?.sell as { sold_for?: number } | undefined;
  const soldFor = Number(sold?.sold_for ?? 0);
  accountListCache.delete(mode);
  return {
    soldFor,
    message: `Closed Deriv contract #${contractId} for $${soldFor.toFixed(2)}.`,
  };
}
