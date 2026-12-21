export interface OhlcCandle {
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface StrategyVote {
  name: string;
  vote: "BUY" | "SELL" | "WAIT";
}

export interface MultiStrategyAnalysis {
  symbol: string;
  confluence: number;
  bias: "BUY" | "SELL" | "WAIT";
  ema9: number | null;
  ema21: number | null;
  rsi14: number | null;
  atr14: number | null;
  signals: StrategyVote[];
  statusText: string;
}

function emaSeries(values: number[], period: number): number[] {
  if (values.length < period) return [];
  const k = 2 / (period + 1);
  const out: number[] = [];
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out.push(ema);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out.push(ema);
  }
  return out;
}

function calcRsi(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  return Number((100 - 100 / (1 + avgGain / avgLoss)).toFixed(1));
}

function calcAtr(candles: OhlcCandle[], period = 14): number | null {
  if (candles.length < period + 1) return null;
  let sum = 0;
  for (let i = candles.length - period; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    sum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  return Number((sum / period).toFixed(3));
}

function calcBollinger(closes: number[], period = 20): { upper: number; mid: number; lower: number } | null {
  if (closes.length < period) return null;
  const slice = closes.slice(-period);
  const mid = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((sum, x) => sum + (x - mid) ** 2, 0) / period;
  const sd = Math.sqrt(variance);
  return { upper: mid + 2 * sd, mid, lower: mid - 2 * sd };
}

function calcMacdHistogram(closes: number[]): { hist: number; prevHist: number } | null {
  if (closes.length < 36) return null;
  const fast = emaSeries(closes, 12);
  const slow = emaSeries(closes, 26);
  const offset = fast.length - slow.length;
  const macdLine = slow.map((s, idx) => fast[idx + offset] - s);
  const signal = emaSeries(macdLine, 9);
  if (signal.length < 2) return null;
  const sigOffset = macdLine.length - signal.length;
  const lastIdx = signal.length - 1;
  const hist = macdLine[lastIdx + sigOffset] - signal[lastIdx];
  const prevHist = macdLine[lastIdx - 1 + sigOffset] - signal[lastIdx - 1];
  return { hist, prevHist };
}

export function evaluateAllInOneStrategies(
  symbol: string,
  candles: OhlcCandle[],
): MultiStrategyAnalysis {
  if (candles.length < 36) {
    return {
      symbol,
      confluence: 0,
      bias: "WAIT",
      ema9: null,
      ema21: null,
      rsi14: null,
      atr14: null,
      signals: [
        { name: "EMA", vote: "WAIT" },
        { name: "RSI", vote: "WAIT" },
        { name: "MACD", vote: "WAIT" },
        { name: "BB", vote: "WAIT" },
        { name: "PA", vote: "WAIT" },
      ],
      statusText: `Loading live ${symbol} candles…`,
    };
  }

  const closes = candles.map((c) => c.close);
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];

  const ema9Arr = emaSeries(closes, 9);
  const ema21Arr = emaSeries(closes, 21);
  const ema50Arr = emaSeries(closes, Math.min(50, closes.length - 1));
  const ema9 = Number(ema9Arr[ema9Arr.length - 1].toFixed(3));
  const ema21 = Number(ema21Arr[ema21Arr.length - 1].toFixed(3));
  const ema50 = ema50Arr.length ? ema50Arr[ema50Arr.length - 1] : ema21;

  const rsi14 = calcRsi(closes, 14);
  const atr14 = calcAtr(candles, 14);
  const bb = calcBollinger(closes, 20);
  const macd = calcMacdHistogram(closes);

  // 1. EMA Trend Alignment (EMA9 vs EMA21 + macro EMA50 confirmation)
  const emaVote: "BUY" | "SELL" | "WAIT" =
    ema9 > ema21 && last.close >= ema50
      ? "BUY"
      : ema9 < ema21 && last.close <= ema50
        ? "SELL"
        : "WAIT";

  // 2. RSI Momentum Zone (avoid chasing overbought > 70 or oversold < 30)
  const rsiVote: "BUY" | "SELL" | "WAIT" =
    rsi14 !== null && rsi14 >= 51 && rsi14 <= 68
      ? "BUY"
      : rsi14 !== null && rsi14 <= 49 && rsi14 >= 32
        ? "SELL"
        : "WAIT";

  // 3. MACD Histogram Direction & Acceleration
  const macdVote: "BUY" | "SELL" | "WAIT" =
    macd && macd.hist > 0 && macd.hist >= macd.prevHist
      ? "BUY"
      : macd && macd.hist < 0 && macd.hist <= macd.prevHist
        ? "SELL"
        : "WAIT";

  // 4. Bollinger Band Structure (trend side of mid-band with room before extreme band)
  const bbVote: "BUY" | "SELL" | "WAIT" =
    bb && last.close > bb.mid && last.close < bb.upper - (bb.upper - bb.mid) * 0.1
      ? "BUY"
      : bb && last.close < bb.mid && last.close > bb.lower + (bb.mid - bb.lower) * 0.1
        ? "SELL"
        : "WAIT";

  // 5. Price Action Confirmation (candle direction + close vs prior close)
  const paVote: "BUY" | "SELL" | "WAIT" =
    last.close > last.open && last.close >= prev.close
      ? "BUY"
      : last.close < last.open && last.close <= prev.close
        ? "SELL"
        : "WAIT";

  const signals: StrategyVote[] = [
    { name: "EMA", vote: emaVote },
    { name: "RSI", vote: rsiVote },
    { name: "MACD", vote: macdVote },
    { name: "BB", vote: bbVote },
    { name: "PA", vote: paVote },
  ];

  const buyCount = signals.filter((s) => s.vote === "BUY").length;
  const sellCount = signals.filter((s) => s.vote === "SELL").length;
  const bestCount = Math.max(buyCount, sellCount);
  const confluence = bestCount * 20;

  // Enter on strong 3/5 (60%) or 4-5/5 (80-100%) alignment; when auto-scanning 6 pairs, highest confluence wins first
  const bias: "BUY" | "SELL" | "WAIT" =
    buyCount >= 3 && buyCount > sellCount
      ? "BUY"
      : sellCount >= 3 && sellCount > buyCount
        ? "SELL"
        : "WAIT";

  const statusText =
    bias === "WAIT"
      ? `Scanning ${symbol} · ${bestCount}/5 strategies (${confluence}%) — waiting for clean setup`
      : `${bestCount >= 4 ? "Strong" : "Active"} ${bias} setup on ${symbol} (${bestCount}/5 strategies · ${confluence}%)`;

  return {
    symbol,
    confluence,
    bias,
    ema9,
    ema21,
    rsi14,
    atr14,
    signals,
    statusText,
  };
}
