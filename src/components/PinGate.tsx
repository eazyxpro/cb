import { useState, type ReactNode, type FormEvent } from "react";
import { motion } from "framer-motion";
import { ScanLine } from "lucide-react";

export const SCAN_PIN = "0401105261085";
const STORAGE_KEY = "rfg-pin-unlocked";

/** Returns the PIN header so the scanner API accepts the request without login. */
export function pinHeaders(): Record<string, string> {
  if (typeof window !== "undefined" && sessionStorage.getItem(STORAGE_KEY) === SCAN_PIN) {
    return { "x-rfg-pin": SCAN_PIN };
  }
  return {};
}

export function PinGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(STORAGE_KEY) === SCAN_PIN,
  );
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);

  if (unlocked) return <>{children}</>;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (input.trim() === SCAN_PIN) {
      sessionStorage.setItem(STORAGE_KEY, SCAN_PIN);
      setUnlocked(true);
    } else {
      setError(true);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 mx-auto h-72 max-w-2xl rounded-[50%] bg-primary/20 blur-3xl"
      />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="mb-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-primary/30 bg-primary/10">
            <ScanLine className="h-7 w-7 text-primary" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">Chart Scanner Access</h1>
          <p className="mt-2 text-sm text-muted-foreground">Enter your access PIN to continue</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <input
            type="password"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setError(false);
            }}
            placeholder="Enter PIN"
            autoFocus
            className="w-full rounded-xl border bg-background px-4 py-3 text-center text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-primary"
          />
          {error && (
            <p className="text-center text-sm text-destructive">Incorrect PIN. Try again.</p>
          )}
          <button
            type="submit"
            className="glow-primary w-full rounded-xl bg-primary py-3 text-sm font-bold uppercase tracking-widest text-primary-foreground transition hover:opacity-90"
          >
            Unlock Scanner
          </button>
        </form>
      </motion.div>
    </div>
  );
}
