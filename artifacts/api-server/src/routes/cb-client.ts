import { createHash, randomBytes } from "node:crypto";
import { clerkClient } from "@clerk/express";
import { eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod";
import { logger } from "../lib/logger";
import {
  cbMt5BridgesTable,
  db,
  type CbBotSessionRecord,
  type CbDigitTradeRecord,
  type CbMt5BridgeRow,
  type Mt5HistoryItem,
  type Mt5PositionItem,
} from "@workspace/db";
import { getSignedInUserId } from "../lib/cb-auth";
import {
  decryptMt5Connection,
  encryptMt5Connection,
  type EncryptedPayload,
} from "../lib/credential-vault";
import {
  analyzeMarket,
  clampLotSize,
  closeDemoPosition,
  fetchLiveQuote,
  tickDemoAccount,
  type DemoSymbol,
  type LiveQuote,
  type StrategyAnalysis,
} from "../lib/cb-demo-engine";
import {
  analyzeDerivDigits,
  checkDerivBotHealth,
  clampStake,
  clampTakeProfit,
  clearContractPeakProfit,
  closeDerivContract,
  executeDerivDigitTrade,
  getDerivBotContracts,
  getDerivStatusSummary,
  isVolatilitySymbol,
  readDerivSnapshot,
  registerDerivBotContract,
  restoreDerivBotContracts,
  type DerivAccountMode,
  type DerivDigitAnalysis,
  type DerivDigitStrategy,
  type TradingSymbol,
} from "../lib/deriv";
import {
  connectMt5Account,
  deleteMt5Account,
  MetaApiError,
  readMt5FullSnapshot,
} from "../lib/metaapi";

const router: IRouter = Router();

const ALL_SYMBOLS = [
  "XAUUSDm",
  "BTCUSDm",
  "R_10",
  "R_25",
  "R_50",
  "R_75",
  "R_100",
  "1HZ15V",
  "1HZ100V",
] as const;
const DIGIT_MATCH_STRATEGY_VERSION = "digits_matches_v1";
const DIGIT_MATCH_SYMBOLS = new Set(["R_100", "R_75", "1HZ15V"]);

const clientConnectSchema = z.object({
  accountId: z.string().trim().regex(/^[0-9]{1,20}$/),
  password: z.string().min(1).max(128),
  server: z.string().trim().min(2).max(128),
  marketMode: z.enum(["synthetics", "metals_crypto"]).optional(),
  activeSymbol: z.enum(ALL_SYMBOLS).optional(),
  lotSize: z.number().min(0.01).max(50).optional(),
  stakeAmount: z.number().min(0.35).max(1000).optional(),
  takeProfitUsd: z.number().min(1).max(5000).optional(),
});

const botControlSchema = z.object({
  running: z.boolean().optional(),
  marketMode: z.enum(["synthetics", "metals_crypto"]).optional(),
  derivTradeType: z.literal("digits").optional(),
  digitStrategy: z.literal("auto").optional(),
  stakeMode: z.enum(["manual", "auto"]).optional(),
  activeSymbol: z.enum(ALL_SYMBOLS).optional(),
  lotSize: z.number().min(0.01).max(50).optional(),
  stakeAmount: z.number().min(0.35).max(1000).optional(),
  takeProfitUsd: z.number().min(1).max(5000).optional(),
  maxLossUsd: z.number().min(1).max(5000).optional(),
  maxTradesPerSession: z.number().int().refine((value) => value === 20 || value === 100).optional(),
});

export type BotSessionRecord = CbBotSessionRecord;

const sessionsByUser = new Map<string, BotSessionRecord>();
const sessionHistoryByUser = new Map<string, BotSessionRecord[]>();

function newBotSessionId() {
  return `CB-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function archiveCompletedSession(userId: string, sess: BotSessionRecord) {
  const list = sessionHistoryByUser.get(userId) ?? [];
  if (!list.some((s) => s.sessionId === sess.sessionId)) {
    list.unshift({ ...sess, tradeHistory: [...(sess.tradeHistory ?? [])] });
  }
  const bounded = list.slice(0, 50);
  sessionHistoryByUser.set(userId, bounded);
  return bounded;
}

const cooldownUntilByUser = new Map<string, number>();
const consecutiveLossesByUser = new Map<string, number>();
const lastGoodDerivStateByUser = new Map<string, Record<string, unknown>>();

function computeAutoStake(balance: number): number | null {
  if (!Number.isFinite(balance) || balance < 50) return null;
  return Number(Math.min(50, Math.max(0.35, balance * 0.01)).toFixed(2));
}

function getDerivPrefs(row: CbMt5BridgeRow | undefined) {
  return {
    tradeType: "digits" as const,
    digitStrategy: "auto" as DerivDigitStrategy,
    stakeMode: row?.stakeMode === "auto" ? ("auto" as const) : ("manual" as const),
  };
}

function normalizeDigitMatchSymbol(symbol: string | null | undefined) {
  return symbol && DIGIT_MATCH_SYMBOLS.has(symbol) ? (symbol as "R_100" | "R_75" | "1HZ15V") : "R_100";
}

function strategyDisplayName(symbol: string): string {
  return `Coyn Booster · ${symbol} Digit Matches`;
}

function toDigitTradeHistory(records: CbDigitTradeRecord[]): Mt5HistoryItem[] {
  return [...records]
    .sort((a, b) => new Date(b.closeTime).getTime() - new Date(a.closeTime).getTime())
    .slice(0, 200)
    .map((trade) => ({
      ticket: trade.contractId,
      symbol: `${trade.symbol} · Match ${trade.digit}`,
      type: "BUY",
      volume: trade.stake,
      openPrice: 0,
      closePrice: 0,
      profit: trade.profit,
      closeTime: trade.closeTime,
    }));
}

function syncDigitSession(
  session: BotSessionRecord,
  balance: number,
  takeProfitUsd: number,
  maxLossUsd: number,
  maxTrades: number,
): string | null {
  const sessionTrades = session.tradeHistory ?? [];
  session.tradeHistory = sessionTrades;
  session.trades = sessionTrades.length;
  session.wins = sessionTrades.filter((trade) => trade.won).length;
  session.losses = sessionTrades.filter((trade) => !trade.won).length;
  session.netPnl = Number(sessionTrades.reduce((total, trade) => total + trade.profit, 0).toFixed(2));
  session.peakPnl = Math.max(session.peakPnl, session.netPnl);
  session.endBalance = balance;

  if (session.netPnl >= takeProfitUsd) return "target";
  if (session.netPnl <= -maxLossUsd) return "stop";
  if (session.trades >= maxTrades) return "runs";
  return null;
}

function backfillSessionTradeHistory(
  session: BotSessionRecord,
  trades: CbDigitTradeRecord[],
): BotSessionRecord {
  if (Array.isArray(session.tradeHistory)) return session;
  const startedAt = new Date(session.startedAt).getTime();
  const endedAt = session.endedAt ? new Date(session.endedAt).getTime() : Number.POSITIVE_INFINITY;
  const tradeHistory = Number.isFinite(startedAt)
    ? trades.filter((trade) => {
        const closeTime = new Date(trade.closeTime).getTime();
        return (
          Number.isFinite(closeTime) &&
          closeTime >= startedAt &&
          closeTime <= endedAt &&
          (!trade.sessionId || trade.sessionId === session.sessionId)
        );
      })
    : [];
  const preserved = [...tradeHistory].sort(
    (a, b) => new Date(a.closeTime).getTime() - new Date(b.closeTime).getTime(),
  );
  const wins = preserved.filter((trade) => trade.won).length;
  const losses = preserved.length - wins;
  const netPnl = Number(preserved.reduce((total, trade) => total + trade.profit, 0).toFixed(2));
  let cumulativePnl = 0;
  let peakPnl = 0;
  for (const trade of preserved) {
    cumulativePnl += trade.profit;
    peakPnl = Math.max(peakPnl, cumulativePnl);
  }
  const preserveLegacyStats = session.trades > 0 && preserved.length === 0;
  return {
    ...session,
    tradeHistory: preserved,
    ...(preserveLegacyStats
      ? {}
      : {
          trades: preserved.length,
          wins,
          losses,
          netPnl,
          peakPnl,
        }),
  };
}

type ClerkUserMeta = {
  privateMetadata: Record<string, unknown> & {
    cbMt5Encrypted?: EncryptedPayload;
  };
};

type BridgeMode = "deriv-demo" | "deriv-real" | "metaapi" | "vps-worker" | "live-demo" | "bridge-pending";

const lastDerivAutoTradeAt = new Map<string, number>();
const stateBuildsByUser = new Map<string, ReturnType<typeof buildUnifiedStateOnce>>();
let cbBotWorkerTimer: NodeJS.Timeout | null = null;
let cbBotWorkerTickRunning = false;

function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function normalizeSymbol(raw: string | null | undefined, mode: "synthetics" | "metals_crypto"): TradingSymbol {
  if (mode === "synthetics") {
    return raw && isVolatilitySymbol(raw) ? raw : "R_100";
  }
  return raw === "BTCUSDm" ? "BTCUSDm" : "XAUUSDm";
}

function emptyState() {
  return {
    connected: false,
    bridgeMode: "bridge-pending" as BridgeMode,
    bridgeLive: false,
    bridgeNotice: null as string | null,
    liveQuote: null as LiveQuote | null,
    analysis: null as StrategyAnalysis | null,
    deriv: getDerivStatusSummary(),
    accountNumber: null as string | null,
    accountIdLastFour: null as string | null,
    server: null as string | null,
    isDemo: null as boolean | null,
    botRunning: false,
    realTradingAllowed: false,
    derivTradeType: "digits" as const,
    digitStrategy: "auto" as const,
    digitAnalysis: null as DerivDigitAnalysis | null,
    session: null as BotSessionRecord | null,
    sessionHistory: [] as BotSessionRecord[],
    openContractsBlocked: 0,
    marketMode: "synthetics" as "synthetics" | "metals_crypto",
    activeSymbol: "R_100" as TradingSymbol,
    lotSize: 0.02,
    stakeAmount: 2.8,
    takeProfitUsd: 100.0,
    maxLossUsd: 50.0,
    maxTradesPerSession: 100,
    currency: null as string | null,
    balance: null as number | null,
    equity: null as number | null,
    freeMargin: null as number | null,
    usedMargin: null as number | null,
    floatingProfit: null as number | null,
    positions: [] as Mt5PositionItem[],
    history: [] as Mt5HistoryItem[],
    stats: {
      wins: 0,
      losses: 0,
      winRate: null as number | null,
      netClosedProfit: 0,
    },
    lastCommandResult: null as string | null,
  };
}

function stateFromBridgeRow(
  row: CbMt5BridgeRow,
  bridgeMode: BridgeMode,
  bridgeLive: boolean,
  bridgeNotice: string | null,
  liveQuote: LiveQuote | null = null,
  analysis: StrategyAnalysis | null = null,
) {
  const isDigitBot = row.strategyVersion === DIGIT_MATCH_STRATEGY_VERSION;
  const session = row.activeSessionJson ?? null;
  const sessionTrades = isDigitBot ? session?.tradeHistory ?? [] : [];
  const wins = isDigitBot ? session?.wins ?? 0 : row.winsCount;
  const losses = isDigitBot ? session?.losses ?? 0 : row.lossesCount;
  const netClosedProfit = isDigitBot ? session?.netPnl ?? 0 : row.netClosedProfit;
  const totalTrades = wins + losses;
  const winRate =
    totalTrades > 0 ? Number(((wins / totalTrades) * 100).toFixed(1)) : null;

  const marketMode: "synthetics" | "metals_crypto" =
    row.marketMode === "metals_crypto" ? "metals_crypto" : "synthetics";
  const activeSymbol = normalizeSymbol(row.activeSymbol, marketMode);

  return {
    connected: true,
    bridgeMode,
    bridgeLive,
    bridgeNotice,
    liveQuote,
    analysis,
    deriv: getDerivStatusSummary(),
    accountNumber: row.accountNumber,
    accountIdLastFour: row.accountNumber.slice(-4),
    server: row.server,
    isDemo: row.isDemo,
    botRunning: row.botRunning,
    realTradingAllowed: false,
    derivTradeType: "digits" as const,
    digitStrategy: "auto" as const,
    digitAnalysis: null as DerivDigitAnalysis | null,
    session,
    sessionHistory: isDigitBot ? row.sessionHistoryJson ?? [] : [],
    openContractsBlocked: 0,
    marketMode,
    activeSymbol,
    lotSize: clampLotSize(row.lotSize, 0.02),
    stakeAmount: Number(Math.min(500, Math.max(0.35, row.stakeAmount ?? 2.8)).toFixed(2)),
    takeProfitUsd: clampTakeProfit(row.takeProfitUsd, 100.0),
    maxLossUsd: Math.min(5000, Math.max(1, row.maxLossUsd ?? 50)),
    maxTradesPerSession: row.maxTradesPerSession === 20 ? 20 : 100,
    currency: row.currency,
    balance: row.balance,
    equity: isDigitBot ? row.balance : row.equity,
    freeMargin: isDigitBot ? row.balance : row.freeMargin,
    usedMargin: isDigitBot ? 0 : row.usedMargin,
    floatingProfit: isDigitBot ? 0 : row.floatingProfit,
    positions: isDigitBot ? [] : Array.isArray(row.positionsJson) ? row.positionsJson : [],
    history: isDigitBot
      ? toDigitTradeHistory(sessionTrades)
      : Array.isArray(row.historyJson)
        ? row.historyJson
        : [],
    stats: {
      wins,
      losses,
      winRate,
      netClosedProfit,
    },
    lastCommandResult: row.lastCommandResult,
  };
}

async function buildUnifiedStateOnce(userId: string, workerTick = false) {
  let [row] = await db
    .select()
    .from(cbMt5BridgesTable)
    .where(eq(cbMt5BridgesTable.userId, userId))
    .limit(1);

  if (row?.server.startsWith("Deriv-") && row.strategyVersion !== DIGIT_MATCH_STRATEGY_VERSION) {
    const legacySession = row.activeSessionJson;
    const previousHistory = row.sessionHistoryJson ?? [];
    const migratedHistory =
      legacySession?.status === "active" && legacySession.trades > 0
        ? [
            { ...legacySession, status: "completed" as const, endedAt: new Date().toISOString() },
            ...previousHistory,
          ].slice(0, 50)
        : previousHistory;
    await db
      .update(cbMt5BridgesTable)
      .set({
        botRunning: false,
        strategyVersion: DIGIT_MATCH_STRATEGY_VERSION,
        marketMode: "synthetics",
        activeSymbol: "R_100",
        stakeAmount: 2.8,
        stakeMode: "manual",
        takeProfitUsd: 100,
        maxLossUsd: 50,
        maxTradesPerSession: 100,
        activeSessionJson: null,
        sessionHistoryJson: migratedHistory,
        lastCommandResult:
          "The previous multiplier strategy is paused. Digit Matches is now selected; review the flat-stake limits before starting.",
        updatedAt: new Date(),
      })
      .where(eq(cbMt5BridgesTable.userId, userId));
    [row] = await db
      .select()
      .from(cbMt5BridgesTable)
      .where(eq(cbMt5BridgesTable.userId, userId))
      .limit(1);
    sessionsByUser.delete(userId);
    sessionHistoryByUser.set(userId, migratedHistory);
  }

  if (row?.strategyVersion === DIGIT_MATCH_STRATEGY_VERSION) {
    const digitTrades = Array.isArray(row.digitTradesJson) ? row.digitTradesJson : [];
    const previousHistory = row.sessionHistoryJson ?? [];
    const sessionHistory = previousHistory.map((session) =>
      backfillSessionTradeHistory(session, digitTrades),
    );
    const activeSession = row.activeSessionJson
      ? backfillSessionTradeHistory(row.activeSessionJson, digitTrades)
      : null;
    const needsBackfill =
      previousHistory.some((session) => !Array.isArray(session.tradeHistory)) ||
      Boolean(row.activeSessionJson && !Array.isArray(row.activeSessionJson.tradeHistory));
    if (needsBackfill) {
      await db
        .update(cbMt5BridgesTable)
        .set({ activeSessionJson: activeSession, sessionHistoryJson: sessionHistory, updatedAt: new Date() })
        .where(eq(cbMt5BridgesTable.userId, userId));
      row = { ...row, activeSessionJson: activeSession, sessionHistoryJson: sessionHistory };
      sessionHistoryByUser.set(userId, sessionHistory);
      if (activeSession) sessionsByUser.set(userId, activeSession);
    }
  }

  if (row) {
    restoreDerivBotContracts(userId, row.botContractIds ?? []);
    if (!sessionsByUser.has(userId) && row.activeSessionJson) {
      sessionsByUser.set(userId, row.activeSessionJson);
    }
    if (!sessionHistoryByUser.has(userId)) {
      sessionHistoryByUser.set(userId, row.sessionHistoryJson ?? []);
    }
  }

  // 0. Deriv Digit Matches engine. The old multiplier entry path is no longer active.
  const derivSummary = getDerivStatusSummary();
  const desiredDerivMode: DerivAccountMode = row?.isDemo === false ? "real" : "demo";
  if (row?.server.startsWith("Deriv-") && desiredDerivMode === "real" && row.botRunning) {
    const lockedSession = sessionsByUser.get(userId) ?? row.activeSessionJson ?? null;
    if (lockedSession?.status === "active") {
      lockedSession.status = "completed";
      lockedSession.endedAt = new Date().toISOString();
      sessionsByUser.set(userId, lockedSession);
      archiveCompletedSession(userId, lockedSession);
    }
    const sessionHistory = sessionHistoryByUser.get(userId) ?? row.sessionHistoryJson ?? [];
    const lastCommandResult = "Real order entry is disabled during strategy validation. The bot was stopped.";
    await db
      .update(cbMt5BridgesTable)
      .set({
        botRunning: false,
        activeSessionJson: lockedSession,
        sessionHistoryJson: sessionHistory,
        lastCommandResult,
        updatedAt: new Date(),
      })
      .where(eq(cbMt5BridgesTable.userId, userId));
    row = {
      ...row,
      botRunning: false,
      activeSessionJson: lockedSession,
      sessionHistoryJson: sessionHistory,
      lastCommandResult,
    };
    lastGoodDerivStateByUser.delete(userId);
  }
  const selectedDerivReady =
    desiredDerivMode === "real" ? derivSummary.realReady : derivSummary.demoReady;

  if (row?.server.startsWith("Deriv-") && !selectedDerivReady) {
    const state = stateFromBridgeRow(
      row,
      "bridge-pending",
      false,
      `Deriv ${desiredDerivMode} account connection is not configured. The bot will not switch accounts automatically.`,
    );
    return {
      ...state,
      backgroundWorkerEnabled: false,
      workerHeartbeatAt: row.lastHeartbeatAt?.toISOString() ?? null,
    };
  }

  if (
    (desiredDerivMode === "demo" && derivSummary.demoReady) ||
    (desiredDerivMode === "real" && derivSummary.realReady)
  ) {
    try {
      const prefs = getDerivPrefs(row);
      let botRunning = row?.botRunning ?? false;
      const botContracts = getDerivBotContracts(userId);
      const volSym = normalizeDigitMatchSymbol(row?.activeSymbol);
      const existingSession = sessionsByUser.get(userId) ?? row?.activeSessionJson ?? null;
      const existingSessionStart =
        botRunning &&
        desiredDerivMode === "demo" &&
        existingSession?.status === "active"
          ? existingSession.startedAt
          : undefined;
      const [snapshot, initialDigitAnalysis] = await Promise.all([
        readDerivSnapshot(desiredDerivMode, botContracts),
        analyzeDerivDigits(volSym, "auto", existingSessionStart),
      ]);

      const rawManualStake = Number(row?.stakeAmount ?? 2.8);
      const manualStake = Number(
        Math.min(500, Math.max(0.35, Number.isFinite(rawManualStake) ? rawManualStake : 2.8)).toFixed(2),
      );
      const autoStake = prefs.stakeMode === "auto" ? computeAutoStake(snapshot.balance) : null;
      const configuredStakeAmount = prefs.stakeMode === "auto" ? (autoStake ?? 0) : manualStake;
      const takeProfitUsd = Number(Math.min(5000, Math.max(1, row?.takeProfitUsd ?? 100)).toFixed(2));
      const maxLossStopUsd = Number(Math.min(5000, Math.max(1, row?.maxLossUsd ?? 50)).toFixed(2));
      const maxTradesPerSession = row?.maxTradesPerSession === 20 ? 20 : 100;
      let digitTrades: CbDigitTradeRecord[] = Array.isArray(row?.digitTradesJson)
        ? [...row.digitTradesJson]
        : [];

      let lastCommandResult = row?.lastCommandResult ?? null;
      if (desiredDerivMode === "real" && botRunning) {
        botRunning = false;
        const realSession = sessionsByUser.get(userId) ?? row?.activeSessionJson ?? null;
        if (realSession?.status === "active") {
          realSession.status = "completed";
          realSession.endedAt = new Date().toISOString();
          sessionsByUser.set(userId, realSession);
          archiveCompletedSession(userId, realSession);
        }
        lastCommandResult = "Real order entry is disabled during strategy validation. The bot was stopped.";
        if (row) {
          await db
            .update(cbMt5BridgesTable)
            .set({
              botRunning: false,
              activeSessionJson: realSession,
              sessionHistoryJson: sessionHistoryByUser.get(userId) ?? [],
              lastCommandResult,
              updatedAt: new Date(),
            })
            .where(eq(cbMt5BridgesTable.userId, userId));
        }
      }
      let activeSession = sessionsByUser.get(userId) ?? row?.activeSessionJson ?? null;
      if (botRunning && (!activeSession || activeSession.status !== "active")) {
        activeSession = {
          sessionId: newBotSessionId(),
          botName: "Coyn Booster",
          status: "active",
          accountId: snapshot.accountId,
          accountMode: desiredDerivMode,
          symbol: volSym,
          strategyLabel: strategyDisplayName(volSym),
          startedAt: new Date().toISOString(),
          endedAt: null,
          startBalance: snapshot.balance,
          endBalance: snapshot.balance,
          trades: 0,
          wins: 0,
          losses: 0,
          netPnl: 0,
          peakPnl: 0,
          stakeAmount: configuredStakeAmount,
          tradeHistory: [],
        };
        sessionsByUser.set(userId, activeSession);
      }
      if (activeSession?.status === "active" && !Number.isFinite(activeSession.stakeAmount)) {
        activeSession.stakeAmount =
          prefs.stakeMode === "auto"
            ? (computeAutoStake(activeSession.startBalance) ?? 0)
            : manualStake;
      }
      const stakeAmount =
        activeSession?.status === "active"
          ? (activeSession.stakeAmount ?? configuredStakeAmount)
          : configuredStakeAmount;
      let digitAnalysis = initialDigitAnalysis;
      if (
        botRunning &&
        desiredDerivMode === "demo" &&
        activeSession?.status === "active" &&
        !existingSessionStart
      ) {
        digitAnalysis = await analyzeDerivDigits(volSym, "auto", activeSession.startedAt);
      }
      if (desiredDerivMode === "demo" && prefs.stakeMode === "auto" && autoStake === null) {
        lastCommandResult =
          "Auto stake is paused: the Deriv balance must be at least $50. The stake is fixed for each session.";
      }
      let finalSnapshot = snapshot;

      // Session limits are in USD and trade count; stake stays flat for every attempt.
      if (activeSession && activeSession.status === "active") {
        const stopReason = syncDigitSession(
          activeSession,
          finalSnapshot.balance,
          takeProfitUsd,
          maxLossStopUsd,
          maxTradesPerSession,
        );
        if (stopReason) {
          activeSession.status = "completed";
          activeSession.endedAt = new Date().toISOString();
          archiveCompletedSession(userId, activeSession);
          botRunning = false;
          lastCommandResult =
            stopReason === "target"
              ? `Session target reached (+$${activeSession.netPnl.toFixed(2)}). Session saved.`
              : stopReason === "stop"
                ? `Session loss limit reached (-$${Math.abs(activeSession.netPnl).toFixed(2)}). Bot stopped.`
                : `Run limit reached (${maxTradesPerSession} trades). Session saved.`;
          if (row) {
            await db
              .update(cbMt5BridgesTable)
              .set({
                botRunning: false,
                activeSessionJson: activeSession,
                sessionHistoryJson: sessionHistoryByUser.get(userId) ?? [],
                lastCommandResult,
                updatedAt: new Date(),
              })
              .where(eq(cbMt5BridgesTable.userId, userId));
          }
        }
        sessionsByUser.set(userId, activeSession);
      }

      if (botRunning && activeSession?.status === "active") {
        try {
          if (finalSnapshot.balance < 50) {
            lastCommandResult = "Bot paused: the configured minimum Deriv account balance is $50.";
            botRunning = false;
          } else if (stakeAmount > finalSnapshot.balance) {
            lastCommandResult = "Bot paused: the selected flat stake is higher than the available balance.";
            botRunning = false;
          } else if (finalSnapshot.openContractCount > 0) {
            lastCommandResult = "Waiting for existing open contracts to settle before starting a Matches run.";
          } else if (!digitAnalysis.signalReady) {
            lastCommandResult = `Waiting for the digit filter: ${digitAnalysis.signalReason}`;
          } else if (Date.now() - (lastDerivAutoTradeAt.get(userId) ?? 0) >= 5_000) {
            lastDerivAutoTradeAt.set(userId, Date.now());
            const opened = await executeDerivDigitTrade({
              mode: desiredDerivMode,
              symbol: volSym,
              strategy: "auto",
              stake: stakeAmount,
              digitInfo: digitAnalysis,
            });
            const record: CbDigitTradeRecord = {
              contractId: opened.contractId,
              sessionId: activeSession.sessionId,
              symbol: volSym,
              digit: opened.digit,
              stake: opened.stake,
              payout: opened.payout,
              profit: opened.profit,
              won: opened.won,
              closeTime: new Date().toISOString(),
            };
            if (!digitTrades.some((trade) => trade.contractId === record.contractId)) {
              digitTrades = [...digitTrades, record].slice(-2_000);
              activeSession.tradeHistory = [
                ...(activeSession.tradeHistory ?? []),
                record,
              ].slice(-100);
            }
            registerDerivBotContract(userId, opened.contractId);
            finalSnapshot = await readDerivSnapshot(
              desiredDerivMode,
              getDerivBotContracts(userId),
            );
            lastCommandResult = opened.message;

            const stopReason = syncDigitSession(
              activeSession,
              finalSnapshot.balance,
              takeProfitUsd,
              maxLossStopUsd,
              maxTradesPerSession,
            );
            if (stopReason) {
              activeSession.status = "completed";
              activeSession.endedAt = new Date().toISOString();
              archiveCompletedSession(userId, activeSession);
              sessionsByUser.set(userId, activeSession);
              botRunning = false;
              lastCommandResult =
                stopReason === "target"
                  ? `Session target reached (+$${activeSession.netPnl.toFixed(2)}). Bot stopped and session saved.`
                  : stopReason === "stop"
                    ? `Session loss limit reached (-$${Math.abs(activeSession.netPnl).toFixed(2)}). Bot stopped.`
                    : `Run limit reached (${maxTradesPerSession} trades). Session saved.`;
            }
          }
          if (
            !botRunning &&
            activeSession.status === "active" &&
            (finalSnapshot.balance < 50 || stakeAmount > finalSnapshot.balance)
          ) {
            activeSession.status = "completed";
            activeSession.endedAt = new Date().toISOString();
            archiveCompletedSession(userId, activeSession);
            sessionsByUser.set(userId, activeSession);
          }
        } catch (err) {
          lastCommandResult =
            err instanceof Error ? err.message : "Deriv could not open the Digits Matches contract.";
        }
      }

      if (!row) {
        await db
          .insert(cbMt5BridgesTable)
          .values({
            userId,
            accountNumber: finalSnapshot.accountId,
            server: desiredDerivMode === "real" ? "Deriv-Real" : "Deriv-Demo",
            bridgeTokenHash: hashToken(`deriv_${randomBytes(16).toString("hex")}`),
            botRunning: false,
            strategyVersion: DIGIT_MATCH_STRATEGY_VERSION,
            marketMode: "synthetics",
            activeSymbol: "R_100",
            lotSize: 0.02,
            stakeAmount: 2.8,
            stakeMode: "manual",
            takeProfitUsd: 100,
            maxLossUsd: 50,
            maxTradesPerSession: 100,
            isDemo: desiredDerivMode === "demo",
            updatedAt: new Date(),
          })
          .onConflictDoNothing();
      }

      const sessionTrades = activeSession?.tradeHistory ?? [];
      const botWins = sessionTrades.filter((trade) => trade.won).length;
      const botLosses = sessionTrades.length - botWins;
      const botNetProfit = Number(
        sessionTrades.reduce((total, trade) => total + trade.profit, 0).toFixed(2),
      );
      const totalTrades = botWins + botLosses;
      const winRate =
        totalTrades > 0
          ? Number(((botWins / totalTrades) * 100).toFixed(1))
          : null;

      const payload = {
        connected: true,
        bridgeMode: (desiredDerivMode === "real" ? "deriv-real" : "deriv-demo") as BridgeMode,
        bridgeLive: true,
        bridgeNotice: null,
        liveQuote: null,
        analysis: null,
        digitAnalysis,
        session: activeSession,
        sessionHistory: sessionHistoryByUser.get(userId) ?? [],
        derivTradeType: "digits" as const,
        digitStrategy: "auto" as const,
        stakeMode: prefs.stakeMode,
        deriv: derivSummary,
        accountNumber: finalSnapshot.accountId,
        accountIdLastFour: finalSnapshot.accountId.slice(-4),
        server: desiredDerivMode === "real" ? "Deriv-Real" : "Deriv-Demo",
        isDemo: desiredDerivMode === "demo",
        botRunning,
        realTradingAllowed: false,
        marketMode: "synthetics" as const,
        activeSymbol: volSym,
        lotSize: 0.02,
        stakeAmount,
        takeProfitUsd,
        maxLossUsd: maxLossStopUsd,
        maxTradesPerSession,
        currency: finalSnapshot.currency,
        balance: finalSnapshot.balance,
        equity: finalSnapshot.balance,
        freeMargin: finalSnapshot.balance,
        usedMargin: 0,
        floatingProfit: 0,
        positions: [],
        openContractsBlocked: finalSnapshot.openContractCount,
        history: toDigitTradeHistory(sessionTrades),
        stats: {
          wins: botWins,
          losses: botLosses,
          winRate,
          netClosedProfit: botNetProfit,
        },
        lastCommandResult,
        backgroundWorkerEnabled:
          process.env.NODE_ENV === "production" &&
          process.env.CB_BOT_WORKER_ENABLED === "true",
        workerHeartbeatAt: row?.lastHeartbeatAt?.toISOString() ?? null,
      };
      if (row) {
        await db
          .update(cbMt5BridgesTable)
          .set({
            strategyVersion: DIGIT_MATCH_STRATEGY_VERSION,
            activeSymbol: volSym,
            botContractIds: Array.from(getDerivBotContracts(userId)),
            positionsJson: [],
            historyJson: toDigitTradeHistory(sessionTrades),
            digitTradesJson: digitTrades,
            balance: finalSnapshot.balance,
            equity: finalSnapshot.balance,
            freeMargin: finalSnapshot.balance,
            floatingProfit: 0,
            winsCount: botWins,
            lossesCount: botLosses,
            netClosedProfit: botNetProfit,
            activeSessionJson: activeSession,
            sessionHistoryJson: sessionHistoryByUser.get(userId) ?? [],
            ...(workerTick ? { lastHeartbeatAt: new Date() } : {}),
            updatedAt: new Date(),
          })
          .where(eq(cbMt5BridgesTable.userId, userId));
      }
      lastGoodDerivStateByUser.set(userId, payload);
      return payload;
    } catch {
      const cached = lastGoodDerivStateByUser.get(userId);
      if (cached) return cached;
      return emptyState();
    }
  }

  // 1. Live MetaApi cloud bridge if member has an encrypted MetaApi connection and server token is set
  if (process.env.METAAPI_TOKEN?.trim()) {
    try {
      const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserMeta;
      if (!user.privateMetadata.cbMt5Encrypted) {
        throw new Error("skip");
      }
      const connection = decryptMt5Connection(userId, user.privateMetadata.cbMt5Encrypted);
      const live = await readMt5FullSnapshot(connection);
      const totalTrades = live.wins + live.losses;
      const winRate =
        totalTrades > 0 ? Number(((live.wins / totalTrades) * 100).toFixed(1)) : null;

      return {
        connected: true,
        bridgeMode: "metaapi" as BridgeMode,
        bridgeLive: true,
        bridgeNotice: null,
        liveQuote: null as LiveQuote | null,
        analysis: null as StrategyAnalysis | null,
        deriv: getDerivStatusSummary(),
        accountNumber: row?.accountNumber ?? null,
        accountIdLastFour: live.account.accountIdLastFour,
        server: live.account.server ?? connection.server,
        isDemo: live.account.isDemo,
        botRunning: row?.botRunning ?? false,
        marketMode: "metals_crypto" as const,
        activeSymbol:
          row?.activeSymbol === "BTCUSDm" ? ("BTCUSDm" as const) : ("XAUUSDm" as const),
        lotSize: clampLotSize(row?.lotSize, 0.02),
        stakeAmount: clampStake(row?.stakeAmount, 1.0),
        takeProfitUsd: clampTakeProfit(row?.takeProfitUsd, 5.0),
        currency: live.account.currency,
        balance: live.account.balance,
        equity: live.account.equity,
        freeMargin: live.account.freeMargin,
        usedMargin: live.account.usedMargin,
        floatingProfit: live.account.todayUnrealizedPL,
        positions: live.positions,
        history: live.history,
        stats: {
          wins: live.wins,
          losses: live.losses,
          winRate,
          netClosedProfit: live.netClosedProfit,
        },
        lastCommandResult: row?.lastCommandResult ?? null,
      };
    } catch {
      // MetaApi not live/funded yet — fall through cleanly to live-demo for demo accounts
    }
  }

  if (!row) {
    return emptyState();
  }

  const now = Date.now();
  const lastHbMs = row.lastHeartbeatAt ? row.lastHeartbeatAt.getTime() : 0;
  const workerLive = Boolean(lastHbMs && now - lastHbMs < 60_000);

  if (workerLive) {
    return stateFromBridgeRow(row, "vps-worker", true, null);
  }

  // Live-Price CB Demo Engine for demo accounts when no paid MT5 cloud bridge is deployed
  if (row.isDemo === true) {
    const activeSym: DemoSymbol = row.activeSymbol === "BTCUSDm" ? "BTCUSDm" : "XAUUSDm";
    const ticked = await tickDemoAccount(row);
    const quote = ticked.quotes[activeSym] ?? null;
    const notice =
      "Live-price MT5 demo mode is active on BTCUSD and XAUUSD. This is separate from the Deriv Digits Matches bot.";
    return stateFromBridgeRow(ticked.row, "live-demo", true, notice, quote, ticked.analysis);
  }

  const notice =
    "Real account saved. Fund MetaApi or connect an admin VPS worker to stream live broker execution.";
  return stateFromBridgeRow(row, "bridge-pending", false, notice);
}

async function buildUnifiedState(userId: string, workerTick = false) {
  const existing = stateBuildsByUser.get(userId);
  if (existing) return existing;
  const pending = buildUnifiedStateOnce(userId, workerTick);
  stateBuildsByUser.set(userId, pending);
  try {
    return await pending;
  } finally {
    if (stateBuildsByUser.get(userId) === pending) stateBuildsByUser.delete(userId);
  }
}

export function startCbBotWorker() {
  if (process.env.NODE_ENV !== "production" || process.env.CB_BOT_WORKER_ENABLED !== "true") {
    logger.info("CB background bot worker is disabled outside the enabled production deployment.");
    return;
  }
  if (cbBotWorkerTimer) return;

  const tick = async () => {
    if (cbBotWorkerTickRunning) return;
    cbBotWorkerTickRunning = true;
    try {
      const activeRows = await db
        .select({ userId: cbMt5BridgesTable.userId, server: cbMt5BridgesTable.server })
        .from(cbMt5BridgesTable)
        .where(eq(cbMt5BridgesTable.botRunning, true));

      for (const row of activeRows) {
        if (!row.server.startsWith("Deriv-")) continue;
        try {
          await buildUnifiedState(row.userId, true);
        } catch (err) {
          logger.error({ err }, "CB background bot tick failed.");
        }
      }
    } catch (err) {
      logger.error({ err }, "CB background bot worker could not load active sessions.");
    } finally {
      cbBotWorkerTickRunning = false;
    }
  };

  void tick();
  cbBotWorkerTimer = setInterval(() => void tick(), 5_000);
  cbBotWorkerTimer.unref();
  logger.info("CB background bot worker started.");
}

router.get("/cb/client/state", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to view your bot." });

  try {
    return response.json(await buildUnifiedState(userId));
  } catch {
    return response.status(502).json({ error: "CB could not load your account right now." });
  }
});

router.post("/cb/client/connect", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in before connecting your account." });

  const parsed = clientConnectSchema.safeParse(request.body);
  if (!parsed.success) {
    return response.status(400).json({
      error: "Check your Account ID (digits only), Password, and Broker Server.",
    });
  }

  const { accountId, password, server, activeSymbol, lotSize } = parsed.data;
  const chosenSymbol = activeSymbol ?? "XAUUSDm";
  const chosenLot = clampLotSize(lotSize, 0.02);
  const isDemo = /trial|demo/i.test(server);
  const now = new Date();
  const bridgeTokenHash = hashToken(`cb_${randomBytes(24).toString("hex")}`);

  // Route 1: Admin-configured MetaApi cloud bridge
  if (process.env.METAAPI_TOKEN?.trim()) {
    try {
      const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserMeta;
      const previousEncrypted = user.privateMetadata.cbMt5Encrypted;
      const { connection } = await connectMt5Account({ accountId, password, server });
      const encrypted = encryptMt5Connection(userId, connection);

      await clerkClient.users.updateUserMetadata(userId, {
        privateMetadata: {
          ...user.privateMetadata,
          cbMt5Encrypted: encrypted,
        },
      });

      if (previousEncrypted) {
        try {
          const previous = decryptMt5Connection(userId, previousEncrypted);
          if (previous.metaApiAccountId !== connection.metaApiAccountId) {
            await deleteMt5Account(previous.metaApiAccountId);
          }
        } catch {
          // ignore cleanup failure
        }
      }

      await db
        .insert(cbMt5BridgesTable)
        .values({
          userId,
          accountNumber: accountId,
          server,
          bridgeTokenHash,
          botRunning: false,
          activeSymbol: chosenSymbol,
          lotSize: chosenLot,
          isDemo,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: cbMt5BridgesTable.userId,
          set: {
            accountNumber: accountId,
            server,
            activeSymbol: chosenSymbol,
            lotSize: chosenLot,
            isDemo,
            updatedAt: now,
          },
        });

      return response.json(await buildUnifiedState(userId));
    } catch (error) {
      // If this is a Demo server and MetaApi requires a billing top-up (503/403),
      // fall through to Route 3 so the user gets immediate Live-Price CB Demo trading at $0.
      const isBillingBlock =
        error instanceof MetaApiError &&
        (error.status === 503 || /top up|billing|credit/i.test(error.message));
      if (!isDemo || !isBillingBlock) {
        if (error instanceof MetaApiError) {
          return response.status(error.status ?? 422).json({ error: error.message });
        }
        return response.status(502).json({
          error: "Could not verify login with the broker server. Check your Account ID, password, and server name.",
        });
      }
    }
  }

  // Route 2: Admin-configured self-hosted MT5 VPS worker (optional future path)
  const vpsUrl = process.env.MT5_VPS_BRIDGE_URL?.trim();
  const vpsSecret = process.env.MT5_VPS_BRIDGE_SECRET?.trim();
  if (vpsUrl && vpsSecret) {
    try {
      const vpsRes = await fetch(`${vpsUrl.replace(/\/$/, "")}/connect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CB-Worker-Secret": vpsSecret,
        },
        body: JSON.stringify({ userId, accountId, password, server }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!vpsRes.ok) {
        const body = (await vpsRes.json().catch(() => ({}))) as { error?: string };
        return response.status(422).json({
          error: body.error || "Broker server rejected the Account ID, password, or server name.",
        });
      }
    } catch {
      return response.status(502).json({
        error: "Could not reach the MT5 VPS bridge worker right now.",
      });
    }
  }

  // Route 3: Save member account profile cleanly (never storing plaintext password) while awaiting server bridge activation
  await db
    .insert(cbMt5BridgesTable)
    .values({
      userId,
      accountNumber: accountId,
      server,
      bridgeTokenHash,
      botRunning: false,
      activeSymbol: chosenSymbol,
      lotSize: chosenLot,
      isDemo,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: cbMt5BridgesTable.userId,
      set: {
        accountNumber: accountId,
        server,
        activeSymbol: chosenSymbol,
        lotSize: chosenLot,
        isDemo,
        updatedAt: now,
      },
    });

  return response.json(await buildUnifiedState(userId));
});

router.post("/cb/client/bot", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to control your bot." });

  const parsed = botControlSchema.safeParse(request.body);
  if (!parsed.success) {
    return response.status(400).json({ error: "Invalid bot control request." });
  }

  const [existing] = await db
    .select()
    .from(cbMt5BridgesTable)
    .where(eq(cbMt5BridgesTable.userId, userId))
    .limit(1);

  if (!existing) {
    return response.status(404).json({ error: "Connect your MT5 account first." });
  }

  if (!sessionHistoryByUser.has(userId)) {
    sessionHistoryByUser.set(userId, existing.sessionHistoryJson ?? []);
  }
  if (!sessionsByUser.has(userId) && existing.activeSessionJson) {
    sessionsByUser.set(userId, existing.activeSessionJson);
  }

  if (existing.server.startsWith("Deriv-") && existing.strategyVersion !== DIGIT_MATCH_STRATEGY_VERSION) {
    return response.status(409).json({
      error: "The previous strategy is being replaced. Refresh the dashboard, review the new limits, then start Matches.",
    });
  }

  const settingsChanged = [
    parsed.data.marketMode,
    parsed.data.activeSymbol,
    parsed.data.stakeAmount,
    parsed.data.stakeMode,
    parsed.data.takeProfitUsd,
    parsed.data.maxLossUsd,
    parsed.data.maxTradesPerSession,
  ].some((value) => value !== undefined);
  if (existing.botRunning && settingsChanged && parsed.data.running === true) {
    return response.status(409).json({
      error: "Stop the current session before changing its market or risk settings.",
    });
  }
  const stopForSettingsChange =
    existing.botRunning && settingsChanged && parsed.data.running !== true;
  let nextRunning =
    typeof parsed.data.running === "boolean"
      ? parsed.data.running
      : stopForSettingsChange
        ? false
        : existing.botRunning;

  const nextSymbol = normalizeDigitMatchSymbol(parsed.data.activeSymbol ?? existing.activeSymbol);
  const nextStake =
    typeof parsed.data.stakeAmount === "number"
      ? Number(Math.min(1000, Math.max(0.35, parsed.data.stakeAmount)).toFixed(2))
      : existing.stakeAmount;
  const nextStakeMode = parsed.data.stakeMode ?? (existing.stakeMode === "auto" ? "auto" : "manual");
  let startingSnapshot: Awaited<ReturnType<typeof readDerivSnapshot>> | null = null;
  let startingMode: DerivAccountMode | null = null;
  let startingStake: number | null = null;
  if (parsed.data.running === true && existing.server.startsWith("Deriv-")) {
    const mode: DerivAccountMode = existing.isDemo === false ? "real" : "demo";
    if (mode === "real") {
      return response.status(403).json({
        error: "Real bot trading is disabled during validation. Use a Demo account until an out-of-sample test shows positive expectancy.",
      });
    }
    const summary = getDerivStatusSummary();
    if (!summary.demoReady) {
      return response.status(422).json({ error: "The Deriv demo account is not connected." });
    }
    const snapshot = await readDerivSnapshot(mode, new Set(existing.botContractIds ?? []));
    startingSnapshot = snapshot;
    startingMode = mode;
    const actualStake = nextStakeMode === "auto" ? computeAutoStake(snapshot.balance) : nextStake;
    if (snapshot.balance < 50) {
      return response.status(422).json({ error: "The Matches bot requires at least $50 in the selected Deriv account." });
    }
    if (actualStake === null || actualStake > snapshot.balance) {
      return response.status(422).json({ error: "The selected stake is too high for the current Deriv balance." });
    }
    startingStake = actualStake;
    if (snapshot.openContractCount > 0) {
      return response.status(409).json({ error: "Close or wait for existing open contracts before starting the Digits Matches bot." });
    }
  }

  const nextMode: "synthetics" | "metals_crypto" =
    parsed.data.marketMode ??
    (existing.marketMode === "metals_crypto" ? "metals_crypto" : "synthetics");
  if (parsed.data.running === false) {
    const sess = sessionsByUser.get(userId);
    if (sess && sess.status === "active") {
      sess.status = "completed";
      sess.endedAt = new Date().toISOString();
      sessionsByUser.set(userId, sess);
      archiveCompletedSession(userId, sess);
    }
  } else if (parsed.data.running === true && !existing.botRunning && existing.server.startsWith("Deriv-")) {
    const startSnapshot = startingSnapshot;
    if (!startSnapshot || !startingMode) {
      return response.status(500).json({ error: "Could not initialize a fresh Matches session." });
    }
    const freshSession: BotSessionRecord = {
      sessionId: newBotSessionId(),
      botName: "Coyn Booster",
      status: "active",
      accountId: startSnapshot.accountId,
      accountMode: startingMode,
      symbol: nextSymbol,
      strategyLabel: strategyDisplayName(nextSymbol),
      startedAt: new Date().toISOString(),
      endedAt: null,
      startBalance: startSnapshot.balance,
      endBalance: startSnapshot.balance,
      trades: 0,
      wins: 0,
      losses: 0,
      netPnl: 0,
      peakPnl: 0,
      stakeAmount: startingStake ?? nextStake,
      tradeHistory: [],
    };
    sessionsByUser.set(userId, freshSession);
    lastDerivAutoTradeAt.delete(userId);
    lastGoodDerivStateByUser.delete(userId);
  } else if (parsed.data.running === true) {
    const sess = sessionsByUser.get(userId);
    if (sess && sess.status === "completed") {
      sessionsByUser.delete(userId);
    }
  }
  if (stopForSettingsChange) {
    const sess = sessionsByUser.get(userId);
    if (sess && sess.status === "active") {
      sess.status = "completed";
      sess.endedAt = new Date().toISOString();
      sessionsByUser.set(userId, sess);
      archiveCompletedSession(userId, sess);
    }
  }

  await db
    .update(cbMt5BridgesTable)
    .set({
      ...(typeof parsed.data.running === "boolean" || stopForSettingsChange
        ? { botRunning: nextRunning }
        : {}),
      strategyVersion: DIGIT_MATCH_STRATEGY_VERSION,
      ...(parsed.data.marketMode ? { marketMode: nextMode } : {}),
      ...(parsed.data.activeSymbol || parsed.data.marketMode ? { activeSymbol: nextSymbol } : {}),
      ...(typeof parsed.data.lotSize === "number" ? { lotSize: clampLotSize(parsed.data.lotSize) } : {}),
      ...(typeof parsed.data.stakeAmount === "number" ? { stakeAmount: nextStake } : {}),
      ...(parsed.data.stakeMode ? { stakeMode: nextStakeMode } : {}),
      ...(typeof parsed.data.takeProfitUsd === "number" ? { takeProfitUsd: clampTakeProfit(parsed.data.takeProfitUsd) } : {}),
      ...(typeof parsed.data.maxLossUsd === "number" ? { maxLossUsd: parsed.data.maxLossUsd } : {}),
      ...(typeof parsed.data.maxTradesPerSession === "number"
        ? { maxTradesPerSession: parsed.data.maxTradesPerSession }
        : {}),
      ...(parsed.data.running === false || stopForSettingsChange
        ? {
            activeSessionJson: sessionsByUser.get(userId) ?? null,
            sessionHistoryJson: sessionHistoryByUser.get(userId) ?? [],
          }
        : {}),
      ...(parsed.data.running === true && !existing.botRunning && existing.server.startsWith("Deriv-")
        ? {
            activeSessionJson: sessionsByUser.get(userId) ?? null,
            sessionHistoryJson: sessionHistoryByUser.get(userId) ?? [],
          }
        : {}),
      ...(stopForSettingsChange
        ? { lastCommandResult: "Settings changed. The bot was stopped; review the setup and start a new session." }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(cbMt5BridgesTable.userId, userId));

  lastGoodDerivStateByUser.delete(userId);
  return response.json(await buildUnifiedState(userId));
});

router.post("/cb/client/test-trade", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to check your bot setup." });

  const requestedSymbol =
    request.body && typeof request.body.symbol === "string" ? request.body.symbol : null;

  const [row] = await db
    .select()
    .from(cbMt5BridgesTable)
    .where(eq(cbMt5BridgesTable.userId, userId))
    .limit(1);
  const derivSummary = getDerivStatusSummary();
  const tradeMode: DerivAccountMode =
    row?.isDemo === false && derivSummary.realReady ? "real" : "demo";
  if (
    (tradeMode === "demo" && derivSummary.demoReady) ||
    (tradeMode === "real" && derivSummary.realReady)
  ) {
    try {
      const matchSymbol = normalizeDigitMatchSymbol(requestedSymbol ?? row?.activeSymbol);
      const stake = row?.stakeMode === "auto"
        ? (computeAutoStake(row?.balance ?? 0) ?? 0)
        : Number(row?.stakeAmount ?? 2.8);
      if (stake <= 0) {
        return response.status(422).json({
          error: "Auto stake is unavailable until the connected Deriv balance is at least $50.",
        });
      }
      const result = await checkDerivBotHealth({
        mode: tradeMode,
        symbol: matchSymbol,
        stake,
      });
      await db
        .update(cbMt5BridgesTable)
        .set({ lastCommandResult: null, updatedAt: new Date() })
        .where(eq(cbMt5BridgesTable.userId, userId));
      return response.json({
        ok: true,
        message: result.message,
        state: await buildUnifiedState(userId),
      });
    } catch (error) {
      return response.status(422).json({
        error:
          error instanceof Error
            ? error.message
            : "Could not verify Deriv connection right now.",
      });
    }
  }

  if (row?.server.startsWith("Deriv-")) {
    return response.status(422).json({ error: "The selected Deriv account is not connected for a setup check." });
  }

  const symbol: DemoSymbol = requestedSymbol === "XAUUSDm" ? "XAUUSDm" : "BTCUSDm";

  const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserMeta;
  if (user.privateMetadata.cbMt5Encrypted && process.env.METAAPI_TOKEN?.trim()) {
    try {
      const connection = decryptMt5Connection(userId, user.privateMetadata.cbMt5Encrypted);
      const snapshot = await readMt5FullSnapshot(connection);
      await db
        .update(cbMt5BridgesTable)
        .set({ lastCommandResult: null, updatedAt: new Date() })
        .where(eq(cbMt5BridgesTable.userId, userId));
      return response.json({
        ok: true,
        message: `Connection check passed · ${snapshot.account.server ?? connection.server}. No trade placed.`,
        state: await buildUnifiedState(userId),
      });
    } catch (error) {
      const msg = error instanceof MetaApiError ? error.message : "Could not check the MT5 connection.";
      return response.status(error instanceof MetaApiError ? (error.status ?? 422) : 502).json({ error: msg });
    }
  }

  const [existing] = await db
    .select()
    .from(cbMt5BridgesTable)
    .where(eq(cbMt5BridgesTable.userId, userId))
    .limit(1);

  if (!existing) {
    return response.status(404).json({ error: "Connect an account before checking the setup." });
  }
  if (existing.isDemo !== true) {
    return response.status(403).json({
      error: "Setup checks are available only in Demo mode.",
    });
  }

  try {
    const quote = await fetchLiveQuote(symbol);
    await db
      .update(cbMt5BridgesTable)
      .set({ lastCommandResult: null, updatedAt: new Date() })
      .where(eq(cbMt5BridgesTable.userId, userId));
    return response.json({
      ok: true,
      message: `Quote check passed · ${symbol} @ ${quote.mid.toFixed(2)}. No trade placed.`,
      state: await buildUnifiedState(userId),
    });
  } catch (error) {
    return response.status(502).json({
      error: error instanceof Error ? error.message : "Could not check the live price.",
    });
  }
});

router.post("/cb/client/close-position", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to close a position." });

  const ticket =
    request.body && typeof request.body.ticket === "string"
      ? request.body.ticket.trim()
      : "";
  if (!ticket) {
    return response.status(400).json({ error: "Missing position ticket." });
  }

  const [existing] = await db
    .select()
    .from(cbMt5BridgesTable)
    .where(eq(cbMt5BridgesTable.userId, userId))
    .limit(1);

  const derivSummary = getDerivStatusSummary();
  const isSynthetics = !existing || existing.marketMode !== "metals_crypto";
  if (isSynthetics && derivSummary.demoReady) {
    try {
      const result = await closeDerivContract("demo", ticket);
      clearContractPeakProfit(ticket);
      return response.json({
        ok: true,
        message: result.message,
        state: await buildUnifiedState(userId),
      });
    } catch (error) {
      return response.status(422).json({
        error: error instanceof Error ? error.message : "Deriv could not close that contract.",
      });
    }
  }

  if (!existing || existing.isDemo !== true) {
    return response.status(404).json({ error: "No active demo account found." });
  }

  try {
    const result = await closeDemoPosition(existing, ticket);
    return response.json({
      ok: true,
      message: result.message,
      state: await buildUnifiedState(userId),
    });
  } catch (error) {
    return response.status(404).json({
      error: error instanceof Error ? error.message : "Could not close that position.",
    });
  }
});

router.post("/cb/client/deriv-mode", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to switch accounts." });

  const mode: DerivAccountMode =
    request.body && request.body.mode === "real" ? "real" : "demo";
  const [existing] = await db
    .select()
    .from(cbMt5BridgesTable)
    .where(eq(cbMt5BridgesTable.userId, userId))
    .limit(1);
  if (existing?.botRunning) {
    return response.status(409).json({ error: "Stop the bot before switching Deriv accounts." });
  }
  const summary = getDerivStatusSummary();
  if ((mode === "demo" && !summary.demoReady) || (mode === "real" && !summary.realReady)) {
    return response.status(422).json({ error: `The Deriv ${mode} account is not connected.` });
  }

  await db
    .update(cbMt5BridgesTable)
    .set({
      isDemo: mode === "demo",
      botRunning: false,
      server: mode === "real" ? "Deriv-Real" : "Deriv-Demo",
      updatedAt: new Date(),
    })
    .where(eq(cbMt5BridgesTable.userId, userId));

  return response.json(await buildUnifiedState(userId));
});

router.delete("/cb/client/disconnect", async (request, response) => {
  const userId = getSignedInUserId(request);
  if (!userId) return response.status(401).json({ error: "Sign in to disconnect." });

  try {
    const user = (await clerkClient.users.getUser(userId)) as unknown as ClerkUserMeta;
    if (user.privateMetadata.cbMt5Encrypted) {
      try {
        const existing = decryptMt5Connection(userId, user.privateMetadata.cbMt5Encrypted);
        await deleteMt5Account(existing.metaApiAccountId);
      } catch {
        // ignore cleanup error
      }
      await clerkClient.users.updateUserMetadata(userId, {
        privateMetadata: { cbMt5Encrypted: null },
      });
    }
    await db.delete(cbMt5BridgesTable).where(eq(cbMt5BridgesTable.userId, userId));
    return response.json(emptyState());
  } catch {
    return response.status(500).json({ error: "CB could not disconnect this account." });
  }
});

export default router;
