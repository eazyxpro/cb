import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: "About Us — Eazy X Capital" }] }),
  component: AboutPage,
});

function AboutPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-16">
      <section className="glass rounded-3xl p-8">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
          About Eazy X Capital
        </p>
        <h1 className="mt-3 text-4xl font-black tracking-tight">
          Professional AI chart scanning for serious traders.
        </h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Eazy X Capital is an educational trading platform that reads chart screenshots through the
            private Eazy X Capital strategy vault and returns structured trade plans, confluence notes,
            break-even guidance, and re-entry workflow support.
          </p>
          <p>
            The platform is built for traders who want faster review, cleaner risk planning, and
            consistent strategy-based analysis across Forex, Gold, Indices, Crypto, and Stocks.
          </p>
          <p>
            Eazy X Capital does not provide financial advice, execute trades, manage capital, or guarantee
            results. Every trader remains responsible for their own risk and decisions.
          </p>
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/"
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Open Scanner
          </Link>
          <a
            href="mailto:eazyxcapital@gmail.com"
            className="rounded-md border px-4 py-2 text-sm font-semibold hover:bg-accent"
          >
            Email support
          </a>
        </div>
      </section>
    </main>
  );
}
