import { useEffect, useRef } from "react";
import { Activity } from "lucide-react";
import { Reveal } from "./AuroraFX";
import { Frame } from "./ConsolePanel";

/* Real-time TradingView widgets — free embeds, no API key. */

function TVEmbed({
  src,
  config,
  height,
}: {
  src: string;
  config: Record<string, unknown>;
  height: number | string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = "";
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.height = "100%";
    widget.style.width = "100%";
    el.appendChild(widget);
    const script = document.createElement("script");
    script.src = src;
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify(config);
    el.appendChild(script);
    return () => {
      el.innerHTML = "";
    };
  }, [src, JSON.stringify(config), height]);

  return <div className="tradingview-widget-container" ref={ref} style={{ height, width: "100%" }} />;
}

const TICKER_SYMBOLS = [
  { proName: "OANDA:XAUUSD", title: "Gold" },
  { proName: "OANDA:EURUSD", title: "EUR/USD" },
  { proName: "OANDA:GBPJPY", title: "GBP/JPY" },
  { proName: "NASDAQ:NAS100", title: "Nasdaq 100" },
  { proName: "OANDA:US30", title: "Dow 30" },
  { proName: "BINANCE:BTCUSDT", title: "Bitcoin" },
  { proName: "BINANCE:ETHUSDT", title: "Ethereum" },
  { proName: "FX:USDJPY", title: "USD/JPY" },
];

export function TickerTape() {
  return (
    <div className="border-y-2 border-cyan-400/40 bg-black">
      <TVEmbed
        height="100%"
        src="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js"
        config={{
          symbols: TICKER_SYMBOLS,
          showSymbolLogo: true,
          isTransparent: true,
          displayMode: "adaptive",
          colorTheme: "dark",
          locale: "en",
        }}
      />
    </div>
  );
}

export function LiveMarketChart() {
  return (
    <section className="relative px-4 py-20 sm:py-24">
      <div className="mx-auto max-w-5xl">
        <Reveal>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-cyan-400" />
              <div>
                <div className="mono text-[11px] font-bold uppercase tracking-[0.25em] text-cyan-400">// markets</div>
                <h2 className="font-aurora text-2xl font-bold tracking-tight sm:text-3xl">Live Market</h2>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neutral-400">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
              real-time · powered by TradingView
            </span>
          </div>
        </Reveal>

        <Reveal delay={120}>
          <Frame padded={false} className="overflow-hidden">
            <div className="h-[460px] w-full p-2 sm:p-3">
              <TVEmbed
                height={460}
                src="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"
                config={{
                  autosize: true,
                  symbol: "OANDA:XAUUSD",
                  interval: "60",
                  timezone: "Africa/Johannesburg",
                  theme: "dark",
                  style: "1",
                  locale: "en",
                  hide_side_toolbar: false,
                  allow_symbol_change: true,
                  withdateranges: true,
                  details: false,
                  calendar: false,
                  backgroundColor: "rgba(0, 0, 0, 0)",
                  support_host: "https://www.tradingview.com",
                }}
              />
            </div>
          </Frame>
        </Reveal>

        <Reveal delay={180}>
          <Frame padded={false} className="mt-4 overflow-hidden">
            <div className="h-[380px] w-full p-2">
              <TVEmbed
                height={380}
                src="https://s3.tradingview.com/external-embedding/embed-widget-market-overview.js"
                config={{
                  colorTheme: "dark",
                  isTransparent: true,
                  dateRange: "1D",
                  showChart: true,
                  locale: "en",
                  largeChartUrl: "",
                  plotLineColorGrowing: "rgba(0, 240, 255, 1)",
                  plotLineColorFalling: "rgba(244, 63, 94, 1)",
                  gridLineColor: "rgba(255, 255, 255, 0.08)",
                  scaleFontColor: "rgba(255, 255, 255, 0.6)",
                  belowLineFillColorGrowing: "rgba(0, 240, 255, 0.08)",
                  belowLineFillColorFalling: "rgba(244, 63, 94, 0.08)",
                  symbolActiveColor: "rgba(0, 240, 255, 0.2)",
                  tabs: [
                    {
                      title: "Forex & Gold",
                      symbols: [
                        { s: "OANDA:XAUUSD", d: "Gold" },
                        { s: "OANDA:EURUSD", d: "EUR/USD" },
                        { s: "OANDA:GBPJPY", d: "GBP/JPY" },
                        { s: "FX:USDJPY", d: "USD/JPY" },
                      ],
                    },
                    {
                      title: "Crypto",
                      symbols: [
                        { s: "BINANCE:BTCUSDT", d: "Bitcoin" },
                        { s: "BINANCE:ETHUSDT", d: "Ethereum" },
                      ],
                    },
                    {
                      title: "Indices",
                      symbols: [
                        { s: "NASDAQ:NAS100", d: "Nasdaq 100" },
                        { s: "OANDA:US30", d: "Dow 30" },
                        { s: "TVC:SPX", d: "S&P 500" },
                      ],
                    },
                  ],
                }}
              />
            </div>
          </Frame>
        </Reveal>
      </div>
    </section>
  );
}
