import { eq } from "drizzle-orm";
import {
  cbMt5BridgesTable,
  db,
  type CbMt5BridgeRow,
  type Mt5HistoryItem,
  type Mt5PositionItem,
} from "@workspace/db";

import {
  evaluateAllInOneStrategies,
  type MultiStrategyAnalysis,
  type OhlcCandle,
} from "./strategy-engine";

export type DemoSymbol = "XAUUSDm" | "BTCUSDm";

export interface LiveQuote {
  symbol: string;
  bid: number;
  ask: number;
  mid: number;
  source: string;
  updatedAt: string;
}

export type StrategyAnalysis = MultiStrategyAnalysis;

const DEFAULT_DEMO_BALANCE = 10_000;
const quoteCache = new Map<DemoSymbol, { quote: LiveQuote; fetchedAt: number }>();
const candleCache = new Map<DemoSymbol, { candles: OhlcCandle[]; fetchedAt: number }>();
const lastTradeAt = new Map<string, number>();

export async function fetchLiveQuote(symbol: DemoSymbol): Promise<LiveQuote> {
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.fetchedAt < 2_500) {
    return cached.quote;
  }

  let quote: LiveQuote | null = null;

  if (symbol === "BTCUSDm") {
    try {
      const res = await fetch("https://api.kraken.com/0/public/Ticker?pair=XBTUSD", {
        signal: AbortSignal.timeout(4_000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          result?: { XXBTZUSD?: { a?: [string]; b?: [string] } };
        };
        const ask = Number(json.result?.XXBTZUSD?.a?.[0]);
        const bid = Number(json.result?.XXBTZUSD?.b?.[0]);
        if (Number.isFinite(ask) && Number.isFinite(bid) && ask > 0 && bid > 0) {
          quote = {
            symbol,
            bid: Number(bid.toFixed(2)),
            ask: Number(ask.toFixed(2)),
            mid: Number(((bid + ask) / 2).toFixed(2)),
            source: "Kraken BTC/USD",
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // fallback below
    }

    if (!quote) {
      try {
        const res = await fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot", {
          signal: AbortSignal.timeout(4_000),
        });
        if (res.ok) {
          const json = (await res.json()) as { data?: { amount?: string } };
          const spot = Number(json.data?.amount);
          if (Number.isFinite(spot) && spot > 0) {
            quote = {
              symbol,
              bid: Number((spot - 1.5).toFixed(2)),
              ask: Number((spot + 1.5).toFixed(2)),
              mid: Number(spot.toFixed(2)),
              source: "Coinbase BTC/USD",
              updatedAt: new Date().toISOString(),
            };
          }
        }
      } catch {
        // fallback to cache
      }
    }
  } else {
    try {
      const res = await fetch("https://api.gold-api.com/price/XAU", {
        signal: AbortSignal.timeout(4_000),
      });
      if (res.ok) {
        const json = (await res.json()) as { price?: number };
        const spot = Number(json.price);
        if (Number.isFinite(spot) && spot > 0) {
          quote = {
            symbol,
            bid: Number((spot - 0.15).toFixed(2)),
            ask: Number((spot + 0.15).toFixed(2)),
            mid: Number(spot.toFixed(2)),
            source: "Live XAU/USD",
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // fallback below
    }

    if (!quote) {
      try {
        const res = await fetch("https://api.kraken.com/0/public/Ticker?pair=PAXGUSD", {
          signal: AbortSignal.timeout(4_000),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            result?: { PAXGUSD?: { a?: [string]; b?: [string] } };
          };
          const ask = Number(json.result?.PAXGUSD?.a?.[0]);
          const bid = Number(json.result?.PAXGUSD?.b?.[0]);
          if (Number.isFinite(ask) && Number.isFinite(bid) && ask > 0 && bid > 0) {
            quote = {
              symbol,
              bid: Number(bid.toFixed(2)),
              ask: Number(ask.toFixed(2)),
              mid: Number(((bid + ask) / 2).toFixed(2)),
              source: "Kraken Gold",
              updatedAt: new Date().toISOString(),
            };
          }
        }
      } catch {
        // fallback to cache
      }
    }
  }

  if (quote) {
    quoteCache.set(symbol, { quote, fetchedAt: Date.now() });
    return quote;
  }
  if (cached) return cached.quote;
  throw new Error(`Could not fetch live market price for ${symbol}.`);
}

async function fetchCandles(symbol: DemoSymbol): Promise<OhlcCandle[]> {
  const cached = candleCache.get(symbol);
  if (cached && Date.now() - cached.fetchedAt < 15_000) {
    return cached.candles;
  }

  const pair = symbol === "BTCUSDm" ? "XBTUSD" : "PAXGUSD";
  try {
    const res = await fetch(
      `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=1`,
      { signal: AbortSignal.timeout(5_000) },
    );
    if (res.ok) {
      const json = (await res.json()) as { result?: Record<string, unknown> };
      const key = Object.keys(json.result ?? {}).find((k) => k !== "last");
      const raw = key ? json.result?.[key] : null;
      if (Array.isArray(raw)) {
        const candles: OhlcCandle[] = raw
          .slice(-60)
          .map((c: unknown) => {
            const arr = Array.isArray(c) ? c : [];
            return {
              open: Number(arr[1]),
              high: Number(arr[2]),
              low: Number(arr[3]),
              close: Number(arr[4]),
            };
          })
          .filter(
            (c) =>
              Number.isFinite(c.open) &&
              Number.isFinite(c.high) &&
              Number.isFinite(c.low) &&
              Number.isFinite(c.close),
          );
        if (candles.length >= 25) {
          candleCache.set(symbol, { candles, fetchedAt: Date.now() });
          return candles;
        }
      }
    }
  } catch {
    // use cached if available
  }

  return cached?.candles ?? [];
}

export async function analyzeMarket(symbol: DemoSymbol): Promise<StrategyAnalysis> {
  const candles = await fetchCandles(symbol);
  return evaluateAllInOneStrategies(symbol, candles);
}

function contractUnits(symbol: string): number {
  return symbol === "XAUUSDm" ? 100 : 1;
}

export function clampLotSize(value: unknown, fallback = 0.02): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.min(50.0, Math.max(0.01, num)).toFixed(2));
}

function calcProfit(pos: Mt5PositionItem, closePrice: number): number {
  const dir = pos.type === "BUY" ? 1 : -1;
  const units = contractUnits(pos.symbol);
  return Number(((closePrice - pos.openPrice) * dir * pos.volume * units).toFixed(2));
}

function createPosition(
  symbol: DemoSymbol,
  type: "BUY" | "SELL",
  quote: LiveQuote,
  lotSize: number,
  atr14: number | null,
): Mt5PositionItem {
  const entry = type === "BUY" ? quote.ask : quote.bid;
  // Wide ATR-based stop-loss (1.8x ATR) + 1:1.7 risk-reward TP (3.0x ATR) so normal spread/noise doesn't whip you out
  const minSl = symbol === "BTCUSDm" ? 180 : 3.5;
  const slDist = Math.max(minSl, atr14 ? atr14 * 1.8 : minSl);
  const tpDist = Number((slDist * 1.7).toFixed(2));

  const sl = Number((type === "BUY" ? entry - slDist : entry + slDist).toFixed(2));
  const tp = Number((type === "BUY" ? entry + tpDist : entry - tpDist).toFixed(2));
  const currentPrice = type === "BUY" ? quote.bid : quote.ask;

  const pos: Mt5PositionItem = {
    ticket: `CB${Date.now().toString().slice(-7)}${Math.floor(Math.random() * 90 + 10)}`,
    symbol,
    type,
    volume: clampLotSize(lotSize),
    openPrice: entry,
    currentPrice,
    sl,
    tp,
    profit: 0,
    openTime: new Date().toISOString(),
  };
  pos.profit = calcProfit(pos, currentPrice);
  return pos;
}

export async function tickDemoAccount(row: CbMt5BridgeRow): Promise<{
  row: CbMt5BridgeRow;
  quotes: Partial<Record<DemoSymbol, LiveQuote>>;
  analysis: StrategyAnalysis;
}> {
  const activeSymbol: DemoSymbol = row.activeSymbol === "BTCUSDm" ? "BTCUSDm" : "XAUUSDm";
  const lotSize = clampLotSize(row.lotSize, 0.02);
  const positions: Mt5PositionItem[] = Array.isArray(row.positionsJson)
    ? row.positionsJson.map((p) => ({ ...p }))
    : [];
  const history: Mt5HistoryItem[] = Array.isArray(row.historyJson)
    ? [...row.historyJson]
    : [];

  let balance =
    typeof row.balance === "number" && Number.isFinite(row.balance)
      ? row.balance
      : DEFAULT_DEMO_BALANCE;
  let wins = row.winsCount ?? 0;
  let losses = row.lossesCount ?? 0;
  let netClosedProfit =
    typeof row.netClosedProfit === "number" && Number.isFinite(row.netClosedProfit)
      ? row.netClosedProfit
      : 0;
  let lastCommandResult = row.lastCommandResult ?? null;

  const symbolsNeeded = new Set<DemoSymbol>([activeSymbol]);
  for (const p of positions) {
    if (p.symbol === "BTCUSDm" || p.symbol === "XAUUSDm") {
      symbolsNeeded.add(p.symbol);
    }
  }

  const quotes: Partial<Record<DemoSymbol, LiveQuote>> = {};
  const [analysis] = await Promise.all([
    analyzeMarket(activeSymbol),
    ...Array.from(symbolsNeeded).map(async (sym) => {
      try {
        quotes[sym] = await fetchLiveQuote(sym);
      } catch {
        // leave undefined if feed temporarily unreachable
      }
    }),
  ]);

  const remaining: Mt5PositionItem[] = [];
  for (const pos of positions) {
    const sym = pos.symbol === "BTCUSDm" ? "BTCUSDm" : "XAUUSDm";
    const quote = quotes[sym];
    if (!quote) {
      remaining.push(pos);
      continue;
    }

    const mark = pos.type === "BUY" ? quote.bid : quote.ask;
    pos.currentPrice = mark;
    pos.profit = calcProfit(pos, mark);

    // $2 break-even lock + progressive trailing stop as profit grows
    if (pos.profit >= 2.0) {
      const units = contractUnits(pos.symbol);
      const lockDollars = pos.profit >= 6.0 ? pos.profit * 0.5 : 0.4;
      const lockOffset = lockDollars / (pos.volume * units);
      const trailedSl =
        pos.type === "BUY"
          ? Number((pos.openPrice + lockOffset).toFixed(2))
          : Number((pos.openPrice - lockOffset).toFixed(2));
      if (pos.type === "BUY" && (pos.sl === null || pos.sl < trailedSl)) {
        pos.sl = trailedSl;
        lastCommandResult = `Profit trail updated on ${pos.symbol} #${pos.ticket} (SL ${trailedSl}).`;
      } else if (pos.type === "SELL" && (pos.sl === null || pos.sl > trailedSl)) {
        pos.sl = trailedSl;
        lastCommandResult = `Profit trail updated on ${pos.symbol} #${pos.ticket} (SL ${trailedSl}).`;
      }
    }

    const hitSl =
      pos.sl !== null && (pos.type === "BUY" ? mark <= pos.sl : mark >= pos.sl);
    const hitTp =
      pos.tp !== null && (pos.type === "BUY" ? mark >= pos.tp : mark <= pos.tp);
    const sharpReversal =
      pos.symbol === activeSymbol &&
      ((pos.type === "BUY" && analysis.bias === "SELL") ||
        (pos.type === "SELL" && analysis.bias === "BUY"));

    if (hitSl || hitTp || sharpReversal) {
      balance = Number((balance + pos.profit).toFixed(2));
      netClosedProfit = Number((netClosedProfit + pos.profit).toFixed(2));
      if (pos.profit >= 0) wins++;
      else losses++;
      history.unshift({
        ticket: pos.ticket,
        symbol: pos.symbol,
        type: pos.type,
        volume: pos.volume,
        profit: pos.profit,
        closeTime: new Date().toISOString(),
      });
      if (history.length > 50) history.length = 50;
      const reason = hitTp
        ? "Take Profit"
        : sharpReversal
          ? "Reversal Exit"
          : pos.profit >= 0
            ? "Trailing Profit"
            : "Stop Loss";
      lastCommandResult = `${reason} closed ${pos.type} ${pos.volume.toFixed(2)} ${pos.symbol} (${pos.profit >= 0 ? "+" : ""}$${pos.profit.toFixed(2)}).`;
      lastTradeAt.set(row.userId, Date.now());
    } else {
      remaining.push(pos);
    }
  }

  // Only auto-open when Bot is Running AND EMA/RSI confluence >= 75% (never random coin flips)
  const activeQuote = quotes[activeSymbol];
  const hasActivePos = remaining.some((p) => p.symbol === activeSymbol);
  const cooldownMs = 60_000;
  const lastAt = lastTradeAt.get(row.userId) ?? 0;

  if (
    row.botRunning &&
    activeQuote &&
    !hasActivePos &&
    analysis.bias !== "WAIT" &&
    Date.now() - lastAt >= cooldownMs
  ) {
    const opened = createPosition(
      activeSymbol,
      analysis.bias,
      activeQuote,
      lotSize,
      analysis.atr14,
    );
    remaining.unshift(opened);
    lastTradeAt.set(row.userId, Date.now());
    lastCommandResult = `CB Bot opened ${analysis.bias} ${opened.volume.toFixed(2)} ${activeSymbol} @ ${opened.openPrice.toFixed(2)} (${analysis.confluence}% confluence).`;
  }

  const floatingProfit = Number(
    remaining.reduce((sum, p) => sum + p.profit, 0).toFixed(2),
  );
  const equity = Number((balance + floatingProfit).toFixed(2));
  const usedMargin = Number(
    remaining
      .reduce((sum, p) => sum + (p.openPrice * p.volume * contractUnits(p.symbol)) / 200, 0)
      .toFixed(2),
  );
  const freeMargin = Number(Math.max(0, equity - usedMargin).toFixed(2));

  const now = new Date();
  const [updated] = await db
    .update(cbMt5BridgesTable)
    .set({
      currency: "USD",
      balance,
      equity,
      freeMargin,
      usedMargin,
      floatingProfit,
      positionsJson: remaining,
      historyJson: history,
      winsCount: wins,
      lossesCount: losses,
      netClosedProfit,
      lastCommandResult,
      updatedAt: now,
    })
    .where(eq(cbMt5BridgesTable.userId, row.userId))
    .returning();

  return { row: updated ?? row, quotes, analysis };
}

export async function openDemoTestTrade(
  row: CbMt5BridgeRow,
  symbol: DemoSymbol,
): Promise<{ message: string; row: CbMt5BridgeRow }> {
  const [quote, analysis] = await Promise.all([
    fetchLiveQuote(symbol),
    analyzeMarket(symbol),
  ]);
  const lotSize = clampLotSize(row.lotSize, 0.02);
  const dir: "BUY" | "SELL" =
    analysis.bias !== "WAIT"
      ? analysis.bias
      : analysis.ema9 !== null && analysis.ema21 !== null && analysis.ema9 < analysis.ema21
        ? "SELL"
        : "BUY";
  const pos = createPosition(symbol, dir, quote, lotSize, analysis.atr14);

  const positions: Mt5PositionItem[] = Array.isArray(row.positionsJson)
    ? [pos, ...row.positionsJson]
    : [pos];
  const balance =
    typeof row.balance === "number" && Number.isFinite(row.balance)
      ? row.balance
      : DEFAULT_DEMO_BALANCE;
  const floatingProfit = Number(
    positions.reduce((sum, p) => sum + p.profit, 0).toFixed(2),
  );
  const equity = Number((balance + floatingProfit).toFixed(2));
  const message = `Opened ${dir} ${pos.volume.toFixed(2)} ${symbol} @ ${pos.openPrice.toFixed(2)} (SL ${pos.sl}, TP ${pos.tp}).`;

  lastTradeAt.set(row.userId, Date.now());
  const [updated] = await db
    .update(cbMt5BridgesTable)
    .set({
      currency: "USD",
      balance,
      equity,
      floatingProfit,
      positionsJson: positions,
      lastCommandResult: message,
      updatedAt: new Date(),
    })
    .where(eq(cbMt5BridgesTable.userId, row.userId))
    .returning();

  return { message, row: updated ?? row };
}

export async function closeDemoPosition(
  row: CbMt5BridgeRow,
  ticket: string,
): Promise<{ message: string; row: CbMt5BridgeRow }> {
  const positions: Mt5PositionItem[] = Array.isArray(row.positionsJson)
    ? [...row.positionsJson]
    : [];
  const idx = positions.findIndex((p) => p.ticket === ticket);
  if (idx === -1) {
    throw new Error("Position not found or already closed.");
  }

  const target = positions[idx];
  const sym: DemoSymbol = target.symbol === "BTCUSDm" ? "BTCUSDm" : "XAUUSDm";
  let closePrice = target.currentPrice;
  try {
    const quote = await fetchLiveQuote(sym);
    closePrice = target.type === "BUY" ? quote.bid : quote.ask;
  } catch {
    // use last known currentPrice
  }

  const profit = calcProfit(target, closePrice);
  positions.splice(idx, 1);

  const history: Mt5HistoryItem[] = Array.isArray(row.historyJson)
    ? [...row.historyJson]
    : [];
  history.unshift({
    ticket: target.ticket,
    symbol: target.symbol,
    type: target.type,
    volume: target.volume,
    profit,
    closeTime: new Date().toISOString(),
  });
  if (history.length > 50) history.length = 50;

  const balance = Number(
    ((typeof row.balance === "number" ? row.balance : DEFAULT_DEMO_BALANCE) + profit).toFixed(2),
  );
  const netClosedProfit = Number(((row.netClosedProfit ?? 0) + profit).toFixed(2));
  const wins = (row.winsCount ?? 0) + (profit >= 0 ? 1 : 0);
  const losses = (row.lossesCount ?? 0) + (profit < 0 ? 1 : 0);
  const floatingProfit = Number(
    positions.reduce((sum, p) => sum + p.profit, 0).toFixed(2),
  );
  const equity = Number((balance + floatingProfit).toFixed(2));
  const message = `Closed ${target.type} ${target.volume.toFixed(2)} ${target.symbol} @ ${closePrice.toFixed(2)} (${profit >= 0 ? "+" : ""}$${profit.toFixed(2)}).`;

  lastTradeAt.set(row.userId, Date.now());
  const [updated] = await db
    .update(cbMt5BridgesTable)
    .set({
      balance,
      equity,
      floatingProfit,
      positionsJson: positions,
      historyJson: history,
      winsCount: wins,
      lossesCount: losses,
      netClosedProfit,
      lastCommandResult: message,
      updatedAt: new Date(),
    })
    .where(eq(cbMt5BridgesTable.userId, row.userId))
    .returning();

  return { message, row: updated ?? row };
}
