type DerivSocket = {
  addEventListener(
    type: "open",
    listener: () => void,
  ): void;
  addEventListener(
    type: "message",
    listener: (event: { data: unknown }) => void,
  ): void;
  addEventListener(
    type: "error" | "close",
    listener: () => void,
  ): void;
  send(data: string): void;
  close(): void;
};

type DerivResponse = {
  req_id?: number;
  msg_type?: string;
  error?: { code?: string; message?: string };
  pip_size?: number;
  history?: {
    prices?: Array<number | string>;
    times?: Array<number | string>;
  };
  proposal?: {
    ask_price?: number;
    payout?: number;
  };
};

interface Tick {
  time: number;
  price: number;
  digit: number;
}

interface QuoteSet {
  payouts: number[];
  asks: number[];
  capturedAt: string;
}

interface Trade {
  time: number;
  selectedDigit: number;
  outcomeDigit: number;
  payout: number;
  pnl: number;
}

interface RuleResult {
  rule: string;
  trades: Trade[];
  evaluatedEntries: number;
}

const DERIV_PUBLIC_WS = "wss://api.derivws.com/trading/v1/options/ws/public";
const SYMBOLS = ["R_75", "R_100", "1HZ15V"] as const;
const PAGE_SIZE = 2_000;
const DEFAULT_TICK_COUNT = 20_000;
const STAKE_USD = 1;
const COOLDOWN_SECONDS = 5;
const MIN_SESSION_TICKS = 20;
const HISTORY_WINDOW = 100;
const RECENT_WINDOW = 20;
const BOOTSTRAP_REPLICATES = 2_000;
const BOOTSTRAP_BLOCK_SIZE = 20;

class DerivPublicClient {
  private readonly socket: DerivSocket;
  private readonly ready: Promise<void>;
  private nextRequestId = 1;
  private readonly pending = new Map<
    number,
    {
      resolve: (response: DerivResponse) => void;
      reject: (error: Error) => void;
      timeout: ReturnType<typeof setTimeout>;
    }
  >();

  constructor() {
    const SocketConstructor = (
      globalThis as unknown as {
        WebSocket?: new (url: string) => DerivSocket;
      }
    ).WebSocket;
    if (!SocketConstructor) {
      throw new Error("Node.js WebSocket support is required (use Node 22 or newer).");
    }

    this.socket = new SocketConstructor(DERIV_PUBLIC_WS);
    this.ready = new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve);
      this.socket.addEventListener("error", () => {
        reject(new Error("Could not connect to Deriv's public WebSocket."));
        this.failPending("Deriv public WebSocket connection failed.");
      });
      this.socket.addEventListener("close", () => {
        this.failPending("Deriv public WebSocket closed unexpectedly.");
      });
    });

    this.socket.addEventListener("message", (event) => {
      let response: DerivResponse;
      try {
        response = JSON.parse(String(event.data)) as DerivResponse;
      } catch {
        return;
      }
      const requestId = Number(response.req_id);
      const pending = this.pending.get(requestId);
      if (!pending) return;
      clearTimeout(pending.timeout);
      this.pending.delete(requestId);
      pending.resolve(response);
    });
  }

  async request(
    payload: Record<string, unknown>,
    timeoutMs = 12_000,
  ): Promise<DerivResponse> {
    await this.ready;
    const requestId = this.nextRequestId++;

    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`Deriv request ${requestId} timed out.`));
      }, timeoutMs);
      this.pending.set(requestId, { resolve, reject, timeout });

      try {
        this.socket.send(JSON.stringify({ ...payload, req_id: requestId }));
      } catch {
        clearTimeout(timeout);
        this.pending.delete(requestId);
        reject(new Error(`Could not send Deriv request ${requestId}.`));
      }
    });
  }

  close() {
    this.socket.close();
  }

  private failPending(message: string) {
    for (const [requestId, pending] of this.pending) {
      clearTimeout(pending.timeout);
      pending.reject(new Error(`${message} (request ${requestId})`));
    }
    this.pending.clear();
  }
}

function throwIfDerivError(response: DerivResponse, context: string): void {
  if (response.error) {
    const code = response.error.code ? ` ${response.error.code}` : "";
    const message = response.error.message ?? "Deriv returned an error.";
    throw new Error(`${context}:${code} ${message}`);
  }
}

function getRequestedTickCount(): number {
  const arg = process.argv.find((value) => value.startsWith("--ticks="));
  if (!arg) return DEFAULT_TICK_COUNT;
  const count = Number(arg.slice("--ticks=".length));
  if (!Number.isInteger(count) || count < 2_000 || count > 100_000) {
    throw new Error("--ticks must be an integer between 2000 and 100000.");
  }
  return count;
}

function tickFromPrice(
  priceValue: number | string,
  timeValue: number | string,
  pipSize: number,
): Tick | null {
  const price = Number(priceValue);
  const time = Number(timeValue);
  if (!Number.isFinite(price) || !Number.isFinite(time)) return null;
  const formatted = price.toFixed(pipSize);
  const digit = Number(formatted[formatted.length - 1]);
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return null;
  return { time, price, digit };
}

async function fetchTicks(
  client: DerivPublicClient,
  symbol: string,
  requestedCount: number,
): Promise<{ ticks: Tick[]; pages: number; pipSize: number }> {
  let end: number | "latest" = "latest";
  let boundaryTime: number | null = null;
  let totalCollected = 0;
  let pipSize: number | null = null;
  const pages: Tick[][] = [];

  while (totalCollected < requestedCount) {
    const response = await client.request({
      ticks_history: symbol,
      count: PAGE_SIZE,
      end,
      style: "ticks",
    });
    throwIfDerivError(response, `${symbol} tick history`);

    const prices = response.history?.prices;
    const times = response.history?.times;
    if (!Array.isArray(prices) || !Array.isArray(times) || prices.length !== times.length) {
      throw new Error(`${symbol} returned incomplete tick history.`);
    }
    if (prices.length === 0) break;

    const pagePipSize = Number(response.pip_size);
    if (!Number.isInteger(pagePipSize) || pagePipSize < 0 || pagePipSize > 10) {
      throw new Error(`${symbol} returned an invalid pip size.`);
    }
    if (pipSize !== null && pipSize !== pagePipSize) {
      throw new Error(`${symbol} pip size changed while paging tick history.`);
    }
    pipSize = pagePipSize;

    const rawPage = prices
      .map((price, index) => tickFromPrice(price, times[index]!, pagePipSize))
      .filter((tick): tick is Tick => tick !== null);
    const page: Tick[] = boundaryTime === null
      ? rawPage
      : rawPage.filter((tick) => tick.time < boundaryTime!);
    if (page.length === 0) break;

    pages.unshift(page);
    totalCollected += page.length;
    const nextBoundary = page[0]!.time;
    boundaryTime = nextBoundary;
    end = nextBoundary;
  }

  const ticks = pages.flat().slice(-requestedCount);
  if (ticks.length < requestedCount) {
    throw new Error(
      `${symbol} supplied ${ticks.length} usable ticks; ${requestedCount} were requested.`,
    );
  }
  if (pipSize === null) throw new Error(`${symbol} returned no tick data.`);
  return { ticks, pages: pages.length, pipSize };
}

async function fetchQuotes(
  client: DerivPublicClient,
  symbol: string,
): Promise<QuoteSet> {
  const capturedAt = new Date().toISOString();
  const payouts: number[] = [];
  const asks: number[] = [];

  for (let digit = 0; digit < 10; digit++) {
    const response = await client.request({
      proposal: 1,
      amount: STAKE_USD,
      basis: "stake",
      contract_type: "DIGITMATCH",
      barrier: String(digit),
      currency: "USD",
      underlying_symbol: symbol,
      duration: 1,
      duration_unit: "t",
    });
    throwIfDerivError(response, `${symbol} digit ${digit} quote`);

    const ask = Number(response.proposal?.ask_price);
    const payout = Number(response.proposal?.payout);
    if (!Number.isFinite(ask) || !Number.isFinite(payout) || ask <= 0 || payout <= 0) {
      throw new Error(`${symbol} digit ${digit} returned an invalid proposal quote.`);
    }
    asks.push(ask);
    payouts.push(payout);
  }

  return { payouts, asks, capturedAt };
}

function chooseDigits(history: Tick[]): {
  coldest: number;
  hottest: number;
  coldestCount: number;
  recentColdCount: number;
  frequencyLimit: number;
  signalReady: boolean;
} {
  const counts = Array<number>(10).fill(0);
  const recentCounts = Array<number>(10).fill(0);
  const recent = history.slice(-RECENT_WINDOW);
  for (const tick of history) counts[tick.digit] += 1;
  for (const tick of recent) recentCounts[tick.digit] += 1;

  let coldest = 0;
  let hottest = 0;
  for (let digit = 1; digit < 10; digit++) {
    if (
      counts[digit]! < counts[coldest]! ||
      (counts[digit] === counts[coldest] &&
        recentCounts[digit]! < recentCounts[coldest]!)
    ) {
      coldest = digit;
    }
    if (counts[digit]! > counts[hottest]!) hottest = digit;
  }

  const frequencyLimit =
    history.length >= HISTORY_WINDOW
      ? 8
      : Math.max(1, Math.floor(history.length * 0.08));
  const coldestCount = counts[coldest]!;
  const recentColdCount = recentCounts[coldest]!;

  return {
    coldest,
    hottest,
    coldestCount,
    recentColdCount,
    frequencyLimit,
    signalReady:
      history.length >= MIN_SESSION_TICKS &&
      coldestCount <= frequencyLimit &&
      recentColdCount <= 1,
  };
}

type RuleMode =
  | "current"
  | "no_recent_gate"
  | "coldest_always"
  | "hottest_diagnostic";

function evaluateRule(
  ticks: Tick[],
  payouts: number[],
  mode: RuleMode,
  ruleName: string,
): RuleResult {
  const trades: Trade[] = [];
  let lastTradeTime = Number.NEGATIVE_INFINITY;
  let evaluatedEntries = 0;

  for (let index = 0; index < ticks.length - 1; index++) {
    const decisionTick = ticks[index]!;
    if (decisionTick.time - lastTradeTime < COOLDOWN_SECONDS) continue;
    const history = ticks.slice(
      Math.max(0, index - HISTORY_WINDOW + 1),
      index + 1,
    );
    if (history.length < MIN_SESSION_TICKS) continue;
    evaluatedEntries += 1;

    const selection = chooseDigits(history);
    let selectedDigit: number | null = null;
    if (mode === "current" && selection.signalReady) {
      selectedDigit = selection.coldest;
    } else if (
      mode === "no_recent_gate" &&
      selection.coldestCount <= selection.frequencyLimit
    ) {
      selectedDigit = selection.coldest;
    } else if (mode === "coldest_always") {
      selectedDigit = selection.coldest;
    } else if (mode === "hottest_diagnostic") {
      selectedDigit = selection.hottest;
    }

    if (selectedDigit === null) continue;

    const outcomeDigit = ticks[index + 1]!.digit;
    const payout = payouts[selectedDigit]!;
    const won = outcomeDigit === selectedDigit;
    trades.push({
      time: decisionTick.time,
      selectedDigit,
      outcomeDigit,
      payout,
      pnl: Number((won ? payout - STAKE_USD : -STAKE_USD).toFixed(2)),
    });
    lastTradeTime = decisionTick.time;
  }

  return { rule: ruleName, trades, evaluatedEntries };
}

function seededRandom(seedText: string): () => number {
  let seed = 2_166_136_261;
  for (const char of seedText) {
    seed = Math.imul(seed ^ char.charCodeAt(0), 16_777_619);
  }
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4_294_967_296;
  };
}

function evaluateUniformOnSameEntries(
  baseline: RuleResult,
  payouts: number[],
  seedText: string,
): RuleResult {
  const random = seededRandom(seedText);
  const trades = baseline.trades.map((entry) => {
    const selectedDigit = Math.floor(random() * 10);
    const payout = payouts[selectedDigit]!;
    const won = entry.outcomeDigit === selectedDigit;
    return {
      ...entry,
      selectedDigit,
      payout,
      pnl: Number((won ? payout - STAKE_USD : -STAKE_USD).toFixed(2)),
    };
  });
  return {
    rule: "Uniform random digit on same entries",
    trades,
    evaluatedEntries: baseline.evaluatedEntries,
  };
}

function wilsonInterval(wins: number, trades: number): [number, number] | null {
  if (trades === 0) return null;
  const z = 1.959963984540054;
  const observed = wins / trades;
  const denominator = 1 + (z * z) / trades;
  const center = (observed + (z * z) / (2 * trades)) / denominator;
  const margin =
    (z *
      Math.sqrt(
        (observed * (1 - observed)) / trades +
          (z * z) / (4 * trades * trades),
      )) /
    denominator;
  return [Math.max(0, center - margin), Math.min(1, center + margin)];
}

function movingBlockBootstrapInterval(
  returns: number[],
  seedText: string,
): [number, number] | null {
  if (returns.length < 2) return null;
  const random = seededRandom(seedText);
  const means: number[] = [];

  for (let replicate = 0; replicate < BOOTSTRAP_REPLICATES; replicate++) {
    let total = 0;
    let sampled = 0;
    while (sampled < returns.length) {
      const start = Math.floor(random() * returns.length);
      const blockLength = Math.min(
        BOOTSTRAP_BLOCK_SIZE,
        returns.length - sampled,
      );
      for (let offset = 0; offset < blockLength; offset++) {
        total += returns[(start + offset) % returns.length]!;
      }
      sampled += blockLength;
    }
    means.push(total / returns.length);
  }

  means.sort((a, b) => a - b);
  const lower = means[Math.floor((means.length - 1) * 0.025)]!;
  const upper = means[Math.ceil((means.length - 1) * 0.975)]!;
  return [lower, upper];
}

function maxDrawdown(returns: number[]): number {
  let cumulative = 0;
  let peak = 0;
  let drawdown = 0;
  for (const value of returns) {
    cumulative += value;
    peak = Math.max(peak, cumulative);
    drawdown = Math.max(drawdown, peak - cumulative);
  }
  return drawdown;
}

function maximumLossStreak(trades: Trade[]): number {
  let current = 0;
  let maximum = 0;
  for (const trade of trades) {
    if (trade.pnl < 0) {
      current += 1;
      maximum = Math.max(maximum, current);
    } else {
      current = 0;
    }
  }
  return maximum;
}

function formatPercent(value: number | null): string {
  return value === null ? "—" : `${(value * 100).toFixed(2)}%`;
}

function formatInterval(
  interval: [number, number] | null,
  percent = false,
): string {
  if (!interval) return "—";
  const format = percent
    ? (value: number) => `${(value * 100).toFixed(2)}%`
    : (value: number) => `$${value.toFixed(4)}`;
  return `${format(interval[0])}–${format(interval[1])}`;
}

function calculateMetrics(result: RuleResult, seedText: string) {
  const trades = result.trades;
  const wins = trades.filter((trade) => trade.pnl > 0).length;
  const returns = trades.map((trade) => trade.pnl);
  const totalPayout = trades.reduce((sum, trade) => sum + trade.payout, 0);
  const totalStake = trades.length * STAKE_USD;
  const totalPnl = returns.reduce((sum, value) => sum + value, 0);
  const rateInterval = wilsonInterval(wins, trades.length);
  const expectancyInterval = movingBlockBootstrapInterval(returns, seedText);

  return {
    trades: trades.length,
    evaluatedEntries: result.evaluatedEntries,
    wins,
    losses: trades.length - wins,
    winRate: trades.length > 0 ? wins / trades.length : null,
    winRateInterval: rateInterval,
    breakEvenRate: totalPayout > 0 ? totalStake / totalPayout : null,
    expectancy: trades.length > 0 ? totalPnl / trades.length : null,
    expectancyInterval,
    drawdown: maxDrawdown(returns),
    lossStreak: maximumLossStreak(trades),
  };
}

function unixIso(value: number): string {
  return new Date(value * 1000).toISOString();
}

function buildReport(
  requestedTickCount: number,
  tickData: Map<string, { ticks: Tick[]; pages: number; pipSize: number }>,
  quoteData: Map<string, QuoteSet>,
): string {
  const generatedAt = new Date().toISOString();
  const rows: string[] = [];
  const quoteRows: string[] = [];
  const sampleRows: string[] = [];

  for (const symbol of SYMBOLS) {
    const data = tickData.get(symbol)!;
    const quotes = quoteData.get(symbol)!;
    const averagePayout =
      quotes.payouts.reduce((sum, value) => sum + value, 0) /
      quotes.payouts.length;
    const minimumPayout = Math.min(...quotes.payouts);
    const maximumPayout = Math.max(...quotes.payouts);
    const effectiveBreakEven = STAKE_USD / averagePayout;
    quoteRows.push(
      `| ${symbol} | ${quotes.capturedAt} | $${STAKE_USD.toFixed(2)} | $${averagePayout.toFixed(2)} ($${minimumPayout.toFixed(2)}–$${maximumPayout.toFixed(2)}) | ${formatPercent(effectiveBreakEven)} |`,
    );
    sampleRows.push(
      `| ${symbol} | ${data.ticks.length.toLocaleString()} | ${data.pages} | ${data.pipSize} | ${unixIso(data.ticks[0]!.time)} | ${unixIso(data.ticks.at(-1)!.time)} |`,
    );

    const splitIndex = Math.floor(data.ticks.length * 0.6);
    const segments = [
      { label: "Train (first 60%)", ticks: data.ticks.slice(0, splitIndex) },
      { label: "Holdout (last 40%)", ticks: data.ticks.slice(splitIndex) },
    ];

    for (const segment of segments) {
      const current = evaluateRule(
        segment.ticks,
        quotes.payouts,
        "current",
        "Current coldest + both gates",
      );
      const randomBaseline = evaluateUniformOnSameEntries(
        current,
        quotes.payouts,
        `${symbol}:${segment.label}:uniform`,
      );
      const results = [
        current,
        randomBaseline,
        evaluateRule(
          segment.ticks,
          quotes.payouts,
          "no_recent_gate",
          "Coldest + frequency gate only",
        ),
        evaluateRule(
          segment.ticks,
          quotes.payouts,
          "coldest_always",
          "Coldest, no entry gates",
        ),
        evaluateRule(
          segment.ticks,
          quotes.payouts,
          "hottest_diagnostic",
          "Hottest, diagnostic only",
        ),
      ];

      for (const result of results) {
        const metrics = calculateMetrics(
          result,
          `${symbol}:${segment.label}:${result.rule}:bootstrap`,
        );
        rows.push(
          `| ${symbol} | ${segment.label} | ${result.rule} | ${metrics.trades} / ${metrics.evaluatedEntries} | ${formatPercent(metrics.winRate)} (${formatInterval(metrics.winRateInterval, true)}) | ${formatPercent(metrics.breakEvenRate)} | ${metrics.expectancy === null ? "—" : `$${metrics.expectancy.toFixed(4)}`} (${formatInterval(metrics.expectancyInterval)}) | $${metrics.drawdown.toFixed(2)} | ${metrics.lossStreak} |`,
        );
      }
    }
  }

  return `# Deriv Digits Matches validation

Generated: ${generatedAt}

## Scope and method

- Public Deriv WebSocket data only; the script never authenticates, buys a contract, or changes account state.
- Markets: R_75, R_100, and 1HZ15V. Contract: one-tick \`DIGITMATCH\`, barriers 0–9.
- Tick digits are extracted from the last decimal place using Deriv's returned \`pip_size\`, matching the app's current extraction.
- Requested ${requestedTickCount.toLocaleString()} ticks per market. The API is paged in chronological order; the first 60% is the train sample and the later 40% is a fresh-history holdout.
- Every decision uses only prior ticks. The outcome is the next tick. A five-second minimum between simulated entries matches the app's current order cooldown.
- The current rule reproduces the app's coldest-digit selector and both gates: at least 20 session ticks, a low-frequency count threshold, and at most one appearance in the most recent 20 ticks.
- The random baseline chooses a seeded uniform digit at the exact same timestamps as the current rule, isolating digit selection from entry timing. Other rows test removing the recent-20 gate, removing both gates, or selecting the hottest digit as a diagnostic.
- Quote snapshot: $1 USD stake, all ten barriers quoted once per market at the timestamps shown below. Historical P&L uses these present-day quotes; it is not a reconstruction of historical payouts.
- Win-rate uncertainty is a 95% Wilson interval. Expectancy uncertainty is a 95% moving-block bootstrap interval (20-trade blocks, ${BOOTSTRAP_REPLICATES.toLocaleString()} seeded resamples). These intervals are estimates, not guarantees.
- The report measures continuous chronological segments without stopping at the bot's session take-profit/stop-loss limits. Drawdown is the maximum peak-to-trough simulated loss on each segment.

## Quote snapshot

| Market | Captured at (UTC) | Stake | Total payout quote (range across digits) | Effective break-even win rate |
|---|---|---:|---:|---:|
${quoteRows.join("\n")}

## Tick samples

| Market | Ticks | Pages | Pip size | First tick (UTC) | Last tick (UTC) |
|---|---:|---:|---:|---|---|
${sampleRows.join("\n")}

## Results

Trades are shown as \`placed / eligible decision points\`. Net expectancy is average profit/loss per trade, using the quoted total payout on a win and loss of the full $1 stake otherwise. Effective break-even is adjusted for the average payout of the digits selected in that row.

| Market | Period | Rule | Trades / eligible | Win rate (95% Wilson CI) | Quoted break-even | Net expectancy / trade (95% block-bootstrap CI) | Max drawdown | Max loss streak |
|---|---|---|---:|---:|---:|---:|---:|---:|
${rows.join("\n")}

## Decision

The current digit-frequency selector is a heuristic, not a prediction model. Do not describe it as AI-predictive or claim a target win rate. A rule has not passed validation unless its later holdout shows positive net expectancy and the 95% block-bootstrap interval stays above zero on adequate samples. Real order entry remains disabled. If the holdout does not meet that bar, keep the strategy Demo-only and experimental.

## Reproduce

\`\`\`sh
pnpm --filter @workspace/scripts run deriv:digit-matches -- --ticks=${requestedTickCount}
\`\`\`
`;
}

async function main() {
  const requestedTickCount = getRequestedTickCount();
  const client = new DerivPublicClient();
  try {
    const tickData = new Map<
      string,
      { ticks: Tick[]; pages: number; pipSize: number }
    >();
    const quoteData = new Map<string, QuoteSet>();

    for (const symbol of SYMBOLS) {
      tickData.set(
        symbol,
        await fetchTicks(client, symbol, requestedTickCount),
      );
      quoteData.set(symbol, await fetchQuotes(client, symbol));
    }

    process.stdout.write(buildReport(requestedTickCount, tickData, quoteData));
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown validation error.";
  process.stderr.write(`Digit Matches validation failed: ${message}\n`);
  process.exitCode = 1;
});
