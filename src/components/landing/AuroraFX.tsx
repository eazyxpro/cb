import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Fixed full-viewport aurora backdrop: a near-black base with drifting
 * indigo / violet / teal gradient blobs that parallax on scroll, plus a faint
 * grid. Drawn once at the top of the landing page; pointer-events disabled.
 */
export function AuroraBackground() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (ref.current) ref.current.style.setProperty("--scroll", String(window.scrollY));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      style={{ background: "#0B0F1A" }}
    >
      <div className="aurora-blob-wrap" style={{ transform: "translateY(calc(var(--scroll,0) * 0.10px))" }}>
        <div className="aurora-blob aurora-blob-1" />
      </div>
      <div className="aurora-blob-wrap" style={{ transform: "translateY(calc(var(--scroll,0) * 0.16px))" }}>
        <div className="aurora-blob aurora-blob-2" />
      </div>
      <div className="aurora-blob-wrap" style={{ transform: "translateY(calc(var(--scroll,0) * -0.08px))" }}>
        <div className="aurora-blob aurora-blob-3" />
      </div>
      <div className="aurora-grid" />
    </div>
  );
}

/**
 * Magnetic hover wrapper — its contents drift a few pixels toward the cursor
 * for a premium tactile feel. The inner element keeps its own styling.
 */
export function MagneticButton({
  children,
  strength = 0.3,
  className = "",
}: {
  children: ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const move = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2);
      const y = e.clientY - (r.top + r.height / 2);
      el.style.transition = "transform 0.12s ease-out";
      el.style.transform = `translate(${x * strength}px, ${y * strength}px)`;
    };
    const leave = () => {
      el.style.transition = "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate(0px, 0px)";
    };
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => {
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
    };
  }, [strength]);

  return (
    <span ref={ref} className={className} style={{ display: "inline-block" }}>
      {children}
    </span>
  );
}

/**
 * Reveal-on-scroll wrapper using IntersectionObserver — fades + lifts content
 * into view once. `delay` staggers siblings.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: shown ? 1 : 0,
        transform: shown ? "translateY(0)" : "translateY(20px)",
        transition: `opacity 0.6s cubic-bezier(0.22,1,0.36,1) ${delay}ms, transform 0.6s cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}
