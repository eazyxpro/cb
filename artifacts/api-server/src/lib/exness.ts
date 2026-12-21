import {
  createHash,
  createPrivateKey,
  createPublicKey,
  randomUUID,
  sign,
  type KeyObject,
} from "node:crypto";

export interface ExnessCredentials {
  apiKeyId: string;
  privateKey: string;
  accountId: string;
  gatewayHost: string;
  accessPoint: string;
}

export interface CBExnessAccount {
  connected: boolean;
  provider?: string | null;
  server?: string | null;
  isDemo: boolean | null;
  accountType: string | null;
  accountName: string | null;
  accountIdLastFour: string | null;
  currency: string | null;
  balance: number | null;
  equity: number | null;
  freeMargin: number | null;
  usedMargin: number | null;
  todayRealizedPL: number | null;
  todayUnrealizedPL: number | null;
  openPositionCount: number | null;
  snapshotAvailable: boolean;
}

interface ExnessAccountDetails {
  account_id?: unknown;
  account_type?: unknown;
  account_name?: unknown;
  is_demo?: unknown;
  settings?: {
    currency?: unknown;
  };
}

interface ExnessSnapshotPosition {
  position_id?: unknown;
  id?: unknown;
  instrument?: unknown;
  symbol?: unknown;
  side?: unknown;
  volume?: unknown;
  open_price?: unknown;
  current_price?: unknown;
  profit?: unknown;
  state?: unknown;
  open_time?: unknown;
}

interface ExnessSnapshot {
  positions?: ExnessSnapshotPosition[];
  account_state?: {
    balance?: unknown;
    equity?: unknown;
    used_margin?: unknown;
  };
}

export interface ExnessLivePosition {
  ticket: string;
  symbol: string;
  type: "BUY" | "SELL";
  volume: number;
  openPrice: number | null;
  currentPrice: number | null;
  profit: number | null;
  openTime: string;
}

export class ExnessApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ExnessApiError";
  }
}

export const EXNESS_DNS_HOSTS = {
  main: "https://api.exness.com",
  alternative: "https://api.exness-api.com",
} as const;

const ALLOWED_HOSTS = ["exness.com", "exness-api.com"];

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ExnessApiError("Exness returned an unexpected response.");
  }
  return value as Record<string, unknown>;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (String(value).trim() === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function validateExnessUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ExnessApiError("Enter the HTTPS Gateway host shown in Exness API settings.");
  }

  const hostname = url.hostname.toLowerCase();
  const isAllowedHost = ALLOWED_HOSTS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
  if (
    url.protocol !== "https:" ||
    !isAllowedHost ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    (url.pathname !== "/" && url.pathname !== "") ||
    url.search ||
    url.hash
  ) {
    throw new ExnessApiError("The Gateway host must be an HTTPS Exness API host.");
  }

  return url;
}

function loadSigningKey(value: string): KeyObject {
  const input = value.trim();
  let key: KeyObject;
  if (input.startsWith("-----BEGIN PRIVATE KEY-----")) {
    key = createPrivateKey(input);
  } else {
    if (!/^[0-9a-fA-F]{128}$/.test(input)) {
      throw new ExnessApiError(
        "The signing key must be the Exness 128-character Ed25519 key or an unencrypted PKCS#8 PEM.",
      );
    }
    const raw = Buffer.from(input, "hex");
    key = createPrivateKey({
      key: Buffer.concat([
        Buffer.from("302e020100300506032b657004220420", "hex"),
        raw.subarray(0, 32),
      ]),
      format: "der",
      type: "pkcs8",
    });
    const publicJwk = createPublicKey(key).export({ format: "jwk" });
    if (!Buffer.from(publicJwk.x ?? "", "base64url").equals(raw.subarray(32))) {
      throw new ExnessApiError("The Exness signing key is incomplete or does not match.");
    }
  }

  if (key.asymmetricKeyType !== "ed25519") {
    throw new ExnessApiError("The Exness signing key must use Ed25519.");
  }
  return key;
}

function signedGetHeaders(
  apiKeyId: string,
  privateKey: KeyObject,
  pathWithQuery: string,
): Record<string, string> {
  const timestamp = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      api_key: apiKeyId,
      idempotency_key: "",
      timestamp,
      sign_version: 1,
      method: "GET",
      path: pathWithQuery,
      body_hash: createHash("sha256").update(Buffer.alloc(0)).digest("base64url"),
    }),
    "utf8",
  );

  return {
    "EXN-API-KEY": apiKeyId,
    "EXN-IDEMPOTENCY-KEY": "",
    "EXN-TIMESTAMP": String(timestamp),
    "EXN-SIGN-VERSION": "1",
    "EXN-DATA": payload.toString("base64url"),
    "EXN-SIGN": sign(null, payload, privateKey).toString("base64url"),
    "User-Agent": "CB read-only account monitor",
    Accept: "application/json",
  };
}

async function signedGet<T>(
  baseUrl: string,
  apiKeyId: string,
  privateKey: KeyObject,
  pathWithQuery: string,
): Promise<T> {
  const base = validateExnessUrl(baseUrl);
  const response = await fetch(new URL(pathWithQuery, base), {
    method: "GET",
    headers: signedGetHeaders(apiKeyId, privateKey, pathWithQuery),
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
  });

  if (response.status < 200 || response.status >= 300) {
    throw new ExnessApiError("Exness did not accept the signed request.", response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ExnessApiError("Exness returned an unreadable response.", response.status);
  }
}

async function discoverAccessPoint(
  credentials: Omit<ExnessCredentials, "accessPoint">,
  privateKey: KeyObject,
): Promise<string> {
  const path = `/v1/trading/access-point?account_id=${encodeURIComponent(credentials.accountId)}`;
  const response = asObject(
    await signedGet<unknown>(credentials.gatewayHost, credentials.apiKeyId, privateKey, path),
  );
  const accessPoint = asNullableString(response.access_point);
  if (!accessPoint) throw new ExnessApiError("Exness did not return an Access Point.");
  return validateExnessUrl(accessPoint).origin;
}

function blankAccount(): CBExnessAccount {
  return {
    connected: false,
    isDemo: null,
    accountType: null,
    accountName: null,
    accountIdLastFour: null,
    currency: null,
    balance: null,
    equity: null,
    freeMargin: null,
    usedMargin: null,
    todayRealizedPL: null,
    todayUnrealizedPL: null,
    openPositionCount: null,
    snapshotAvailable: false,
  };
}

export async function verifyExnessConnection(
  input: Omit<ExnessCredentials, "accessPoint">,
): Promise<{ credentials: ExnessCredentials; account: CBExnessAccount }> {
  if (!/^[0-9]{1,20}$/.test(input.accountId)) {
    throw new ExnessApiError("The Exness account number must contain 1 to 20 digits.");
  }
  if (!input.apiKeyId.trim() || input.apiKeyId.length > 256) {
    throw new ExnessApiError("Enter the API key ID from Exness.");
  }

  const gatewayHost = validateExnessUrl(input.gatewayHost).origin;
  const privateKey = loadSigningKey(input.privateKey);
  const accessPoint = await discoverAccessPoint(
    { ...input, gatewayHost },
    privateKey,
  );
  const credentials: ExnessCredentials = {
    ...input,
    gatewayHost,
    accessPoint,
  };
  const account = await readExnessAccount(credentials, privateKey);
  return { credentials, account };
}

export async function readExnessAccount(
  credentials: ExnessCredentials,
  existingKey?: KeyObject,
): Promise<CBExnessAccount> {
  const privateKey = existingKey ?? loadSigningKey(credentials.privateKey);
  const base = validateExnessUrl(credentials.accessPoint);
  const accountPath = `/v1/configuration/accounts/${encodeURIComponent(credentials.accountId)}/account`;
  const accountData = asObject(
    await signedGet<unknown>(base.origin, credentials.apiKeyId, privateKey, accountPath),
  ) as ExnessAccountDetails;

  let snapshot: ExnessSnapshot | null = null;
  const snapshotPath = `/v1/trading/accounts/${encodeURIComponent(credentials.accountId)}/snapshot`;
  try {
    snapshot = asObject(
      await signedGet<unknown>(base.origin, credentials.apiKeyId, privateKey, snapshotPath),
    ) as ExnessSnapshot;
  } catch {
    // Some accounts disable trading snapshots. Account identity remains verified,
    // but unavailable metrics stay null instead of being estimated.
    snapshot = null;
  }

  const accountState = snapshot?.account_state;
  const openPositions = Array.isArray(snapshot?.positions)
    ? snapshot.positions.filter((position) => position?.state === "open").length
    : null;
  const isDemo = typeof accountData.is_demo === "boolean" ? accountData.is_demo : null;

  return {
    connected: true,
    isDemo,
    accountType: asNullableString(accountData.account_type),
    accountName: asNullableString(accountData.account_name),
    accountIdLastFour:
      typeof accountData.account_id === "string"
        ? accountData.account_id.slice(-4)
        : credentials.accountId.slice(-4),
    currency: asNullableString(accountData.settings?.currency),
    balance: asNullableNumber(accountState?.balance),
    equity: asNullableNumber(accountState?.equity),
    // Exness does not include free margin, realized P/L, or floating P/L in this
    // snapshot schema. Keep them null rather than deriving or inventing values.
    freeMargin: null,
    usedMargin: asNullableNumber(accountState?.used_margin),
    todayRealizedPL: null,
    todayUnrealizedPL: null,
    openPositionCount: openPositions,
    snapshotAvailable: snapshot !== null,
  };
}

function signedRequestHeaders(
  method: "GET" | "POST" | "DELETE",
  apiKeyId: string,
  privateKey: KeyObject,
  pathWithQuery: string,
  bodyBytes: Buffer,
  idempotencyKey: string,
): Record<string, string> {
  const timestamp = Date.now();
  const payload = Buffer.from(
    JSON.stringify({
      api_key: apiKeyId,
      idempotency_key: idempotencyKey,
      timestamp,
      sign_version: 1,
      method,
      path: pathWithQuery,
      body_hash: createHash("sha256").update(bodyBytes).digest("base64url"),
    }),
    "utf8",
  );

  return {
    "EXN-API-KEY": apiKeyId,
    "EXN-IDEMPOTENCY-KEY": idempotencyKey,
    "EXN-TIMESTAMP": String(timestamp),
    "EXN-SIGN-VERSION": "1",
    "EXN-DATA": payload.toString("base64url"),
    "EXN-SIGN": sign(null, payload, privateKey).toString("base64url"),
    "User-Agent": "CB cloud trader",
    Accept: "application/json",
    ...(bodyBytes.length > 0 ? { "Content-Type": "application/json" } : {}),
  };
}

async function signedMutate<T>(
  method: "POST" | "DELETE",
  baseUrl: string,
  apiKeyId: string,
  privateKey: KeyObject,
  pathWithQuery: string,
  body?: Record<string, unknown>,
): Promise<T> {
  const base = validateExnessUrl(baseUrl);
  const bodyBytes = body ? Buffer.from(JSON.stringify(body), "utf8") : Buffer.alloc(0);
  const idempotencyKey = `cb-${randomUUID()}`;
  const response = await fetch(new URL(pathWithQuery, base), {
    method,
    headers: signedRequestHeaders(method, apiKeyId, privateKey, pathWithQuery, bodyBytes, idempotencyKey),
    body: bodyBytes.length > 0 ? bodyBytes : undefined,
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (response.status < 200 || response.status >= 300) {
    const detail =
      parsed && typeof parsed === "object" && "message" in parsed && typeof (parsed as { message?: unknown }).message === "string"
        ? (parsed as { message: string }).message
        : parsed && typeof parsed === "object" && "error" in parsed && typeof (parsed as { error?: unknown }).error === "string"
          ? (parsed as { error: string }).error
          : text.slice(0, 200) || `Exness returned HTTP ${response.status}`;
    throw new ExnessApiError(detail, response.status);
  }

  return parsed as T;
}

export async function readExnessPositions(
  credentials: ExnessCredentials,
): Promise<ExnessLivePosition[]> {
  const privateKey = loadSigningKey(credentials.privateKey);
  const base = validateExnessUrl(credentials.accessPoint);
  const snapshotPath = `/v1/trading/accounts/${encodeURIComponent(credentials.accountId)}/snapshot`;
  const snapshot = asObject(
    await signedGet<unknown>(base.origin, credentials.apiKeyId, privateKey, snapshotPath),
  ) as ExnessSnapshot;

  const rawPositions = Array.isArray(snapshot.positions) ? snapshot.positions : [];
  return rawPositions
    .filter((p) => p?.state === "open")
    .map((p) => ({
      ticket: String(p.position_id ?? p.id ?? ""),
      symbol: asNullableString(p.instrument) ?? asNullableString(p.symbol) ?? "UNKNOWN",
      type: String(p.side ?? "").toLowerCase() === "sell" ? "SELL" : "BUY",
      volume: asNullableNumber(p.volume) ?? 0,
      openPrice: asNullableNumber(p.open_price),
      currentPrice: asNullableNumber(p.current_price),
      profit: asNullableNumber(p.profit),
      openTime: asNullableString(p.open_time) ?? "",
    }));
}

export async function executeExnessTestTrade(
  credentials: ExnessCredentials,
  requestedInstrument = "BTCUSD",
): Promise<{
  ok: boolean;
  instrument: string;
  operationId: string | null;
  positionId: string | null;
  closed: boolean;
  message: string;
}> {
  const privateKey = loadSigningKey(credentials.privateKey);
  const base = validateExnessUrl(credentials.accessPoint);
  const account = await readExnessAccount(credentials, privateKey);

  if (account.balance !== null && account.balance <= 0) {
    throw new ExnessApiError(
      `Account ••••${account.accountIdLastFour ?? ""} (${account.accountName ?? "Exness"}) has 0.00 ${account.currency ?? ""} balance. Add funds or switch EXNESS_ACCOUNT_ID to a funded Exness API demo account before opening a trade.`,
      422,
    );
  }

  const candidates =
    account.accountType === "Cent"
      ? [requestedInstrument, `${requestedInstrument.replace(/[cm]$/i, "")}c`, `${requestedInstrument.replace(/[cm]$/i, "")}m`, requestedInstrument.replace(/[cm]$/i, "")]
      : [requestedInstrument, `${requestedInstrument.replace(/[cm]$/i, "")}m`, requestedInstrument.replace(/[cm]$/i, "")];
  const uniqueCandidates = [...new Set(candidates)];

  let openAck: Record<string, unknown> | null = null;
  let usedInstrument = uniqueCandidates[0];
  let lastErr: unknown = null;

  const openPath = `/v1/trading/accounts/${encodeURIComponent(credentials.accountId)}/positions`;
  for (const instrument of uniqueCandidates) {
    try {
      openAck = asObject(
        await signedMutate<unknown>("POST", base.origin, credentials.apiKeyId, privateKey, openPath, {
          instrument,
          side: "buy",
          volume: "0.01",
          comment: "CB test trade",
        }),
      );
      usedInstrument = instrument;
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!openAck) {
    throw lastErr instanceof Error ? lastErr : new ExnessApiError("Exness rejected the test order.", 422);
  }

  const operationId = asNullableString(openAck.operation_id);
  let positionId: string | null = null;

  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const positions = await readExnessPositions(credentials);
    const match = positions.find(
      (p) => p.symbol.toLowerCase() === usedInstrument.toLowerCase(),
    );
    if (match?.ticket) {
      positionId = match.ticket;
      break;
    }
  }

  let closed = false;
  if (positionId) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const closePath = `/v1/trading/accounts/${encodeURIComponent(credentials.accountId)}/positions/${encodeURIComponent(positionId)}`;
    await signedMutate<unknown>("DELETE", base.origin, credentials.apiKeyId, privateKey, closePath);
    closed = true;
  }

  return {
    ok: true,
    instrument: usedInstrument,
    operationId,
    positionId,
    closed,
    message: closed
      ? `Opened and closed 0.01 ${usedInstrument} via Exness Cloud API (position #${positionId}).`
      : `Exness accepted the 0.01 ${usedInstrument} order (operation ${operationId ?? "pending"}). Refresh positions to verify fill.`,
  };
}

export { blankAccount, validateExnessUrl };
