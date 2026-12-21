import { randomBytes } from "node:crypto";
import type { CBExnessAccount } from "./exness";

const PROVISIONING_BASE =
  "https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai";

export interface Mt5StoredConnection {
  provider: "metaapi";
  metaApiAccountId: string;
  region: string;
  loginLastFour: string;
  server: string;
  platform: "mt5";
}

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "MetaApiError";
  }
}

interface ProvisioningAccountResponse {
  id?: string;
  _id?: string;
  state?: string;
  connectionStatus?: string;
  region?: string;
  server?: string;
  login?: string;
}

interface ClientAccountInfo {
  broker?: unknown;
  currency?: unknown;
  server?: unknown;
  balance?: unknown;
  equity?: unknown;
  margin?: unknown;
  freeMargin?: unknown;
  type?: unknown;
  name?: unknown;
}

interface ClientPosition {
  id?: unknown;
  symbol?: unknown;
  type?: unknown;
  volume?: unknown;
  openPrice?: unknown;
  currentPrice?: unknown;
  stopLoss?: unknown;
  takeProfit?: unknown;
  profit?: unknown;
  swap?: unknown;
  commission?: unknown;
  time?: unknown;
}

interface ClientDeal {
  id?: unknown;
  symbol?: unknown;
  type?: unknown;
  entryType?: unknown;
  volume?: unknown;
  profit?: unknown;
  swap?: unknown;
  commission?: unknown;
  time?: unknown;
}

export interface MetaApiLivePosition {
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

export interface MetaApiHistoryItem {
  ticket: string;
  symbol: string;
  type: "BUY" | "SELL";
  volume: number;
  profit: number;
  closeTime: string;
}

function getMetaApiToken(): string {
  const token = process.env.METAAPI_TOKEN?.trim();
  if (!token) {
    throw new MetaApiError(
      "MT5 bridge is not configured yet. Add METAAPI_TOKEN in Replit Secrets to connect MetaTrader 5 accounts.",
      503,
    );
  }
  return token;
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (String(value).trim() === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function clientApiBase(region: string): string {
  const safeRegion = /^[a-z0-9-]+$/i.test(region) ? region.toLowerCase() : "new-york";
  return `https://mt-client-api-v1.${safeRegion}.agiliumtrade.ai`;
}

async function metaApiFetch<T>(
  url: string,
  options: { method?: string; body?: unknown; extraHeaders?: Record<string, string>; timeoutMs?: number } = {},
): Promise<T> {
  const token = getMetaApiToken();
  const headers: Record<string, string> = {
    "auth-token": token,
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.extraHeaders ?? {}),
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
    });
  } catch {
    throw new MetaApiError("Could not reach the MetaApi MT5 bridge right now.", 502);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const detail =
      parsed && typeof parsed === "object" && "message" in parsed && typeof (parsed as { message?: unknown }).message === "string"
        ? (parsed as { message: string }).message
        : null;

    if (response.status === 401 || response.status === 403) {
      throw new MetaApiError(
        detail || "MetaApi rejected the server token. Check METAAPI_TOKEN in Replit Secrets.",
        503,
      );
    }
    if (response.status === 400 || response.status === 422) {
      throw new MetaApiError(
        detail || "The MT5 broker server rejected the account ID, password, or server name.",
        422,
      );
    }
    throw new MetaApiError(
      detail || `MT5 bridge returned status ${response.status}.`,
      response.status >= 500 ? 502 : response.status,
    );
  }

  return parsed as T;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function connectMt5Account(input: {
  accountId: string;
  password: string;
  server: string;
}): Promise<{ connection: Mt5StoredConnection; account: CBExnessAccount }> {
  const login = input.accountId.trim();
  const server = input.server.trim();
  if (!/^[0-9]{1,20}$/.test(login)) {
    throw new MetaApiError("Account ID must contain 1 to 20 digits.", 400);
  }
  if (!input.password || input.password.length > 128) {
    throw new MetaApiError("Enter your MT5 trading or investor password.", 400);
  }
  if (server.length < 2 || server.length > 128) {
    throw new MetaApiError("Select or type your MT5 broker server.", 400);
  }

  // 1. Reuse existing MetaApi account if already provisioned for the same login + server
  let metaApiAccountId: string | undefined;
  let region = "new-york";
  try {
    const existingList = await metaApiFetch<ProvisioningAccountResponse[]>(
      `${PROVISIONING_BASE}/users/current/accounts`,
      { timeoutMs: 15_000 },
    );
    if (Array.isArray(existingList)) {
      const match = existingList.find(
        (acc) =>
          String(acc.login ?? "").trim() === login &&
          String(acc.server ?? "").trim().toLowerCase() === server.toLowerCase(),
      );
      if (match) {
        metaApiAccountId = match._id ?? match.id;
        if (match.region) region = match.region;
      }
    }
  } catch {
    // Proceed to create if listing fails
  }

  // 2. Otherwise provision a new cloud-g2 account, handling MetaApi's HTTP 202 async validation retries
  if (!metaApiAccountId) {
    const token = getMetaApiToken();
    const transactionId = randomBytes(16).toString("hex");
    const payload = JSON.stringify({
      name: `CB MT5 ${login.slice(-4)}`,
      type: "cloud-g2",
      login,
      password: input.password,
      server,
      platform: "mt5",
      magic: 0,
      manualTrades: true,
      reliability: "regular",
    });

    for (let attempt = 0; attempt < 5; attempt++) {
      let res: Response;
      try {
        res = await fetch(`${PROVISIONING_BASE}/users/current/accounts`, {
          method: "POST",
          headers: {
            "auth-token": token,
            Accept: "application/json",
            "Content-Type": "application/json",
            "transaction-id": transactionId,
          },
          body: payload,
          signal: AbortSignal.timeout(45_000),
        });
      } catch {
        throw new MetaApiError("Could not reach the MetaApi MT5 bridge right now.", 502);
      }

      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = (await res.json()) as Record<string, unknown>;
      } catch {
        parsed = null;
      }

      if (res.status === 202) {
        // MetaApi is still validating login/password with the broker in the background.
        // Wait 12s and retry with the exact same transaction-id so MetaApi returns the result.
        await sleep(12_000);
        continue;
      }

      if (!res.ok) {
        const detail = typeof parsed?.message === "string" ? parsed.message : null;
        if (res.status === 401 || res.status === 403) {
          throw new MetaApiError(
            "MetaApi rejected the server token. Check METAAPI_TOKEN in Replit Secrets.",
            503,
          );
        }
        if (res.status === 400 || res.status === 422) {
          throw new MetaApiError(
            detail || "The MT5 broker server rejected the account ID, password, or server name.",
            422,
          );
        }
        throw new MetaApiError(
          detail || `MT5 bridge returned status ${res.status}.`,
          res.status >= 500 ? 502 : res.status,
        );
      }

      metaApiAccountId =
        typeof parsed?.id === "string"
          ? parsed.id
          : typeof parsed?._id === "string"
            ? parsed._id
            : undefined;
      if (typeof parsed?.region === "string") region = parsed.region;
      break;
    }
  }

  if (!metaApiAccountId) {
    throw new MetaApiError(
      "MetaApi is still validating your Exness server login. Tap Connect once more in 10 seconds.",
      504,
    );
  }

  let connected = false;

  // Poll up to ~20 seconds for MetaApi cloud terminal to deploy and log in to the broker server.
  for (let attempt = 0; attempt < 10; attempt++) {
    const status = await metaApiFetch<ProvisioningAccountResponse>(
      `${PROVISIONING_BASE}/users/current/accounts/${encodeURIComponent(metaApiAccountId)}`,
    );
    if (status.region) region = status.region;
    if (status.state === "DEPLOY_FAILED") {
      await deleteMt5Account(metaApiAccountId).catch(() => {});
      throw new MetaApiError(
        "Could not log in to that MT5 server. Check the account ID, password, and server name.",
        422,
      );
    }
    if (status.state === "UNDEPLOYED") {
      await metaApiFetch<void>(
        `${PROVISIONING_BASE}/users/current/accounts/${encodeURIComponent(metaApiAccountId)}/deploy`,
        { method: "POST" },
      );
    }
    if (status.state === "DEPLOYED" && status.connectionStatus === "CONNECTED") {
      connected = true;
      break;
    }
    await sleep(2000);
  }

  const connection: Mt5StoredConnection = {
    provider: "metaapi",
    metaApiAccountId,
    region,
    loginLastFour: login.slice(-4),
    server,
    platform: "mt5",
  };

  if (!connected) {
    // Still deploying in MetaApi cloud — return connected metadata and let the next poll fetch live figures.
    return {
      connection,
      account: {
        connected: true,
        provider: "metaapi",
        server,
        isDemo: /trial|demo/i.test(server),
        accountType: "MT5",
        accountName: server,
        accountIdLastFour: login.slice(-4),
        currency: null,
        balance: null,
        equity: null,
        freeMargin: null,
        usedMargin: null,
        todayRealizedPL: null,
        todayUnrealizedPL: null,
        openPositionCount: null,
        snapshotAvailable: false,
      },
    };
  }

  const account = await readMt5Account(connection);
  return { connection, account };
}

export async function readMt5Account(
  connection: Mt5StoredConnection,
): Promise<CBExnessAccount> {
  const base = clientApiBase(connection.region);
  const id = encodeURIComponent(connection.metaApiAccountId);

  const info = await metaApiFetch<ClientAccountInfo>(
    `${base}/users/current/accounts/${id}/account-information`,
  );

  let positions: ClientPosition[] | null = null;
  try {
    const rawPositions = await metaApiFetch<unknown>(
      `${base}/users/current/accounts/${id}/positions`,
    );
    if (Array.isArray(rawPositions)) {
      positions = rawPositions as ClientPosition[];
    }
  } catch {
    positions = null;
  }

  const server = asNullableString(info.server) ?? connection.server;
  const rawType = asNullableString(info.type);
  const isDemo =
    rawType === "ACCOUNT_TRADE_MODE_DEMO"
      ? true
      : rawType === "ACCOUNT_TRADE_MODE_REAL"
        ? false
        : /trial|demo/i.test(server);

  const unrealizedPL =
    positions !== null
      ? Number(
          positions
            .reduce((sum, pos) => sum + (asNullableNumber(pos.profit) ?? 0), 0)
            .toFixed(2),
        )
      : null;

  return {
    connected: true,
    provider: "metaapi",
    server,
    isDemo,
    accountType: asNullableString(info.broker) ?? "MT5",
    accountName: asNullableString(info.name) ?? server,
    accountIdLastFour: connection.loginLastFour,
    currency: asNullableString(info.currency),
    balance: asNullableNumber(info.balance),
    equity: asNullableNumber(info.equity),
    freeMargin: asNullableNumber(info.freeMargin),
    usedMargin: asNullableNumber(info.margin),
    todayRealizedPL: null,
    todayUnrealizedPL: unrealizedPL,
    openPositionCount: positions !== null ? positions.length : null,
    snapshotAvailable: true,
  };
}

export async function deleteMt5Account(metaApiAccountId: string): Promise<void> {
  if (!process.env.METAAPI_TOKEN?.trim()) return;
  await metaApiFetch<void>(
    `${PROVISIONING_BASE}/users/current/accounts/${encodeURIComponent(metaApiAccountId)}`,
    { method: "DELETE" },
  );
}

export async function readMt5FullSnapshot(connection: Mt5StoredConnection): Promise<{
  account: CBExnessAccount;
  positions: MetaApiLivePosition[];
  history: MetaApiHistoryItem[];
  wins: number;
  losses: number;
  netClosedProfit: number;
}> {
  const base = clientApiBase(connection.region);
  const id = encodeURIComponent(connection.metaApiAccountId);

  const info = await metaApiFetch<ClientAccountInfo>(
    `${base}/users/current/accounts/${id}/account-information`,
  );

  let rawPositions: ClientPosition[] = [];
  try {
    const res = await metaApiFetch<unknown>(
      `${base}/users/current/accounts/${id}/positions`,
    );
    if (Array.isArray(res)) rawPositions = res as ClientPosition[];
  } catch {
    rawPositions = [];
  }

  const positions: MetaApiLivePosition[] = rawPositions.map((p) => ({
    ticket: String(p.id ?? ""),
    symbol: asNullableString(p.symbol) ?? "UNKNOWN",
    type: String(p.type ?? "").toUpperCase().includes("SELL") ? "SELL" : "BUY",
    volume: asNullableNumber(p.volume) ?? 0,
    openPrice: asNullableNumber(p.openPrice) ?? 0,
    currentPrice: asNullableNumber(p.currentPrice) ?? 0,
    sl: asNullableNumber(p.stopLoss),
    tp: asNullableNumber(p.takeProfit),
    profit: Number(
      ((asNullableNumber(p.profit) ?? 0) + (asNullableNumber(p.swap) ?? 0)).toFixed(2),
    ),
    openTime: asNullableString(p.time) ?? "",
  }));

  const history: MetaApiHistoryItem[] = [];
  let wins = 0;
  let losses = 0;
  let netClosedProfit = 0;

  try {
    const endTime = new Date().toISOString();
    const startTime = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const rawDeals = await metaApiFetch<unknown>(
      `${base}/users/current/accounts/${id}/history-deals/time/${encodeURIComponent(startTime)}/${encodeURIComponent(endTime)}`,
    );
    if (Array.isArray(rawDeals)) {
      const deals = (rawDeals as ClientDeal[]).filter((d) => {
        const entry = String(d.entryType ?? "");
        const type = String(d.type ?? "");
        return (
          (entry === "DEAL_ENTRY_OUT" || entry === "DEAL_ENTRY_OUT_BY") &&
          (type === "DEAL_TYPE_BUY" || type === "DEAL_TYPE_SELL")
        );
      });
      for (const d of deals.reverse()) {
        const profit = Number(
          (
            (asNullableNumber(d.profit) ?? 0) +
            (asNullableNumber(d.swap) ?? 0) +
            (asNullableNumber(d.commission) ?? 0)
          ).toFixed(2),
        );
        netClosedProfit += profit;
        if (profit >= 0) wins++;
        else losses++;
        if (history.length < 40) {
          history.push({
            ticket: String(d.id ?? ""),
            symbol: asNullableString(d.symbol) ?? "UNKNOWN",
            type: String(d.type ?? "") === "DEAL_TYPE_SELL" ? "BUY" : "SELL",
            volume: asNullableNumber(d.volume) ?? 0,
            profit,
            closeTime: asNullableString(d.time) ?? "",
          });
        }
      }
      netClosedProfit = Number(netClosedProfit.toFixed(2));
    }
  } catch {
    // History unavailable; keep empty history rather than failing the snapshot
  }

  const server = asNullableString(info.server) ?? connection.server;
  const rawType = asNullableString(info.type);
  const isDemo =
    rawType === "ACCOUNT_TRADE_MODE_DEMO"
      ? true
      : rawType === "ACCOUNT_TRADE_MODE_REAL"
        ? false
        : /trial|demo/i.test(server);

  const unrealizedPL = Number(
    positions.reduce((sum, pos) => sum + pos.profit, 0).toFixed(2),
  );

  return {
    account: {
      connected: true,
      provider: "metaapi",
      server,
      isDemo,
      accountType: asNullableString(info.broker) ?? "MT5",
      accountName: asNullableString(info.name) ?? server,
      accountIdLastFour: connection.loginLastFour,
      currency: asNullableString(info.currency),
      balance: asNullableNumber(info.balance),
      equity: asNullableNumber(info.equity),
      freeMargin: asNullableNumber(info.freeMargin),
      usedMargin: asNullableNumber(info.margin),
      todayRealizedPL: netClosedProfit,
      todayUnrealizedPL: unrealizedPL,
      openPositionCount: positions.length,
      snapshotAvailable: true,
    },
    positions,
    history,
    wins,
    losses,
    netClosedProfit,
  };
}

export async function executeMt5DemoTestTrade(
  connection: Mt5StoredConnection,
  symbol = "BTCUSDm",
): Promise<{ ok: boolean; message: string; orderId: string | null }> {
  const snapshot = await readMt5FullSnapshot(connection);
  if (snapshot.account.isDemo !== true) {
    throw new MetaApiError(
      "Demo test trades are blocked on real accounts.",
      403,
    );
  }

  const base = clientApiBase(connection.region);
  const id = encodeURIComponent(connection.metaApiAccountId);

  const openRes = await metaApiFetch<{ orderId?: string; positionId?: string; stringCode?: string }>(
    `${base}/users/current/accounts/${id}/trade`,
    {
      method: "POST",
      body: {
        actionType: "ORDER_TYPE_BUY",
        symbol,
        volume: 0.01,
        comment: "CB Demo Test",
      },
      timeoutMs: 25_000,
    },
  );

  const positionId = openRes.positionId ?? openRes.orderId ?? null;
  if (positionId) {
    await sleep(2000);
    await metaApiFetch<unknown>(`${base}/users/current/accounts/${id}/trade`, {
      method: "POST",
      body: {
        actionType: "POSITION_CLOSE_ID",
        positionId,
      },
      timeoutMs: 25_000,
    });
  }

  return {
    ok: true,
    orderId: positionId,
    message: positionId
      ? `Demo test complete: opened and closed 0.01 ${symbol} (position #${positionId}).`
      : `Opened 0.01 ${symbol} on demo account.`,
  };
}
