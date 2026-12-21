// Lightweight, dependency-free device fingerprint.
//
// This is ONE layer of a multi-signal abuse check (account + fingerprint +
// cookie + IP), not a standalone security boundary — no browser fingerprint
// is unspoofable, and it's not meant to be. It's combined server-side with
// IP and account history; see recordDeviceSignal() in scan-limits.server.ts.
// A returning visitor gets flagged for admin review, never silently blocked.

const STORAGE_KEY = "rfg-device-id-v1";

async function sha256(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function collectSignals(): string {
  const nav = typeof navigator !== "undefined" ? navigator : ({} as Navigator);
  const scr = typeof screen !== "undefined" ? screen : ({} as Screen);
  const parts = [
    nav.userAgent ?? "",
    nav.language ?? "",
    String((nav as any).hardwareConcurrency ?? ""),
    String((nav as any).deviceMemory ?? ""),
    String(scr.width ?? ""),
    String(scr.height ?? ""),
    String(scr.colorDepth ?? ""),
    Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
  ];
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.textBaseline = "top";
      ctx.font = "14px 'Arial'";
      ctx.fillText("rfg-fp", 2, 2);
      parts.push(canvas.toDataURL());
    }
  } catch {
    // canvas fingerprinting unavailable — fine, the rest still contributes
  }
  return parts.join("|");
}

let cached: string | null = null;

/** Returns a stable-ish per-browser hash. Persisted in localStorage so it
 *  survives reloads; regenerated if storage was cleared, but the underlying
 *  hardware/software signals mean it will often land on the same value even
 *  after a clear — which is the point. */
export async function getDeviceFingerprint(): Promise<string> {
  if (cached) return cached;
  if (typeof window === "undefined") return "";
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      cached = stored;
      return stored;
    }
  } catch {
    // localStorage unavailable (private mode etc.) — fall through, recompute each time
  }
  const hash = await sha256(collectSignals());
  cached = hash;
  try {
    localStorage.setItem(STORAGE_KEY, hash);
  } catch {
    // ignore — non-persistent fingerprint is still better than none
  }
  return hash;
}
