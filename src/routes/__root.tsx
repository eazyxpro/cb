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
      { title: "EazyXPro — AI Trading Chart Analysis" },
      {
        name: "description",
        content:
          "Upload Forex, Gold, Indices, or Crypto charts and get AI analysis grounded strictly in the EazyXPro strategy library.",
      },
      { name: "author", content: "EazyXPro" },
      { property: "og:title", content: "EazyXPro" },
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
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;600&display=swap",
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
          setIsAdmin(
            (roles ?? []).some((r) => r.role === "admin" || r.role === "super_admin"),
          );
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
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2 font-display text-lg font-black tracking-tight">
          <img src="/eazyxpro-logo.png" alt="EazyXPro" className="h-7 w-auto" />
          <span className="text-primary">EazyXPro</span>
          <span className="hidden text-foreground sm:inline">Chart Scanner</span>
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          {email ? (
            <>
              <Link
                to="/"
                className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs text-muted-foreground hover:text-primary hover:border-primary"
                aria-label="Scanner"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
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
            <Link
              to="/auth"
              className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            >
              Sign in
            </Link>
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
    return () => { cancelled = true; sub?.unsubscribe(); };
  }, []);
  return (
    <nav className="sm:hidden fixed bottom-3 left-3 right-3 z-40 glass rounded-2xl border shadow-lg">
      {isAuthed ? (
        <div className="grid grid-cols-4 items-center px-2 py-2 text-[10px]">
          <Link to="/" className="flex flex-col items-center gap-0.5 py-1 text-primary font-semibold">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v16H4z"/><path d="M8 16l3-3 2 2 3-5"/></svg>
            <span>Scanner</span>
          </Link>
          <Link to="/history" className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/></svg>
            <span>History</span>
          </Link>
          <a href="/billing" className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
            <span>Billing</span>
          </a>
          <a href="/account" className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>
            <span>Settings</span>
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-3 items-center px-2 py-2 text-[10px]">
          <Link to="/" className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            <span>Home</span>
          </Link>
          <Link to="/" className="flex flex-col items-center gap-0.5 py-1 text-primary font-semibold">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v16H4z"/><path d="M8 16l3-3 2 2 3-5"/></svg>
            <span>Scan</span>
          </Link>
          <Link to="/auth" className="flex flex-col items-center gap-0.5 py-1 text-muted-foreground hover:text-primary">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" x2="3" y1="12" y2="12"/></svg>
            <span>Sign in</span>
          </Link>
        </div>
      )}
    </nav>
  );
}

function SiteFooter() {
  const [isAuthed, setIsAuthed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase.auth.getUser();
      if (!cancelled) setIsAuthed(!!data.user);
    }
    void refresh();
    let sub: { unsubscribe: () => void } | null = null;
    void import("@/integrations/supabase/client").then(({ supabase }) => {
      const { data } = supabase.auth.onAuthStateChange((e) => {
        if (e === "SIGNED_IN" || e === "SIGNED_OUT" || e === "USER_UPDATED") void refresh();
      });
      sub = data.subscription;
    });
    return () => { cancelled = true; sub?.unsubscribe(); };
  }, []);
  if (isAuthed) return null;
  return (
    <footer className="mt-16 border-t bg-surface/30">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 md:grid-cols-4">
        <div className="sm:col-span-2">
          <div className="flex items-center gap-2 font-display text-base font-black">
            <img src="/eazyxpro-logo.png" alt="EazyXPro" className="h-6 w-auto" />
            <span className="text-primary">EazyXPro</span>
            <span className="ml-2 text-foreground">Chart Scanner</span>
          </div>
          <p className="mt-3 max-w-sm text-xs text-muted-foreground leading-relaxed">
            Grounded strictly in the EazyXPro strategy vault. Educational analysis, not financial advice.
          </p>
        </div>
        <div>
          <div className="mb-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Product</div>
          <ul className="space-y-2 text-xs">
            <li><Link to="/" className="hover:text-primary">Scanner</Link></li>
            <li><Link to="/history" className="hover:text-primary">Journal</Link></li>
            <li><Link to="/auth" className="hover:text-primary">Sign in</Link></li>
          </ul>
        </div>
        <div>
          <div className="mb-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Support & Social</div>
          <ul className="space-y-2 text-xs">
            <li><a href="https://t.me/richforeverglobal" target="_blank" rel="noreferrer" className="hover:text-primary">Telegram support</a></li>
            <li><a href="https://t.me/rfgaichartscanner" target="_blank" rel="noreferrer" className="hover:text-primary">Telegram updates group</a></li>
            <li><a href="https://instagram.com/richforeverglobal" target="_blank" rel="noreferrer" className="hover:text-primary">Instagram</a></li>
            <li><a href="https://tiktok.com/@richforeverglobal" target="_blank" rel="noreferrer" className="hover:text-primary">TikTok</a></li>
          </ul>
        </div>
        <div>
          <div className="mb-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Legal & Company</div>
          <ul className="space-y-2 text-xs">
            <li><Link to="/legal/terms" className="hover:text-primary">Terms</Link></li>
            <li><Link to="/about" className="hover:text-primary">About us</Link></li>
            <li><Link to="/legal/disclaimer" className="hover:text-primary">Risk warning</Link></li>
            <li><Link to="/legal/privacy" className="hover:text-primary">Privacy</Link></li>
            <li><Link to="/legal/refund" className="hover:text-primary">Refund Policy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-muted-foreground">
          <span>© {new Date().getFullYear()} EazyXPro · Chart Scanner</span>
          <span>@richforeverglobal</span>
        </div>
      </div>
    </footer>
  );
}


function AppStatusGate({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [status, setStatus] = useState<{ maintenance_mode: boolean; publish_mode: boolean; allowed?: boolean; maintenance_access_mode?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("@/integrations/supabase/client").then(async ({ supabase }) => {
      const { data } = await supabase.auth.getSession();
      return fetch("/api/app-status", { headers: data.session?.access_token ? { Authorization: `Bearer ${data.session.access_token}` } : {} });
    })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (!cancelled && data) setStatus(data); })
      .catch(() => { if (!cancelled) setStatus({ maintenance_mode: false, publish_mode: true }); });
    return () => { cancelled = true; };
  }, []);

  if (!status || pathname.startsWith("/rfg-control-8k2m4x")) return <>{children}</>;
  if (status.maintenance_mode && status.allowed === false) return <StatusPage title="Maintenance Mode" message="EazyXPro is temporarily offline for your access level while admins complete updates. Please check back shortly." />;
  if (!status.publish_mode && pathname !== "/auth") return <StatusPage title="Launch Paused" message="EazyXPro is not publicly available right now. Admins can re-enable Publish Mode from Control Settings." />;
  return <>{children}</>;
}

function StatusPage({ title, message }: { title: string; message: string }) {
  return (
    <main className="grid min-h-[calc(100vh-10rem)] place-items-center px-4">
      <section className="glass max-w-xl rounded-3xl p-8 text-center">
        <div className="mx-auto mb-4 h-2 w-24 rounded-full bg-primary" />
        <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{message}</p>
        <a href="https://t.me/richforeverglobal" target="_blank" rel="noreferrer" className="mt-6 inline-flex rounded-md border border-primary/40 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10">Telegram support</a>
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
        {isHome && <SiteFooter />}
      </AppStatusGate>
    </QueryClientProvider>
  );
}
