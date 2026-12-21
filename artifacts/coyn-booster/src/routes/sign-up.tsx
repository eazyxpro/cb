import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CBMark, CBPageFrame } from "@/components/cb";

export const Route = createFileRoute("/sign-up")({
  component: CBSignUpLayout,
});

function CBSignUpLayout() {
  return (
    <CBPageFrame>
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-7">
        <CBMark />
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition hover:border-emerald-400/50 hover:text-emerald-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
      </header>
      <main className="mx-auto grid min-h-[calc(100vh-6rem)] max-w-7xl place-items-center px-4 pb-16 pt-4 sm:px-7">
        <div className="flex flex-col items-center gap-5">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[.18em] text-emerald-400">
              Create your account
            </p>
            <h1 className="mt-2 font-display text-2xl font-semibold tracking-[-.04em] text-white sm:text-3xl">
              Join CB
            </h1>
          </div>
          <Outlet />
        </div>
      </main>
    </CBPageFrame>
  );
}
