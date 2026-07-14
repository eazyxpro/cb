import { useState, useCallback, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { AnalysisCard, type AnalysisResult } from "@/components/scanner/AnalysisCard";
import { ImageLightbox } from "@/components/scanner/ImageLightbox";
import { AuthGate, authHeaders } from "@/components/AuthGate";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RFG Chart Scanner — Scan Any Chart With Your Own Strategy" },
      {
        name: "description",
        content:
          "Drop any chart screenshot — Forex, Gold, Indices, Crypto, Stocks. Auto-detects pair and timeframe, then scans it strictly through your uploaded strategy.",
      },
    ],
  }),
  component: () => (
    <AuthGate>
      <ScannerPage />
    </AuthGate>
  ),
});

interface Slot {
  id: string;
  dataUrl: string;
  mime: string;
}

const STORAGE_KEY = "rfg-scanner-state-v2";

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

type TradingMode = "scalping" | "intraday" | "day" | "swing";
const TRADING_MODES: { id: TradingMode; label: string }[] = [
  { id: "scalping", label: "Scalping" },
  { id: "intraday", label: "Intraday" },
  { id: "day", label: "Day Trading" },
  { id: "swing", label: "Swing" },
];

function ScannerPage() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [tradingMode, setTradingMode] = useState<TradingMode>("scalping");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);

  // Restore where the user left off
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          slots?: Slot[];
          result?: AnalysisResult | null;
          tradingMode?: TradingMode;
        };
        if (saved.slots?.length) setSlots(saved.slots);
        if (saved.result) setResult(saved.result);
        if (saved.tradingMode) setTradingMode(saved.tradingMode);
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  // Persist so nothing is lost if they leave for gallery/screenshots
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ slots, result, tradingMode }));
    } catch {
      /* quota — ignore */
    }
  }, [slots, result, tradingMode, hydrated]);

  const onDrop = useCallback(
    async (files: File[]) => {
      const room = Math.max(0, 10 - slots.length);
      const accepted = files.slice(0, room);
      const newSlots: Slot[] = await Promise.all(
        accepted.map(async (f) => ({
          id: crypto.randomUUID(),
          dataUrl: await readFile(f),
          mime: f.type,
        })),
      );
      setSlots((s) => [...s, ...newSlots]);
    },
    [slots.length],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [] },
    multiple: true,
    maxFiles: 10,
    noClick: slots.length > 0,
  });

  const removeSlot = (id: string) => setSlots((s) => s.filter((x) => x.id !== id));

  const analyze = async () => {
    if (slots.length === 0) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const auth = await authHeaders();
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({
          images: slots.map((s) => ({ dataUrl: s.dataUrl, mime: s.mime })),
          tradingMode,
        }),
      });
      if (!res.ok) {
        setError(await res.text());
        return;
      }
      const data = await res.json();
      setResult(data.result as AnalysisResult);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setSlots([]);
    setResult(null);
    setError(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="mb-10 text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 rounded-full border bg-surface/60 px-3 py-1 text-xs text-muted-foreground"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
          Scalping-tuned · Any pair · Any symbol
        </motion.div>
        <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
          Drop a chart. We do the rest.
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
          The scanner auto-detects the pair and timeframe from your screenshot and analyses it strictly through your uploaded strategy. Works on any tradable symbol.
        </p>
      </section>

      <div className="mx-auto max-w-5xl space-y-6">
        <div className="glass rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Trading Mode</div>
              <div className="mt-0.5 text-xs text-muted-foreground">The AI tailors timeframe interpretation to this mode.</div>
            </div>
            <div className="flex flex-wrap gap-2">
              {TRADING_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setTradingMode(m.id)}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
                    tradingMode === m.id
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border text-muted-foreground hover:text-foreground hover:bg-accent"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          {...getRootProps()}
          className={`glass rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
            isDragActive ? "border-primary bg-primary/5" : "border-border"
          } ${slots.length === 0 ? "cursor-pointer" : ""}`}
        >
          <input {...getInputProps()} />
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>
          </div>
          <p className="mt-3 font-medium">
            {slots.length === 0
              ? isDragActive
                ? "Drop your chart screenshot"
                : "Drop chart screenshot or tap to browse"
              : `${slots.length} of 10 chart${slots.length === 1 ? "" : "s"} loaded`}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Pair &amp; timeframe are auto-detected from the image.
          </p>
        </div>

        {slots.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <AnimatePresence>
                {slots.map((s) => (
                  <motion.div
                    key={s.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="group relative overflow-hidden rounded-xl border bg-surface"
                  >
                    <img
                      src={s.dataUrl}
                      alt="chart"
                      onClick={() => setZoomSrc(s.dataUrl)}
                      className="aspect-video w-full cursor-zoom-in object-cover"
                    />
                    <button
                      onClick={() => removeSlot(s.id)}
                      className="absolute right-2 top-2 rounded-full bg-background/80 p-1 text-foreground opacity-0 backdrop-blur transition-opacity group-hover:opacity-100"
                      aria-label="Remove"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
              {slots.length < 10 && (
                <button
                  onClick={() => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = "image/*";
                    input.multiple = true;
                    input.onchange = () => {
                      if (input.files) onDrop(Array.from(input.files));
                    };
                    input.click();
                  }}
                  className="flex aspect-video flex-col items-center justify-center rounded-xl border-2 border-dashed text-muted-foreground hover:text-foreground hover:border-primary transition-colors"
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                  <span className="mt-1 text-xs">Add another timeframe</span>
                </button>
              )}
            </div>

            <div className="glass rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  onClick={reset}
                  className="rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent"
                >
                  Reset
                </button>
                <button
                  onClick={analyze}
                  disabled={loading}
                  className="glow-primary rounded-md bg-primary px-6 py-2 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90 disabled:opacity-50"
                >
                  {loading ? "Analyzing…" : "Analyze Chart"}
                </button>
              </div>
            </div>
          </>
        )}

        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="glass rounded-2xl p-8 text-center"
          >
            <div className="mx-auto mb-4 h-1 w-40 overflow-hidden rounded-full bg-border">
              <motion.div
                className="h-full bg-primary"
                animate={{ x: ["-100%", "100%"] }}
                transition={{ duration: 1.3, repeat: Infinity, ease: "linear" }}
                style={{ width: "40%" }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              Detecting pair &amp; timeframe… matching your strategy… scoring confirmations…
            </p>
          </motion.div>
        )}

        {error && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {result && <AnalysisCard result={result} />}
      </div>
      <ImageLightbox src={zoomSrc} onClose={() => setZoomSrc(null)} />
    </main>
  );
}
