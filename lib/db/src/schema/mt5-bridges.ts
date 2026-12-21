import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export interface Mt5PositionItem {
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

export interface Mt5HistoryItem {
  ticket: string;
  symbol: string;
  type: "BUY" | "SELL";
  volume: number;
  profit: number;
  closeTime: string;
}

export interface CbBotSessionRecord {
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
  peakPnl: number;
  stakeAmount?: number;
  tradeHistory?: CbDigitTradeRecord[];
}

export interface CbDigitTradeRecord {
  contractId: string;
  sessionId?: string;
  symbol: string;
  digit: number;
  stake: number;
  payout: number;
  profit: number;
  won: boolean;
  closeTime: string;
}

export const cbMt5BridgesTable = pgTable("cb_mt5_bridges", {
  userId: text("user_id").primaryKey(),
  accountNumber: text("account_number").notNull(),
  server: text("server").notNull(),
  bridgeTokenHash: text("bridge_token_hash").notNull().unique(),
  botRunning: boolean("bot_running").notNull().default(false),
  strategyVersion: text("strategy_version").notNull().default("legacy"),
  marketMode: text("market_mode").notNull().default("synthetics"),
  activeSymbol: text("active_symbol").notNull().default("R_100"),
  lotSize: doublePrecision("lot_size").notNull().default(0.02),
  stakeAmount: doublePrecision("stake_amount").notNull().default(1.0),
  stakeMode: text("stake_mode").notNull().default("manual"),
  botContractIds: text("bot_contract_ids").array().notNull().default([]),
  multiplier: integer("multiplier").notNull().default(400),
  takeProfitUsd: doublePrecision("take_profit_usd").notNull().default(5.0),
  maxLossUsd: doublePrecision("max_loss_usd").notNull().default(50.0),
  maxTradesPerSession: integer("max_trades_per_session").notNull().default(100),
  isDemo: boolean("is_demo"),
  currency: text("currency"),
  balance: doublePrecision("balance"),
  equity: doublePrecision("equity"),
  freeMargin: doublePrecision("free_margin"),
  usedMargin: doublePrecision("used_margin"),
  floatingProfit: doublePrecision("floating_profit"),
  positionsJson: jsonb("positions_json").$type<Mt5PositionItem[]>().notNull().default([]),
  historyJson: jsonb("history_json").$type<Mt5HistoryItem[]>().notNull().default([]),
  digitTradesJson: jsonb("digit_trades_json")
    .$type<CbDigitTradeRecord[]>()
    .notNull()
    .default([]),
  activeSessionJson: jsonb("active_session_json").$type<CbBotSessionRecord | null>(),
  sessionHistoryJson: jsonb("session_history_json")
    .$type<CbBotSessionRecord[]>()
    .notNull()
    .default([]),
  winsCount: integer("wins_count").notNull().default(0),
  lossesCount: integer("losses_count").notNull().default(0),
  netClosedProfit: doublePrecision("net_closed_profit").notNull().default(0),
  pendingCommand: text("pending_command"),
  lastCommandResult: text("last_command_result"),
  lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CbMt5BridgeRow = typeof cbMt5BridgesTable.$inferSelect;
