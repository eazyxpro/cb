import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportClientError } from "../lib/error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportClientError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong. Try again or head home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Eazy X Capital — AI Trading Chart Analysis" },
      {
        name: "description",
        content:
          "Upload Forex, Gold, Indices, or Crypto charts and get AI analysis grounded strictly in the Eazy X Capital strategy library.",
      },
      { name: "author", content: "Eazy X Capital" },
      { property: "og:title", content: "Eazy X Capital" },
      {
        property: "og:description",
        content:
          "Premium AI chart scanner. Multi-timeframe analysis, auto-detected pair, timeframe & trading style.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/eazyxpro-icon.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;600&family=Sora:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function TopBar() {
  const [email, setEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      const u = data.user;
      setEmail(u?.email ?? null);
      if (u) {
        const { data: roles } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", u.id);
        if (!cancelled) {
          setIsAdmin((roles ?? []).some((r) => r.role === "admin" || r.role === "super_admin"));
        }
      } else {
        setIsAdmin(false);
      }
    }
    void refresh();
    let subRef: { unsubscribe: () => void } | null = null;
    void import("@/integrations/supabase/client").then(({ supabase }) => {
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          void refresh();
        }
      });
      subRef = sub.subscription;
    });
    return () => {
      cancelled = true;
      subRef?.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    const { supabase } = await import("@/integrations/supabase/client");
    await supabase.auth.signOut();
    window.location.href = "/auth";
  };

  return (
    <header className="sticky top-0 z-40 border-b border-cyan-400/15 bg-black/80 backdrop-blur-md supports-[backdrop-filter]:bg-black/60">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2 font-display text-lg font-black tracking-tight"
        >
          <img src="/eazyxpro-logo.png" alt="Eazy X Capital" className="h-8 w-auto" />
          <span className="hidden font-display text-base font-extrabold tracking-[-0.02em] sm:inline">
            EAZYX <span className="text-cyan-400">CAPITAL</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          {email ? (
            <>
              <Link
                to="/"
                className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs text-muted-foreground hover:text-primary hover:border-primary"
                aria-label="Scanner"
              >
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
                  <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                <span className="hidden sm:inline">Scanner</span>
              </Link>
              <Link
                to="/history"
                className="hidden sm:inline-flex rounded-md border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent"
              >
                History
              </Link>
              <a
                href="/billing"
                className="hidden sm:inline-flex rounded-md border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent"
              >
                Billing
              </a>
              <a
                href="/account"
                className="hidden sm:inline-flex rounded-md border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent"
              >
                Account
              </a>
              {isAdmin && (
                <Link
                  to="/rfg-control-8k2m4x"
                  className="inline-flex rounded-md border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20"
                >
                  Control
                </Link>
              )}
              <span className="hidden md:inline text-xs text-muted-foreground">{email}</span>
              <button
                onClick={signOut}
                className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <span className="hidden items-center gap-5 text-xs font-medium text-neutral-300 md:flex">
                <a href="#ai-scanner" className="transition hover:text-cyan-400">Platform</a>
                <a href="#products" className="transition hover:text-cyan-400">Products</a>
                <a href="/subscribe" className="transition hover:text-cyan-400">Pricing</a>
                <a href="#faq" className="transition hover:text-cyan-400">Resources</a>
              </span>
              <Link
                to="/auth"
                className="hidden rounded-md px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:text-white sm:inline-flex"
              >
                Login
              </Link>
              <Link
                to="/auth"
                className="rounded-full bg-cyan-400 px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-black transition hover:bg-cyan-300"
              >
                Get Started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function MobileBottomNav() {
  const [isAuthed, setIsAuthed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase.auth.getUser();
      if (cancelled) return;
      setIsAuthed(!!data.user);
    }
    void refresh();
    let sub: { unsubscribe: () => void } | null = null;
    void import("@/integrations/supabase/client").then(({ supabase }) => {
      const { data } = supabase.auth.onAuthStateChange((e) => {
        if (e === "SIGNED_IN" || e === "SIGNED_OUT" || e === "USER_UPDATED") void refresh();
      });
      sub = data.subscription;
    });
    return () => {
      cancelled = true;
      sub?.unsubscribe();
    };
  }, []);
  return (
    <nav className="sm:hidden fixed bottom-3 left-3 right-3 z-40 glass rounded-2xl border shadow-lg">
      {isAuthed ? (
        <div className="grid grid-cols-4 items-center px-2 py-2 text-[10px]">
          <Link
            to="/"
            className="flex flex-col items-center gap-0.5 py-1 text-primary font-semibold"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4h16v16H4z" />
              <path d="M8 16l3-3 2 2 3-5" />
            </svg>
            <span>Scanner</span>
          </Link>
          <Link
            to="/history"
            className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 3v5h5" />
              <path d="M3.05 13A9 9 0 1 0 6 5.3L3 8" />
              <path d="M12 7v5l4 2" />
            </svg>
            <span>History</span>
          </Link>
          <a
            href="/billing"
            className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="20" height="14" x="2" y="5" rx="2" />
              <line x1="2" x2="22" y1="10" y2="10" />
            </svg>
            <span>Billing</span>
          </a>
          <a
            href="/account"
            className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M20 21a8 8 0 0 0-16 0" />
            </svg>
            <span>Settings</span>
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-3 items-center px-2 py-2 text-[10px]">
          <Link
            to="/"
            className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            <span>Home</span>
          </Link>
          <Link
            to="/"
            className="flex flex-col items-center gap-0.5 py-1 text-primary font-semibold"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 4h16v16H4z" />
              <path d="M8 16l3-3 2 2 3-5" />
            </svg>
            <span>Scan</span>
          </Link>
          <Link
            to="/auth"
            className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" x2="3" y1="12" y2="12" />
            </svg>
            <span>Sign in</span>
          </Link>
        </div>
      )}
    </nav>
  );
}

const FOOTER_SOCIALS = [
  {
    name: "Facebook",
    url: "https://www.facebook.com/EazyXCapital/",
    path: "M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v7h3v-7h3l1-3h-4v-2c0-.6.4-1 1-1z",
  },
  {
    name: "TikTok",
    url: "https://www.tiktok.com/@eazyxcapital",
    path: "M16 3c.4 2.3 1.9 3.9 4 4.2v3.1c-1.5.1-2.9-.3-4.2-1.1v5.9c0 3.4-2.7 6-6 5.9-3-.1-5.4-2.6-5.4-5.6 0-3.3 2.9-6 6.4-5.6v3.2c-.4-.1-.8-.2-1.2-.2-1.5 0-2.7 1.2-2.7 2.7S8.1 18 9.6 18s2.8-1.1 2.8-2.9V3H16z",
  },
  {
    name: "Instagram",
    url: "https://instagram.com/eazyxcapital",
    path: "M12 8.2A3.8 3.8 0 1 0 12 15.8 3.8 3.8 0 0 0 12 8.2zm0 2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM17.4 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM7.5 3h9A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 16.5v-9A4.5 4.5 0 0 1 7.5 3zm0 2A2.5 2.5 0 0 0 5 7.5v9A2.5 2.5 0 0 0 7.5 19h9a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 16.5 5h-9z",
  },
  {
    name: "YouTube",
    url: "https://www.youtube.com/@eazyxcapital",
    path: "M21.6 7.6a2.6 2.6 0 0 0-1.8-1.8C18.1 5.3 12 5.3 12 5.3s-6.1 0-7.8.5A2.6 2.6 0 0 0 2.4 7.6C2 9.3 2 12 2 12s0 2.7.4 4.4a2.6 2.6 0 0 0 1.8 1.8c1.7.5 7.8.5 7.8.5s6.1 0 7.8-.5a2.6 2.6 0 0 0 1.8-1.8c.4-1.7.4-4.4.4-4.4s0-2.7-.4-4.4zM10.2 15V9l5.2 3-5.2 3z",
  },
  {
    name: "X",
    url: "https://x.com/eazyxcapital",
    path: "M17.5 3h3.1l-6.8 7.8L21.8 21h-6l-4.7-6.1L5.7 21H2.6l7.2-8.3L2.4 3h6.2l4.2 5.6L17.5 3zm-1.1 16.1h1.7L7.7 4.8H5.9l10.5 14.3z",
  },
  {
    name: "Email",
    url: "mailto:eazyxcapital@gmail.com",
    path: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm8 7.2 8-4.7V7H4v.5l8 4.7zM4 9.9V17h16V9.9l-8 4.7-8-4.7z",
  },
];

const FOOTER_NAV: Array<{ label: string; href: string; external?: boolean }> = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "AI Scanner", href: "/#ai-scanner" },
  { label: "Trading Signals", href: "/#trading-signals" },
  { label: "Pricing", href: "/subscribe" },
  { label: "Reviews", href: "/testimonials" },
  { label: "Contact", href: "mailto:eazyxcapital@gmail.com", external: true },
  { label: "Privacy Policy", href: "/legal/privacy" },
  { label: "Terms", href: "/legal/terms" },
  { label: "Refund Policy", href: "/legal/refund" },
  { label: "Risk Disclaimer", href: "/legal/disclaimer" },
];

function SiteFooter() {
  return (
    <footer className="relative mt-20 overflow-hidden border-t border-border/60 bg-black/60">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-px h-px"
        style={{
          background:
            "linear-gradient(90deg, transparent, color-mix(in oklab, var(--primary) 60%, transparent), transparent)",
        }}
      />
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-8 px-4 py-12">
        <img src="/eazyxpro-logo.png" alt="Eazy X Capital" className="h-9 w-auto opacity-95" />

        <div className="flex flex-wrap items-center justify-center gap-3">
          {FOOTER_SOCIALS.map((s) => (
            <a
              key={s.name}
              href={s.url}
              target={s.url.startsWith("mailto:") ? undefined : "_blank"}
              rel="noreferrer"
              aria-label={s.name}
              title={s.name}
              className="grid h-11 w-11 place-items-center rounded-xl border border-border/70 bg-surface/50 text-muted-foreground transition duration-300 hover:-translate-y-0.5 hover:border-primary/60 hover:text-primary hover:shadow-[0_10px_30px_-12px_color-mix(in_oklab,var(--primary)_70%,transparent)]"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-[18px] w-[18px]">
                <path d={s.path} />
              </svg>
            </a>
          ))}
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
          {FOOTER_NAV.map((item) =>
            item.external ? (
              <a
                key={item.label}
                href={item.href}
                target={item.href.startsWith("mailto:") ? undefined : "_blank"}
                rel="noreferrer"
                className="transition-colors hover:text-primary"
              >
                {item.label}
              </a>
            ) : (
              <a key={item.label} href={item.href} className="transition-colors hover:text-primary">
                {item.label}
              </a>
            ),
          )}
        </nav>

        <div className="h-px w-full max-w-3xl bg-border/50" />

        <div className="flex flex-col items-center gap-1 text-[11px] text-muted-foreground">
          <span>© 2026 Eazy X Capital. All rights reserved.</span>
          <span>Trading Forex and Leveraged Financial Instruments involves significant risk.</span>
        </div>
      </div>
    </footer>
  );
}

function AppStatusGate({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [status, setStatus] = useState<{
    maintenance_mode: boolean;
    publish_mode: boolean;
    allowed?: boolean;
    maintenance_access_mode?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@/integrations/supabase/client")
      .then(async ({ supabase }) => {
        const { data } = await supabase.auth.getSession();
        return fetch("/api/app-status", {
          headers: data.session?.access_token
            ? { Authorization: `Bearer ${data.session.access_token}` }
            : {},
        });
      })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data) setStatus(data);
      })
      .catch(() => {
        if (!cancelled) setStatus({ maintenance_mode: false, publish_mode: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!status || pathname.startsWith("/rfg-control-8k2m4x")) return <>{children}</>;
  if (status.maintenance_mode && status.allowed === false)
    return (
      <StatusPage
        title="Maintenance Mode"
        message="Eazy X Capital is temporarily offline for your access level while admins complete updates. Please check back shortly."
      />
    );
  if (!status.publish_mode && pathname !== "/auth")
    return (
      <StatusPage
        title="Launch Paused"
        message="Eazy X Capital is not publicly available right now. Admins can re-enable Publish Mode from Control Settings."
      />
    );
  return <>{children}</>;
}

function StatusPage({ title, message }: { title: string; message: string }) {
  return (
    <main className="grid min-h-[calc(100vh-10rem)] place-items-center px-4">
      <section className="glass max-w-xl rounded-3xl p-8 text-center">
        <div className="mx-auto mb-4 h-2 w-24 rounded-full bg-primary" />
        <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{message}</p>
        <a
          href="mailto:eazyxcapital@gmail.com"
          className="mt-6 inline-flex rounded-md border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10"
        >
          Email support
        </a>
      </section>
    </main>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHome = pathname === "/";

  return (
    <QueryClientProvider client={queryClient}>
      <TopBar />
      <AppStatusGate>
        <div className={isHome ? "pb-24 sm:pb-0" : ""}>
          <Outlet />
        </div>
        {isHome && <MobileBottomNav />}
      </AppStatusGate>
      <SiteFooter />
    </QueryClientProvider>
  );
}
