import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: "About Coyn Booster" }] }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <section className="glass rounded-3xl p-8">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
          About Coyn Booster
        </p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">
          A clear control desk for the next version of your trading platform.
        </h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Coyn Booster is being prepared as a trading dashboard for managing an Expert Advisor
            alongside the project's preserved strategy library. The current dashboard is a preview;
            it does not connect to a broker or execute trades.
          </p>
          <p>
            The platform is built for traders who want faster review, cleaner risk planning, and
            consistent strategy-based analysis across Forex, Gold, Indices, Crypto, and Stocks.
          </p>
          <p>
            Existing chart-analysis tools are educational only. Coyn Booster currently does not
            connect to MT5, execute trades, or manage capital, and no trading results are guaranteed.
          </p>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/"
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Open dashboard preview
          </Link>
          <a
            href="mailto:eazyxpro@support.com"
            className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
          >
            Email support
          </a>
        </div>
      </section>
    </main>
  );
}
