import { type ReactNode } from "react";

/* Monolithic Console panel — 2px cyan frame with L-shaped corner brackets.
   Zero radius, near-black fill. The signature block style of the design. */
export function Frame({
  children,
  className = "",
  padded = true,
  tone = "cyan",
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  tone?: "cyan" | "blue" | "muted";
}) {
  const border =
    tone === "blue"
      ? "border-blue-500/50"
      : tone === "muted"
        ? "border-white/15"
        : "border-cyan-400/40";
  const corner = tone === "blue" ? "border-blue-400" : tone === "muted" ? "border-white/40" : "border-cyan-400";
  return (
    <div className={`relative ${padded ? "p-5" : ""} border-2 ${border} bg-[#0a0a0a]/70 ${className}`}>
      <span className={`pointer-events-none absolute -left-px -top-px h-2.5 w-2.5 border-l-2 border-t-2 ${corner}`} />
      <span className={`pointer-events-none absolute -right-px -top-px h-2.5 w-2.5 border-r-2 border-t-2 ${corner}`} />
      <span className={`pointer-events-none absolute -left-px -bottom-px h-2.5 w-2.5 border-l-2 border-b-2 ${corner}`} />
      <span className={`pointer-events-none absolute -right-px -bottom-px h-2.5 w-2.5 border-r-2 border-b-2 ${corner}`} />
      {children}
    </div>
  );
}

/* Section heading: a mono "// LABEL" tag above a big title. */
export function SectionHead({
  label,
  title,
  subtitle,
}: {
  label: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-10">
      <div className="mono text-[11px] font-bold uppercase tracking-[0.25em] text-cyan-400">
        // {label}
      </div>
      <h2 className="font-aurora mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
      {subtitle && <p className="mt-3 max-w-2xl text-sm text-neutral-400 sm:text-base">{subtitle}</p>}
    </div>
  );
}
