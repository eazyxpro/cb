import { motion } from "framer-motion";

/**
 * Subtle animated Coyn Booster watermark + monochrome lighting + drifting particles.
 * Purely decorative, pointer-events none, very low opacity.
 */
export function BrandBackdrop({ intensity = 1 }: { intensity?: number }) {
  const particles = Array.from({ length: 14 });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {/* soft orange lighting */}
      <div
        className="absolute -top-32 left-1/2 h-[420px] w-[820px] -translate-x-1/2 rounded-[50%] blur-[130px]"
        style={{
          background: `color-mix(in oklab, var(--primary) ${16 * intensity}%, transparent)`,
        }}
      />
      <div
        className="absolute bottom-[-10rem] right-[-6rem] h-[360px] w-[520px] rounded-[50%] blur-[140px]"
        style={{ background: `color-mix(in oklab, var(--primary) ${9 * intensity}%, transparent)` }}
      />
      {/* faint grid */}
      <div className="absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:48px_48px]" />
      {/* floating watermark */}
      <img
        src="/coyn-booster-mark.svg"
        alt=""
        className="float-slow absolute right-[-4%] top-1/2 w-[52%] max-w-[520px] -translate-y-1/2 select-none opacity-[0.035] mix-blend-screen"
      />
      {/* drifting particles */}
      {particles.map((_, i) => (
        <span
          key={i}
          className="absolute block h-1 w-1 rounded-full"
          style={{
            left: `${(i * 7.3 + 4) % 96}%`,
            bottom: `-${(i % 5) * 12}px`,
            background: "color-mix(in oklab, var(--primary) 70%, transparent)",
            animation: `ex-drift ${11 + (i % 6) * 2.5}s linear ${i * 0.9}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

/** Premium logo loader used across the app. */
export function BrandLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-5">
      <div className="relative grid h-24 w-24 place-items-center">
        <span
          className="absolute inset-0 rounded-full border border-primary/40"
          style={{ animation: "ex-pulse-ring 1.8s ease-out infinite" }}
        />
        <span
          className="absolute inset-0 rounded-full border border-primary/25"
          style={{ animation: "ex-pulse-ring 1.8s ease-out 0.6s infinite" }}
        />
        <span className="absolute inset-2 rounded-full border-2 border-primary/25 border-t-primary spin-slow" />
        <motion.img
          src="/coyn-booster-mark.svg"
          alt="Coyn Booster"
          className="h-11 w-11 object-contain"
          animate={{ scale: [1, 1.07, 1], opacity: [0.85, 1, 0.85] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        />
      </div>
      <div className="text-[11px] font-semibold uppercase tracking-[0.35em] text-muted-foreground">
        {label}
      </div>
    </div>
  );
}
