import { useState, useCallback, useEffect } from "react";
import { BrandBackdrop } from "@/components/brand/BrandBackdrop";
import { createFileRoute } from "@tanstack/react-router";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { AnalysisCard, type AnalysisResult } from "@/components/scanner/AnalysisCard";
import { ImageLightbox } from "@/components/scanner/ImageLightbox";
import { AuthGate, authHeaders } from "@/components/AuthGate";
import { getDeviceFingerprint } from "@/lib/device-fingerprint";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Eazy X Capital — Scan Any Chart With the Eazy X Capital Strategy Vault" },
      {
        name: "description",
        content:
          "Drop any chart screenshot — Forex, Gold, Indices, Crypto, Stocks. Auto-detects pair and timeframe, then scans it strictly through the Eazy X Capital strategy vault.",
      },
      { property: "og:title", content: "Eazy X Capital — AI Chart Scanner" },
      {
        property: "og:description",
        content: "Scan trading charts with Eazy X Capital's private multi-strategy knowledge vault.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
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

type ScanMode = "new" | "re_entry";

type TrialStatus = {
  isAdmin: boolean;
  planCode: string;
  hasUnlimitedScans: boolean;
  trialEnabled: boolean;
  trialDay: number;
  trialDays: number;
  trialExpired: boolean;
  dailyLimit: number | null;
  usedToday: number;
  canUseReentry?: boolean;
  canUseMentorNote?: boolean;
};

function TrialBanner({ status }: { status: TrialStatus | null }) {
  if (!status || status.isAdmin || status.hasUnlimitedScans || status.planCode !== "free_trial")
    return null;
  if (!status.trialEnabled) return null;

  const remaining =
    status.dailyLimit != null ? Math.max(0, status.dailyLimit - status.usedToday) : null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${status.trialExpired ? "border-destructive/40 bg-destructive/10" : "border-primary/30 bg-primary/5"}`}
    >
      <div>
        {status.trialExpired ? (
          <span className="font-medium text-destructive">Your free trial has ended.</span>
        ) : (
          <span>
            <span className="font-medium text-primary">
              Try Free for {status.trialDays} Days — Day {status.trialDay} of {status.trialDays}
            </span>
            {remaining != null && (
              <span className="text-muted-foreground">
                {" "}
                · Scans remaining today: {remaining}/{status.dailyLimit}
              </span>
            )}
          </span>
        )}
      </div>
      <a
        href="/subscribe"
        className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
      >
        Upgrade to Pro/Elite →
      </a>
    </div>
  );
}

const STORAGE_KEY = "rfg-scanner-state-v3";
const TEMP_SCREENSHOT_TTL_MS = 24 * 60 * 60 * 1000;

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function ScannerPage() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [priorAnalysisId, setPriorAnalysisId] = useState<string | null>(null);
  const [analysisId, setAnalysisId] = useState<string | null>(null);
  const [scanMode, setScanMode] = useState<ScanMode>("new");
  const [reused, setReused] = useState(false);
  const [trialStatus, setTrialStatus] = useState<TrialStatus | null>(null);
  const [traderThesis, setTraderThesis] = useState("");
  const [reentryNotice, setReentryNotice] = useState<string | null>(null);
  const [tempCreatedAt, setTempCreatedAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const auth = await authHeaders();
        const res = await fetch("/api/trial-status", { headers: auth });
        if (res.ok && !cancelled) setTrialStatus(await res.json());
      } catch {
        // non-critical — banner just won't show
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [result]); // refresh after each scan so the count updates

  // Restore where the user left off
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          slots?: Slot[];
          result?: AnalysisResult | null;
          analysisId?: string | null;
          priorAnalysisId?: string | null;
          scanMode?: ScanMode;
          savedAt?: number;
        };
        if (saved.savedAt && Date.now() - saved.savedAt > TEMP_SCREENSHOT_TTL_MS) {
          localStorage.removeItem(STORAGE_KEY);
        } else {
          if (saved.slots?.length) setSlots(saved.slots);
          if (saved.savedAt) setTempCreatedAt(saved.savedAt);
          if (saved.result) setResult(saved.result);
        }
        if (!(saved.savedAt && Date.now() - saved.savedAt > TEMP_SCREENSHOT_TTL_MS)) {
          if (saved.analysisId) setAnalysisId(saved.analysisId);
          if (saved.priorAnalysisId) setPriorAnalysisId(saved.priorAnalysisId);
          if (saved.scanMode === "re_entry" || saved.scanMode === "new")
            setScanMode(saved.scanMode);
        }
      }
      const prior = localStorage.getItem("rfg-continue-analysis-id");
      if (prior) {
        setPriorAnalysisId(prior);
        setScanMode("re_entry");
        localStorage.removeItem("rfg-continue-analysis-id");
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
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          slots,
          result,
          analysisId,
          priorAnalysisId,
          scanMode,
          savedAt: tempCreatedAt ?? Date.now(),
        }),
      );
    } catch {
      /* quota — ignore */
    }
  }, [slots, result, analysisId, priorAnalysisId, scanMode, tempCreatedAt, hydrated]);

  useEffect(() => {
    if (!tempCreatedAt || slots.length === 0) return;
    const timer = window.setInterval(() => {
      if (Date.now() - tempCreatedAt > TEMP_SCREENSHOT_TTL_MS) {
        setSlots([]);
        setZoomSrc(null);
        localStorage.removeItem(STORAGE_KEY);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [tempCreatedAt, slots.length]);

  const onDrop = useCallback(
    async (files: File[]) => {
      const room = Math.max(0, 10 - slots.length);
      const accepted = files.slice(0, room);
      if (slots.length === 0) setTempCreatedAt(Date.now());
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
    setReentryNotice(null);
    setResult(null);
    try {
      const auth = await authHeaders();
      const fingerprint = await getDeviceFingerprint();
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json", "x-rfg-device-fp": fingerprint, ...auth },
        body: JSON.stringify({
          images: slots.map((s) => ({ dataUrl: s.dataUrl, mime: s.mime })),
          tradingMode: "auto",
          priorAnalysisId: scanMode === "re_entry" ? priorAnalysisId : null,
          traderThesis: traderThesis || null,
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        let clean = text;
        if (res.status === 403) {
          try {
            const parsed = JSON.parse(text) as {
              code?: string;
              limit?: number | null;
              trial_days?: number | null;
            };
            if (parsed.code === "TRIAL_ENDED") {
              clean = `Your ${parsed.trial_days ?? 3}-day free trial has ended. Upgrade to Pro or Elite to keep scanning.`;
            } else if (parsed.code === "TRIAL_DISABLED") {
              clean =
                "The free trial isn't currently active. Upgrade to Pro or Elite to use the scanner.";
            } else if (parsed.code === "TOTAL_LIMIT") {
              clean = `You've used all ${parsed.limit} of your trial scans. Upgrade to Pro or Elite to keep scanning.`;
            } else if (parsed.code === "DAILY_LIMIT" || parsed.code === "SCAN_LIMIT_REACHED") {
              clean = parsed.limit
                ? `You've used all ${parsed.limit} of your scans for today. Upgrade your plan or come back tomorrow.`
                : "You've reached your scan limit. Upgrade your plan to keep scanning.";
            }
          } catch {
            // not JSON — fall through to raw text below
          }
        }
        if (
          clean === text &&
          (text.trim().startsWith("<!doctype") || text.trim().startsWith("<html"))
        ) {
          clean =
            "The scanner hit a server issue. Contact support with a screenshot of this issue so we can fix it.";
        } else if (clean === text && /all ai providers failed|api key|forbidden|billing|credits|model unavailable|admin/i.test(text)) {
          clean =
            "The scanner could not connect to the analysis engine right now. Contact support with a screenshot of this issue so we can fix it.";
        }
        setError(clean);
        return;
      }
      const data = await res.json();
      setResult(data.result as AnalysisResult);
      setAnalysisId(data.analysisId ?? null);
      setReused(!!data.reused);
      if (data.reentryUnavailable) {
        setScanMode("new");
        setPriorAnalysisId(null);
        setReentryNotice(
          "Re-entry tracking is available to active Pro and Elite subscribers. This chart was analyzed as a new independent scan.",
        );
      }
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
    setAnalysisId(null);
    setTempCreatedAt(null);
    setReused(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  return (
    <main className="relative isolate mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <BrandBackdrop />
      {/* Premium hero — 3D depth via layered gradients + glow */}
      <section className="relative mb-10 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-10 -z-10 mx-auto h-64 max-w-3xl rounded-[50%] bg-primary/20 blur-3xl"
        />
        <motion.div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-5 -z-10 h-28 w-28 -translate-x-1/2 rounded-full border border-primary/20"
          animate={{ rotate: 360, scale: [1, 1.06, 1] }}
          transition={{
            rotate: { duration: 18, repeat: Infinity, ease: "linear" },
            scale: { duration: 3, repeat: Infinity, ease: "easeInOut" },
          }}
        />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 rounded-full border bg-surface/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
          Auto-detects pair · timeframe · trading mode
        </motion.div>
        <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-6xl">
          Premium AI chart scanning,
          <br className="hidden sm:block" />
          <span className="bg-gradient-to-r from-primary via-emerald-300 to-primary/60 bg-clip-text text-transparent">
            {" "}
            built for Eazy X Capital traders.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground sm:text-base">
          Upload your chart screenshot and let the scanner read structure, liquidity, timeframe,
          entry zones, risk, and continuation context through the Eazy X Capital knowledge base.
        </p>
      </section>

      <div className="mx-auto max-w-5xl space-y-6">
        <TrialBanner status={trialStatus} />
        <a
          href="/testimonials"
          className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm transition hover:bg-primary/10"
        >
          <span>⭐ See what traders are saying about Eazy X Capital</span>
          <span className="text-primary">Read reviews →</span>
        </a>
        {(analysisId || priorAnalysisId) && (
          <div className="glass rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                  Setup tracking
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Keep New scan for fresh charts. Use Re-entry when the market moved your way and
                  you want the next entry from the same setup.
                </p>
              </div>
              {trialStatus?.canUseReentry ? (
                <div className="inline-flex rounded-lg border bg-background/60 p-1 text-xs">
                  <button
                    onClick={() => {
                      setScanMode("new");
                      setPriorAnalysisId(null);
                      setSlots([]);
                      setTempCreatedAt(null);
                      setResult(null);
                      setReused(false);
                    }}
                    className={`rounded-md px-3 py-1.5 font-medium transition ${scanMode === "new" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    New scan
                  </button>
                  <button
                    onClick={() => {
                      setScanMode("re_entry");
                      if (!priorAnalysisId && analysisId) setPriorAnalysisId(analysisId);
                      setSlots([]);
                      setResult(null);
                      setReused(false);
                    }}
                    disabled={!analysisId && !priorAnalysisId}
                    className={`rounded-md px-3 py-1.5 font-medium transition disabled:opacity-40 ${scanMode === "re_entry" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    type="button"
                  >
                    Re-entry upload
                  </button>
                </div>
              ) : (
                <a
                  href="/subscribe"
                  className="rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary"
                >
                  Upgrade to unlock the Re-entry Scanner
                </a>
              )}
            </div>
          </div>
        )}

        {/* 3D dropzone */}
        <div
          {...getRootProps()}
          className={`group relative overflow-hidden rounded-3xl border p-10 text-center transition-all
            ${
              isDragActive
                ? "border-primary/60 bg-primary/5 shadow-[0_20px_60px_-15px_rgba(0,200,120,0.35)] scale-[1.01]"
                : "border-border bg-gradient-to-b from-surface/80 to-surface/30 shadow-[0_20px_50px_-25px_rgba(0,0,0,0.6)] hover:shadow-[0_30px_70px_-25px_rgba(0,200,120,0.25)] hover:border-primary/40"
            }
            ${slots.length === 0 ? "cursor-pointer" : ""}
          `}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.06),transparent_50%)]"
          />
          <input {...getInputProps()} />
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/60 text-primary-foreground shadow-lg shadow-primary/30 ring-1 ring-primary/40 transition-transform group-hover:scale-105">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" x2="12" y1="3" y2="15" />
            </svg>
          </div>
          <p className="relative mt-4 text-base font-semibold">
            {slots.length === 0
              ? isDragActive
                ? "Drop your chart screenshot"
                : "Tap or drop chart screenshot(s)"
              : `${slots.length} of 10 chart${slots.length === 1 ? "" : "s"} loaded`}
          </p>
          <p className="relative mt-1 text-xs text-muted-foreground">
            Pair, timeframe & trading style are detected automatically.
          </p>
          <div
            className="relative mt-5 flex flex-wrap justify-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-background/70 px-4 py-2 text-xs font-semibold hover:border-primary hover:text-primary transition">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              Camera
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void onDrop(Array.from(e.target.files));
                  e.target.value = "";
                }}
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-background/70 px-4 py-2 text-xs font-semibold hover:border-primary hover:text-primary transition">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              Gallery
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void onDrop(Array.from(e.target.files));
                  e.target.value = "";
                }}
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-background/70 px-4 py-2 text-xs font-semibold hover:border-primary hover:text-primary transition">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" x2="12" y1="3" y2="15" />
              </svg>
              Multiple charts
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void onDrop(Array.from(e.target.files));
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {priorAnalysisId && (
            <div className="relative mt-4 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[11px] text-primary">
              Re-entry mode · latest screenshots track the original setup
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPriorAnalysisId(null);
                  setScanMode("new");
                }}
                className="opacity-70 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {slots.length > 0 && (
          <>
            {/* Main hero preview — always shows one big picture (the last/entry TF) */}
            <div className="glass overflow-hidden rounded-3xl">
              <div className="flex items-center justify-between px-4 pt-3 text-[11px] uppercase tracking-widest text-muted-foreground">
                <span>Entry chart preview</span>
                <span>
                  {slots.length} chart{slots.length === 1 ? "" : "s"} uploaded
                </span>
              </div>
              <div className="relative">
                <img
                  src={slots[slots.length - 1].dataUrl}
                  alt="entry chart"
                  onClick={() => setZoomSrc(slots[slots.length - 1].dataUrl)}
                  className="w-full max-h-[70vh] cursor-zoom-in bg-black object-contain"
                />
                <button
                  onClick={() => removeSlot(slots[slots.length - 1].id)}
                  aria-label="Remove"
                  className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Thumbnail strip for additional timeframes */}
            {slots.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                <AnimatePresence>
                  {slots.slice(0, -1).map((s) => (
                    <motion.div
                      key={s.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="relative shrink-0 overflow-hidden rounded-xl border bg-surface"
                    >
                      <img
                        src={s.dataUrl}
                        alt="chart"
                        onClick={() => setZoomSrc(s.dataUrl)}
                        className="h-20 w-28 cursor-zoom-in object-cover"
                      />
                      <button
                        onClick={() => removeSlot(s.id)}
                        aria-label="Remove"
                        className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white"
                      >
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M18 6 6 18" />
                          <path d="m6 6 12 12" />
                        </svg>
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
                    className="grid h-20 w-28 shrink-0 place-items-center rounded-xl border-2 border-dashed text-muted-foreground hover:text-primary hover:border-primary"
                    aria-label="Add another timeframe"
                  >
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12h14" />
                      <path d="M12 5v14" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            {trialStatus?.canUseMentorNote !== false && (
              <section className="glass rounded-2xl p-4 sm:p-5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                  Optional note
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add what you notice if you want. The AI will still read the chart itself and run
                  the full Eazy X Capital analysis.
                </p>
                <textarea
                  value={traderThesis}
                  onChange={(event) => setTraderThesis(event.target.value.slice(0, 1200))}
                  rows={3}
                  maxLength={1200}
                  placeholder="Optional: tell the AI what you think is happening. Example: price may be breaking structure near a demand zone."
                  className="mt-3 w-full resize-none rounded-md border bg-background px-3 py-2 text-sm"
                />
                <p className="mt-1 text-right text-[10px] text-muted-foreground">
                  {traderThesis.length}/1200
                </p>
              </section>
            )}

            <div className="glass rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Multiple timeframes improve confluence — the AI displays the entry TF and reads
                  all of them.
                </p>
                <div className="flex gap-2">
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

        {reentryNotice && (
          <div className="rounded-xl border border-warn/40 bg-warn/10 p-4 text-sm text-warn">
            {reentryNotice}
          </div>
        )}

        {result && <AnalysisCard result={result} />}
        {result && reused && (
          <div className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-center text-xs text-primary">
            Same screenshots detected — showing the saved analysis so the signal stays consistent.
          </div>
        )}
      </div>
      <ImageLightbox src={zoomSrc} onClose={() => setZoomSrc(null)} />
    </main>
  );
}
