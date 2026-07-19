import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  UserPlus,
  BookOpen,
  Brain,
  History,
  NotebookPen,
  Newspaper,
  KeyRound,
  Bell,
  BarChart3,
  Settings as SettingsIcon,
  Info,
  FileText,
  Search,
  ScanLine,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Radio,
  Send,
  Trophy,
  Clock,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { authHeaders } from "@/components/AuthGate";

export const Route = createFileRoute("/_authenticated/rfg-control-8k2m4x")({
  head: () => ({
    meta: [
      { title: "RFG Control — RFG AI Chart Scanner" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

async function apiFetch(url: string, init: RequestInit = {}) {
  const auth = await authHeaders();
  const headers = new Headers(init.headers);
  Object.entries(auth).forEach(([k, v]) => headers.set(k, v));
  return fetch(url, { ...init, headers });
}

interface Strategy {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  enabled: boolean;
  created_at: string;
  short_code?: string | null;
  weight?: number | null;
}

interface Doc {
  id: string;
  strategy_id: string;
  kind: string;
  title: string;
  mime: string | null;
  created_at: string;
  extracted_text: string | null;
}

interface Analysis {
  id: string;
  pair: string | null;
  verdict: string;
  confidence: string | null;
  confidence_score: number | null;
  image_count: number;
  created_at: string;
}

interface Testimonial {
  id: string;
  display_name: string | null;
  plan_label: string;
  comment: string | null;
  image_urls: string[];
  status: "pending" | "approved" | "rejected";
  email?: string | null;
  created_at: string;
}

interface TelegramSignal {
  id: string;
  analysis_id: string | null;
  pair: string | null;
  timeframe: string | null;
  direction: string | null;
  confidence: number | null;
  status: string;
  published_at: string;
}

interface AdminUser {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  status: "pending" | "approved" | "rejected" | "suspended";
  created_at: string;
  roles: string[];
  scan_count: number;
  has_unlimited_scans?: boolean;
  plan_code?: string | null;
  subscription_status?: string | null;
  bonus_scans_remaining?: number;
}

type BillingPayment = {
  id: string;
  email: string;
  product_code: string;
  amount_usd: number;
  amount_zar: number;
  status: string;
  verified_at: string | null;
  created_at: string;
  provider_reference: string | null;
};

type BillingAnalytics = {
  summary: {
    totalRevenueUsd: number;
    totalRevenueZar: number;
    paymentCount: number;
    activeSubscribers: number;
    cancelledAtPeriodEnd: number;
    proSubscribers: number;
    eliteSubscribers: number;
    monthlyRecurringRevenueUsd: number;
  };
  payments: BillingPayment[];
};

type Section =
  | "dashboard"
  | "scanner"
  | "strategies"
  | "knowledge"
  | "members"
  | "pending"
  | "active"
  | "history"
  | "pendingTestimonials"
  | "publishedTestimonials"
  | "signals"
  | "telegram"
  | "journal"
  | "news"
  | "api"
  | "notifications"
  | "analytics"
  | "settings"
  | "about"
  | "terms";

const NAV: Array<{ id: Section; label: string; icon: React.ComponentType<{ className?: string }>; group: string }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Overview" },
  { id: "scanner", label: "Scanner", icon: ScanLine, group: "Overview" },
  { id: "strategies", label: "Strategy Library", icon: BookOpen, group: "AI" },
  { id: "knowledge", label: "AI Knowledge", icon: Brain, group: "AI" },
  { id: "members", label: "Members", icon: Users, group: "Users" },
  { id: "pending", label: "Pending Approvals", icon: UserPlus, group: "Users" },
  { id: "active", label: "Active Users", icon: UserCheck, group: "Users" },
  { id: "history", label: "Analysis History", icon: History, group: "Data" },
  { id: "pendingTestimonials", label: "Pending Testimonials", icon: MessageSquare, group: "Telegram" },
  { id: "publishedTestimonials", label: "Published Testimonials", icon: Trophy, group: "Telegram" },
  { id: "signals", label: "Signal History", icon: Radio, group: "Telegram" },
  { id: "telegram", label: "Telegram Integration", icon: Send, group: "Telegram" },
  { id: "journal", label: "Trading Journal", icon: NotebookPen, group: "Data" },
  { id: "news", label: "News Management", icon: Newspaper, group: "Platform" },
  { id: "api", label: "API Management", icon: KeyRound, group: "Platform" },
  { id: "notifications", label: "Notifications", icon: Bell, group: "Platform" },
  { id: "analytics", label: "Analytics", icon: BarChart3, group: "Platform" },
  { id: "settings", label: "Settings", icon: SettingsIcon, group: "System" },
  { id: "about", label: "About", icon: Info, group: "System" },
  { id: "terms", label: "Terms & Conditions", icon: FileText, group: "System" },
];

function AdminPage() {
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [section, setSection] = useState<Section>("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [docsByStrategy, setDocsByStrategy] = useState<Record<string, Doc[]>>({});
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pendingTestimonials, setPendingTestimonials] = useState<Testimonial[]>([]);
  const [publishedTestimonials, setPublishedTestimonials] = useState<Testimonial[]>([]);
  const [signals, setSignals] = useState<TelegramSignal[]>([]);
  const [signalStats, setSignalStats] = useState({ total: 0, winRate: 0, avgConfidence: 0, tp1: 0, tp2: 0, fullTargets: 0, stopLosses: 0 });
  const [telegramStatus, setTelegramStatus] = useState<{ configured: boolean; missing: string[] } | null>(null);
  const [billingAnalytics, setBillingAnalytics] = useState<BillingAnalytics | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");

  useEffect(() => {
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) { navigate({ to: "/auth" }); return; }
      const { data: roles } = await supabase
        .from("user_roles").select("role").eq("user_id", userData.user.id);
      const isAdmin = (roles ?? []).some((r) => r.role === "admin" || r.role === "super_admin");
      setAllowed(isAdmin);
      setChecked(true);
      if (!isAdmin) navigate({ to: "/" });
    })();
  }, [navigate]);

  const loadStrategies = useCallback(async () => {
    const res = await apiFetch("/api/strategies");
    if (res.ok) { const d = await res.json(); setStrategies(d.strategies ?? []); }
  }, []);
  const loadDocs = useCallback(async (sid: string) => {
    const res = await apiFetch(`/api/documents?strategyId=${sid}`);
    if (res.ok) { const d = await res.json(); setDocsByStrategy((p) => ({ ...p, [sid]: d.documents ?? [] })); }
  }, []);
  const loadHistory = useCallback(async () => {
    const res = await apiFetch("/api/history");
    if (res.ok) { const d = await res.json(); setAnalyses(d.analyses ?? []); }
  }, []);
  const loadUsers = useCallback(async (q = "") => {
    const res = await apiFetch(`/api/admin-users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    if (res.ok) { const d = await res.json(); setUsers(d.users ?? []); }
  }, []);
  const loadTelegramStatus = useCallback(async () => {
    const res = await apiFetch("/api/telegram");
    if (res.ok) setTelegramStatus(await res.json());
  }, []);
  const loadTestimonials = useCallback(async () => {
    const [pending, published] = await Promise.all([
      apiFetch("/api/testimonials?status=pending"),
      apiFetch("/api/testimonials?status=approved"),
    ]);
    if (pending.ok) setPendingTestimonials((await pending.json()).testimonials ?? []);
    if (published.ok) setPublishedTestimonials((await published.json()).testimonials ?? []);
  }, []);
  const loadSignals = useCallback(async () => {
    const res = await apiFetch("/api/signals");
    if (res.ok) {
      const d = await res.json();
      setSignals(d.signals ?? []);
      setSignalStats(d.stats ?? { total: 0, winRate: 0, avgConfidence: 0, tp1: 0, tp2: 0, fullTargets: 0, stopLosses: 0 });
    }
  }, []);
  const loadBillingAnalytics = useCallback(async () => {
    const res = await apiFetch("/api/admin-billing");
    if (res.ok) setBillingAnalytics(await res.json());
  }, []);

  useEffect(() => {
    if (!allowed) return;
    loadStrategies();
    loadHistory();
    loadUsers();
    loadTelegramStatus();
    loadTestimonials();
    loadSignals();
    loadBillingAnalytics();
  }, [allowed, loadStrategies, loadHistory, loadUsers, loadTelegramStatus, loadTestimonials, loadSignals, loadBillingAnalytics]);

  const decideTestimonial = useCallback(async (id: string, action: "approve" | "reject") => {
    const res = await apiFetch("/api/testimonials", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action }) });
    if (!res.ok) alert(await res.text());
    await loadTestimonials();
    await loadTelegramStatus();
  }, [loadTestimonials, loadTelegramStatus]);

  const sendSignal = useCallback(async (analysisId: string) => {
    const res = await apiFetch("/api/signals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ analysisId }) });
    if (!res.ok) alert(await res.text());
    await loadSignals();
    await loadTelegramStatus();
  }, [loadSignals, loadTelegramStatus]);

  const updateSignalStatus = useCallback(async (id: string, status: string) => {
    const res = await apiFetch("/api/signals", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, status }) });
    if (!res.ok) alert(await res.text());
    await loadSignals();
  }, [loadSignals]);

  const updateUser = useCallback(async (id: string, patch: { status?: AdminUser["status"]; roleAction?: "grant_admin" | "revoke_admin"; unlimitedScans?: boolean; giftScans?: number; convertToPlan?: "pro" | "elite" }) => {
    const res = await apiFetch("/api/admin-users", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) alert(await res.text());
    loadUsers(userQuery);
  }, [loadUsers, userQuery]);

  const updateUserStatus = useCallback(async (id: string, status: AdminUser["status"]) => updateUser(id, { status }), [updateUser]);

  const stats = useMemo(() => ({
    total: users.length,
    pending: users.filter((u) => u.status === "pending").length,
    active: users.filter((u) => u.status === "approved").length,
    suspended: users.filter((u) => u.status === "suspended").length,
    strategies: strategies.length,
    enabledStrategies: strategies.filter((s) => s.enabled).length,
    scans: analyses.length,
    trialUsers: users.filter((u) => (u.plan_code ?? "free_trial") === "free_trial").length,
    proSubscribers: users.filter((u) => u.plan_code === "pro" && u.subscription_status === "active").length,
    eliteSubscribers: users.filter((u) => u.plan_code === "elite" && u.subscription_status === "active").length,
  }), [users, strategies, analyses]);

  if (!checked) return <div className="p-20 text-center text-sm text-muted-foreground">Verifying access…</div>;
  if (!allowed) return null;

  const groups = NAV.reduce<Record<string, typeof NAV>>((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});

  const filteredUsers = (statusFilter: AdminUser["status"] | "all") =>
    users.filter((u) => statusFilter === "all" || u.status === statusFilter);

  return (
    <div className="flex min-h-[calc(100vh-3rem)] w-full bg-background">
      {/* Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r bg-surface/60 backdrop-blur transition-all ${collapsed ? "w-16" : "w-60"}`}
      >
        <div className="flex items-center justify-between px-3 py-4 border-b">
          {!collapsed && <span className="text-xs font-bold uppercase tracking-widest text-primary">RFG Control</span>}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-accent"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-4">
          {Object.entries(groups).map(([group, items]) => (
            <div key={group}>
              {!collapsed && (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                  {group}
                </div>
              )}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = section === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setSection(item.id)}
                      title={collapsed ? item.label : undefined}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition ${
                        active
                          ? "bg-primary/15 text-primary font-medium"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t p-2">
          <a
            href="/"
            title={collapsed ? "Back to app" : undefined}
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Back to app</span>}
          </a>
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/50 md:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ type: "tween", duration: 0.2 }}
              className="fixed inset-y-0 left-0 z-50 w-64 border-r bg-surface md:hidden overflow-y-auto"
            >
              <div className="px-3 py-4 border-b text-xs font-bold uppercase tracking-widest text-primary">RFG Control</div>
              <nav className="p-2 space-y-4">
                {Object.entries(groups).map(([group, items]) => (
                  <div key={group}>
                    <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{group}</div>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => { setSection(item.id); setMobileOpen(false); }}
                          className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${active ? "bg-primary/15 text-primary" : "text-muted-foreground"}`}
                        >
                          <Icon className="h-4 w-4" />{item.label}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main */}
      <main className="flex-1 min-w-0">
        <div className="flex items-center justify-between border-b bg-surface/40 px-4 py-3 md:px-6">
          <div className="flex items-center gap-2">
            <button
              className="md:hidden rounded-md border p-2"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <LayoutDashboard className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-lg font-bold">{NAV.find((n) => n.id === section)?.label ?? "Dashboard"}</h1>
              <p className="text-xs text-muted-foreground">RFG AI Chart Scanner admin console</p>
            </div>
          </div>
          <div className="rounded-md border border-primary/40 bg-primary/10 px-3 py-1 text-[11px] text-primary">Super Admin</div>
        </div>

        <div className="p-4 md:p-6">
          {section === "dashboard" && <DashboardView stats={stats} onGo={setSection} />}

          {section === "members" && (
            <UsersView
              users={filteredUsers("all")}
              userQuery={userQuery}
              setUserQuery={(q) => { setUserQuery(q); loadUsers(q); }}
              onStatus={updateUserStatus}
              onUserPatch={updateUser}
              title="All members"
              emptyText="No members match your search."
            />
          )}
          {section === "pending" && (
            <UsersView
              users={filteredUsers("pending")}
              userQuery={userQuery}
              setUserQuery={(q) => { setUserQuery(q); loadUsers(q); }}
              onStatus={updateUserStatus}
              onUserPatch={updateUser}
              title="Awaiting approval"
              emptyText="No pending signups. All caught up."
            />
          )}
          {section === "active" && (
            <UsersView
              users={filteredUsers("approved")}
              userQuery={userQuery}
              setUserQuery={(q) => { setUserQuery(q); loadUsers(q); }}
              onStatus={updateUserStatus}
              onUserPatch={updateUser}
              title="Active users"
              emptyText="No active users yet."
            />
          )}

          {section === "strategies" && (
            <StrategiesView
              strategies={strategies}
              docsByStrategy={docsByStrategy}
              expandedId={expandedId}
              setExpandedId={setExpandedId}
              loadStrategies={loadStrategies}
              loadDocs={loadDocs}
            />
          )}

          {section === "history" && <HistoryView analyses={analyses} onSendSignal={sendSignal} telegramConfigured={telegramStatus?.configured ?? false} />}
          {section === "pendingTestimonials" && <TestimonialsView title="Pending Testimonials" testimonials={pendingTestimonials} pending onDecide={decideTestimonial} />}
          {section === "publishedTestimonials" && <TestimonialsView title="Published Testimonials" testimonials={publishedTestimonials} />}
          {section === "signals" && <SignalsView signals={signals} stats={signalStats} onStatus={updateSignalStatus} />}
          {section === "telegram" && <TelegramSettings status={telegramStatus} />}

          {section === "scanner" && (
            <ComingSoon title="Live Scanner View" note="Open the main scanner from the home page. A read-only admin monitor is coming here soon." action={{ label: "Open Scanner", onClick: () => navigate({ to: "/" }) }} />
          )}
          {section === "knowledge" && (
            <ComingSoon title="AI Knowledge Graph" note="A visualization of how uploaded strategies, rules and examples connect. The Strategy Library is where you add the knowledge itself." />
          )}
          {section === "journal" && (
            <ComingSoon title="Trading Journal" note="Users mark saved analyses as Win / Loss / Open with optional P/L. Admin roll-up coming next." />
          )}
          {section === "news" && (
            <ComingSoon title="News Management" note="Economic calendar + market news feed. Wired to Marketaux / Newsdata / Finnhub keys already in secrets. Editor UI shipping next." />
          )}
          {section === "api" && (
            <ComingSoon title="API Management" note="Rotate keys, view usage per endpoint, throttle callers." />
          )}
          {section === "notifications" && (
            <ComingSoon title="Notifications" note="Browser + mobile push for saved setups and platform updates." />
          )}
          {section === "analytics" && (
            <BillingAnalyticsView data={billingAnalytics} trialUsers={stats.trialUsers} />
          )}
          {section === "settings" && <TrialSettingsView />}
          {section === "about" && (
            <div className="glass rounded-xl p-6 max-w-3xl">
              <h2 className="text-xl font-bold mb-2">About RFG AI Chart Scanner</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                RFG AI Chart Scanner is a premium trading assistant that analyzes uploaded chart screenshots against the administrator's proprietary strategy library. It saves traders hours of screen time by delivering a structured plan — entry, stop, targets, and the confluences behind them — using only the rules you've uploaded.
              </p>
            </div>
          )}
          {section === "terms" && (
            <div className="glass rounded-xl p-6 max-w-3xl prose prose-invert prose-sm">
              <h2 className="text-xl font-bold mb-2">Terms & Conditions</h2>
              <p className="text-sm text-muted-foreground">
                RFG AI Chart Scanner provides educational trading analysis. Signals are generated from the administrator's uploaded strategies and are not financial advice. Users trade at their own risk. By using the platform you agree not to redistribute strategy content or reverse-engineer the analysis engine.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

/* ---------- Sub-views ---------- */

function DashboardView({
  stats,
  onGo,
}: {
  stats: { total: number; pending: number; active: number; suspended: number; strategies: number; enabledStrategies: number; scans: number; trialUsers: number; proSubscribers: number; eliteSubscribers: number };
  onGo: (s: Section) => void;
}) {
  const cards = [
    { label: "Total Members", value: stats.total, icon: Users, go: "members" as const },
    { label: "Pending Approvals", value: stats.pending, icon: UserPlus, go: "pending" as const, accent: stats.pending > 0 },
    { label: "Active Users", value: stats.active, icon: UserCheck, go: "active" as const },
    { label: "Suspended", value: stats.suspended, icon: Users, go: "members" as const },
    { label: "Strategies", value: `${stats.enabledStrategies}/${stats.strategies}`, icon: BookOpen, go: "strategies" as const },
    { label: "Total Scans", value: stats.scans, icon: History, go: "history" as const },
    { label: "Trial Users", value: stats.trialUsers, icon: Clock, go: "members" as const },
    { label: "Pro Subscribers", value: stats.proSubscribers, icon: Trophy, go: "members" as const },
    { label: "Elite Subscribers", value: stats.eliteSubscribers, icon: Trophy, go: "members" as const },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <button
            key={c.label}
            onClick={() => onGo(c.go)}
            className={`glass rounded-xl p-5 text-left transition hover:border-primary/50 ${c.accent ? "border-primary/50 ring-1 ring-primary/30" : ""}`}
          >
            <div className="flex items-center justify-between">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">{c.label}</div>
              <Icon className="h-4 w-4 text-primary" />
            </div>
            <div className="mt-2 text-3xl font-black">{c.value}</div>
          </button>
        );
      })}
    </div>
  );
}

function BillingAnalyticsView({ data, trialUsers }: { data: BillingAnalytics | null; trialUsers: number }) {
  if (!data) return <div className="glass rounded-xl p-6 text-sm text-muted-foreground">Loading billing analytics...</div>;
  const { summary, payments } = data;
  const cards = [
    { label: "Active subscribers", value: summary.activeSubscribers },
    { label: "Trial users", value: trialUsers },
    { label: "Cancellation queue", value: summary.cancelledAtPeriodEnd },
    { label: "Monthly recurring revenue", value: `$${summary.monthlyRecurringRevenueUsd.toFixed(2)}` },
    { label: "Total revenue", value: `$${summary.totalRevenueUsd.toFixed(2)}` },
    { label: "Successful payments", value: summary.paymentCount },
    { label: "Pro", value: summary.proSubscribers },
    { label: "Elite", value: summary.eliteSubscribers },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Subscription analytics</h2>
        <p className="mt-1 text-sm text-muted-foreground">Live totals from verified Paystack payments and active subscription records.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => <div key={card.label} className="glass rounded-xl p-4"><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{card.label}</p><p className="mt-2 text-2xl font-black">{card.value}</p></div>)}
      </div>
      <div className="glass overflow-hidden rounded-xl">
        <div className="border-b px-5 py-4"><h3 className="font-semibold">Recent payment history</h3></div>
        {payments.length === 0 ? <p className="px-5 py-8 text-sm text-muted-foreground">No Paystack payments have been recorded yet.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-surface-elevated text-[10px] uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Date</th><th className="p-3">Customer</th><th className="p-3">Plan</th><th className="p-3">Amount</th><th className="p-3">Status</th><th className="p-3">Reference</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id} className="border-t"><td className="p-3 text-xs text-muted-foreground">{new Date(payment.verified_at ?? payment.created_at).toLocaleDateString()}</td><td className="p-3">{payment.email}</td><td className="p-3 capitalize">{payment.product_code}</td><td className="p-3">${Number(payment.amount_usd).toFixed(2)}</td><td className="p-3 capitalize">{payment.status}</td><td className="p-3 font-mono text-[10px] text-muted-foreground">{payment.provider_reference ?? "-"}</td></tr>)}</tbody></table></div>}
      </div>
    </div>
  );
}

function UsersView({
  users,
  userQuery,
  setUserQuery,
  onStatus,
  onUserPatch,
  title,
  emptyText,
}: {
  users: AdminUser[];
  userQuery: string;
  setUserQuery: (q: string) => void;
  onStatus: (id: string, status: AdminUser["status"]) => void;
  onUserPatch: (id: string, patch: { roleAction?: "grant_admin" | "revoke_admin"; unlimitedScans?: boolean; giftScans?: number; convertToPlan?: "pro" | "elite" }) => void;
  title: string;
  emptyText: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title} <span className="text-muted-foreground font-normal">· {users.length}</span></h2>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            placeholder="Search email or name…"
            className="w-64 rounded-md border bg-background pl-8 pr-3 py-2 text-sm"
          />
        </div>
      </div>
      <div className="glass overflow-hidden rounded-xl">
        {users.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">{emptyText}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-elevated text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3">User</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Scans</th>
                  <th className="p-3">Joined</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t align-middle">
                    <td className="p-3">
                      <div className="font-medium">{u.full_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                      <div className="mt-1 text-[10px] text-muted-foreground">{u.plan_code ?? "free_trial"} · {u.subscription_status ?? "none"}{u.has_unlimited_scans ? " · unlimited scans" : ""}{u.bonus_scans_remaining ? ` · +${u.bonus_scans_remaining} gifted` : ""}</div>
                    </td>
                    <td className="p-3"><StatusBadge status={u.status} /></td>
                    <td className="p-3 text-xs">
                      {u.roles.length ? u.roles.map((r) => (
                        <span key={r} className="mr-1 rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase">{r}</span>
                      )) : <span className="text-muted-foreground">user</span>}
                    </td>
                    <td className="p-3 mono text-xs">{u.scan_count}</td>
                    <td className="p-3 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {u.status !== "approved" && (
                          <button onClick={() => onStatus(u.id, "approved")} className="rounded-md border border-bull/50 bg-bull/10 px-2.5 py-1 text-[11px] text-bull hover:bg-bull/20">Approve</button>
                        )}
                        {u.status === "pending" && (
                          <button onClick={() => onStatus(u.id, "rejected")} className="rounded-md border border-destructive/50 px-2.5 py-1 text-[11px] text-destructive hover:bg-destructive/10">Reject</button>
                        )}
                        {u.status === "approved" && (
                          <button onClick={() => onStatus(u.id, "suspended")} className="rounded-md border px-2.5 py-1 text-[11px] hover:bg-accent">Suspend</button>
                        )}
                        {u.status === "suspended" && (
                          <button onClick={() => onStatus(u.id, "approved")} className="rounded-md border border-primary/50 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10">Reactivate</button>
                        )}
                        {u.roles.includes("admin") ? (
                          <button onClick={() => onUserPatch(u.id, { roleAction: "revoke_admin" })} className="rounded-md border px-2.5 py-1 text-[11px] hover:bg-accent">Remove admin</button>
                        ) : (
                          <button onClick={() => onUserPatch(u.id, { roleAction: "grant_admin" })} className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10">Make admin</button>
                        )}
                        <button onClick={() => onUserPatch(u.id, { unlimitedScans: !u.has_unlimited_scans })} className="rounded-md border px-2.5 py-1 text-[11px] hover:bg-accent">{u.has_unlimited_scans ? "Limit scans" : "Unlimited scans"}</button>
                        {u.plan_code !== "pro" && (
                          <button onClick={() => onUserPatch(u.id, { convertToPlan: "pro" })} className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10">Convert to Pro</button>
                        )}
                        {u.plan_code !== "elite" && (
                          <button onClick={() => onUserPatch(u.id, { convertToPlan: "elite" })} className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10">Convert to Elite</button>
                        )}
                        <GiftScansControl userId={u.id} onGift={(amount) => onUserPatch(u.id, { giftScans: amount })} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

type TrialSettings = {
  trial_enabled: boolean;
  trial_days: number;
  trial_scan_limit_daily: number | null;
  trial_scan_limit_total: number | null;
};

function TrialSettingsView() {
  const [settings, setSettings] = useState<TrialSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const auth = await authHeaders();
    const res = await fetch("/api/admin-settings", { headers: auth });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (patch: Partial<TrialSettings>) => {
    setSaving(true);
    setSaved(false);
    const auth = await authHeaders();
    const res = await fetch("/api/admin-settings", {
      method: "PATCH",
      headers: { "content-type": "application/json", ...auth },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
    setSaving(false);
  };

  if (loading || !settings) {
    return <div className="glass rounded-xl p-6 max-w-2xl text-sm text-muted-foreground">Loading trial settings…</div>;
  }

  return (
    <div className="glass rounded-xl p-6 max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold mb-1">Free Trial Settings</h2>
        <p className="text-sm text-muted-foreground">
          Controls the trial every new registered user gets automatically. Changes apply immediately to everyone still inside their trial window — no code change or redeploy needed.
        </p>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-4">
        <div>
          <div className="font-medium text-sm">Free trial enabled</div>
          <div className="text-xs text-muted-foreground">Turn off to require payment immediately for all new sign-ups.</div>
        </div>
        <button
          onClick={() => save({ trial_enabled: !settings.trial_enabled })}
          disabled={saving}
          className={`rounded-md px-4 py-2 text-xs font-semibold ${settings.trial_enabled ? "bg-bull/20 text-bull border border-bull/50" : "bg-destructive/10 text-destructive border border-destructive/40"}`}
        >
          {settings.trial_enabled ? "Enabled" : "Disabled"}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SettingField
          label="Trial length (days)"
          value={settings.trial_days}
          onSave={(v) => save({ trial_days: v })}
          min={1}
          max={90}
        />
        <SettingField
          label="Scans per day"
          value={settings.trial_scan_limit_daily}
          onSave={(v) => save({ trial_scan_limit_daily: v })}
          min={1}
          max={500}
          allowNull
        />
        <SettingField
          label="Total scans (whole trial)"
          value={settings.trial_scan_limit_total}
          onSave={(v) => save({ trial_scan_limit_total: v })}
          min={1}
          max={5000}
          allowNull
        />
      </div>
      <p className="text-xs text-muted-foreground">Leave "Total scans" blank for no overall cap — only the daily limit applies. {saved && <span className="text-bull">Saved.</span>}</p>
    </div>
  );
}

function SettingField({
  label,
  value,
  onSave,
  min,
  max,
  allowNull,
}: {
  label: string;
  value: number | null;
  onSave: (v: number | null) => void;
  min: number;
  max: number;
  allowNull?: boolean;
}) {
  const [local, setLocal] = useState(value == null ? "" : String(value));
  useEffect(() => setLocal(value == null ? "" : String(value)), [value]);
  return (
    <div>
      <label className="mb-1 block text-xs text-muted-foreground">{label}</label>
      <div className="flex gap-1.5">
        <input
          type="number"
          min={min}
          max={max}
          value={local}
          placeholder={allowNull ? "unlimited" : undefined}
          onChange={(e) => setLocal(e.target.value)}
          className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
        />
        <button
          onClick={() => onSave(local.trim() === "" ? null : Math.max(min, Math.min(max, Number(local))))}
          className="rounded-md border border-primary/40 px-2.5 py-1.5 text-xs text-primary hover:bg-primary/10"
        >
          Save
        </button>
      </div>
    </div>
  );
}

function GiftScansControl({ userId, onGift }: { userId: string; onGift: (amount: number) => void }) {
  const [value, setValue] = useState("10");
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min={1}
        max={1000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Gift scans to user ${userId}`}
        className="w-14 rounded-md border bg-background px-1.5 py-1 text-[11px]"
      />
      <button
        onClick={() => {
          const amount = Math.floor(Number(value));
          if (!Number.isFinite(amount) || amount <= 0) return;
          onGift(amount);
        }}
        className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10"
      >
        Gift scans
      </button>
    </div>
  );
}

function StatusBadge({ status }: { status: AdminUser["status"] }) {
  const map: Record<AdminUser["status"], string> = {
    pending: "border-yellow-500/50 bg-yellow-500/10 text-yellow-500",
    approved: "border-bull/50 bg-bull/10 text-bull",
    rejected: "border-destructive/50 bg-destructive/10 text-destructive",
    suspended: "border-muted-foreground/40 bg-muted text-muted-foreground",
  };
  return <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${map[status]}`}>{status}</span>;
}

function ComingSoon({ title, note, action }: { title: string; note: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="glass rounded-xl p-10 text-center max-w-2xl mx-auto">
      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-primary/10 text-primary">
        <SettingsIcon className="h-5 w-5" />
      </div>
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{note}</p>
      <div className="mt-4 inline-block rounded-md border border-primary/40 bg-primary/10 px-3 py-1 text-[11px] uppercase tracking-widest text-primary">
        In Development
      </div>
      {action && (
        <div className="mt-5">
          <button onClick={action.onClick} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{action.label}</button>
        </div>
      )}
    </div>
  );
}

/* ---------- Existing strategy + history views ---------- */

const DOC_KINDS: Array<{ value: string; label: string }> = [
  { value: "pdf", label: "PDF Strategy Guide" },
  { value: "note", label: "Note / Rule (text)" },
  { value: "chart", label: "Annotated Chart" },
  { value: "win_example", label: "Winning Example" },
  { value: "loss_example", label: "Losing Example" },
  { value: "correction", label: "Correction" },
];

function StrategiesView({
  strategies, docsByStrategy, expandedId, setExpandedId, loadStrategies, loadDocs,
}: {
  strategies: Strategy[];
  docsByStrategy: Record<string, Doc[]>;
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
  loadStrategies: () => void;
  loadDocs: (id: string) => void;
}) {
  const [builtin, setBuiltin] = useState<Array<{ name: string; source: string; chars: number }>>([]);
  useEffect(() => {
    (async () => {
      const res = await apiFetch("/api/strategy-library");
      if (res.ok) { const d = await res.json(); setBuiltin(d.builtin ?? []); }
    })();
  }, []);

  return (
    <div className="space-y-6">
      {/* Built-in vault — always available to the AI */}
      <div className="glass rounded-xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">Built-in Strategy Vault</h2>
            <p className="text-xs text-muted-foreground">
              {builtin.length} PDF strategies bundled with the AI. Always active, always used on every scan.
            </p>
          </div>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
            {builtin.length} ACTIVE
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {builtin.map((b) => (
            <div key={b.source} className="flex items-center gap-2 rounded-lg border bg-background/50 px-3 py-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium">{b.name}</div>
                <div className="mono text-[10px] text-muted-foreground">{(b.chars / 1000).toFixed(1)}k chars</div>
              </div>
              <span className="h-2 w-2 rounded-full bg-bull shadow-[0_0_6px_rgb(0,200,120)]" aria-label="active" />
            </div>
          ))}
          {builtin.length === 0 && (
            <p className="text-xs text-muted-foreground">Loading bundled strategies…</p>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <NewStrategyForm onCreated={loadStrategies} />
        <div className="space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Custom strategies</div>
          {strategies.length === 0 && (
            <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
              No custom strategies yet. The built-in vault above is already powering every scan. Create a custom one on the left to add your own PDFs, notes, or examples.
            </div>
          )}
        <AnimatePresence>
          {strategies.map((s) => (
            <motion.div key={s.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass overflow-hidden rounded-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {s.short_code && (
                      <span className="rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 mono text-[10px] font-bold text-primary">{s.short_code}</span>
                    )}
                    <h3 className="truncate font-semibold">{s.name}</h3>
                    {s.category && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase tracking-wider">{s.category}</span>
                    )}
                    <span className="text-[10px] text-muted-foreground">Weight {s.weight ?? 1}</span>
                  </div>
                  {s.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{s.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input type="checkbox" checked={s.enabled}
                      onChange={async (e) => {
                        await apiFetch("/api/strategies", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: s.id, enabled: e.target.checked }) });
                        loadStrategies();
                      }} />
                    <span className={s.enabled ? "text-bull" : "text-muted-foreground"}>{s.enabled ? "Enabled" : "Disabled"}</span>
                  </label>
                  <button
                    onClick={async () => { if (expandedId !== s.id) await loadDocs(s.id); setExpandedId(expandedId === s.id ? null : s.id); }}
                    className="rounded-md border px-3 py-1 text-xs hover:bg-accent"
                  >
                    {expandedId === s.id ? "Close" : "Manage docs"}
                  </button>
                  <button
                    onClick={async () => {
                      if (!confirm(`Delete "${s.name}" and all its documents?`)) return;
                      await apiFetch("/api/strategies", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: s.id }) });
                      loadStrategies();
                    }}
                    className="rounded-md border border-destructive/50 px-3 py-1 text-xs text-destructive hover:bg-destructive/10"
                  >Delete</button>
                </div>
              </div>
              {expandedId === s.id && (
                <DocsPanel strategyId={s.id} docs={docsByStrategy[s.id] ?? []} onChange={() => loadDocs(s.id)} />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function HistoryView({ analyses, onSendSignal, telegramConfigured }: { analyses: Analysis[]; onSendSignal: (id: string) => void; telegramConfigured: boolean }) {
  return (
    <div className="glass overflow-hidden rounded-xl">
      {analyses.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">No analyses yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-elevated text-left text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="p-3">Time</th><th className="p-3">Pair</th><th className="p-3">Verdict</th><th className="p-3">Confidence</th><th className="p-3">Images</th><th className="p-3 text-right">Telegram</th>
              </tr>
            </thead>
            <tbody>
              {analyses.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="p-3 text-muted-foreground mono text-xs">{new Date(a.created_at).toLocaleString()}</td>
                  <td className="p-3 mono">{a.pair ?? "—"}</td>
                  <td className="p-3">{a.verdict}</td>
                  <td className="p-3">{a.confidence} {a.confidence_score != null ? `(${a.confidence_score})` : ""}</td>
                  <td className="p-3">{a.image_count}</td>
                  <td className="p-3 text-right"><button disabled={!telegramConfigured} onClick={() => onSendSignal(a.id)} className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10 disabled:opacity-40">Send to Telegram</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


function TestimonialsView({ title, testimonials, pending, onDecide }: { title: string; testimonials: Testimonial[]; pending?: boolean; onDecide?: (id: string, action: "approve" | "reject") => void }) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">{title} <span className="text-muted-foreground font-normal">· {testimonials.length}</span></h2>
      <div className="grid gap-3 lg:grid-cols-2">
        {testimonials.length === 0 && <div className="glass rounded-xl p-8 text-sm text-muted-foreground">Nothing here yet.</div>}
        {testimonials.map((t) => (
          <div key={t.id} className="glass rounded-xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold">{t.display_name || "Anonymous"}</div>
                <div className="text-xs text-muted-foreground">{t.plan_label} · {new Date(t.created_at).toLocaleString()}</div>
                {t.email && <div className="text-[11px] text-muted-foreground">{t.email}</div>}
              </div>
              <span className="rounded-full border px-2 py-0.5 text-[10px] uppercase text-muted-foreground">{t.status}</span>
            </div>
            {t.comment && <p className="mt-3 text-sm text-muted-foreground">{t.comment}</p>}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {(t.image_urls ?? []).slice(0, 4).map((src, i) => <img key={i} src={src} alt="testimonial" className="h-20 w-full rounded-md border object-cover" />)}
            </div>
            {pending && onDecide && (
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => onDecide(t.id, "reject")} className="rounded-md border border-destructive/50 px-3 py-1 text-xs text-destructive hover:bg-destructive/10">Reject</button>
                <button onClick={() => onDecide(t.id, "approve")} className="rounded-md border border-primary/50 bg-primary/10 px-3 py-1 text-xs text-primary hover:bg-primary/20">Approve & Publish</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SignalsView({ signals, stats, onStatus }: { signals: TelegramSignal[]; stats: { total: number; winRate: number; avgConfidence: number; tp1: number; tp2: number; fullTargets: number; stopLosses: number }; onStatus: (id: string, status: string) => void }) {
  const statuses = [["tp1_hit", "TP1 HIT"], ["tp2_hit", "TP2 HIT"], ["full_target_hit", "FULL TARGET"], ["stop_loss_hit", "STOP LOSS"], ["still_running", "STILL RUNNING"]];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[ ["Total", stats.total], ["Win Rate", `${stats.winRate}%`], ["Avg Confidence", `${stats.avgConfidence}%`], ["TP1", stats.tp1], ["TP2", stats.tp2], ["Stop Losses", stats.stopLosses] ].map(([k,v]) => <div key={k} className="glass rounded-xl p-4"><div className="text-[10px] uppercase text-muted-foreground">{k}</div><div className="text-2xl font-black">{v}</div></div>)}
      </div>
      <div className="glass overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-surface-elevated text-left text-[10px] uppercase tracking-wider text-muted-foreground"><tr><th className="p-3">Signal</th><th className="p-3">Confidence</th><th className="p-3">Status</th><th className="p-3 text-right">Update</th></tr></thead>
          <tbody>{signals.map((s) => <tr key={s.id} className="border-t"><td className="p-3"><div className="font-medium">{s.pair || "Unknown"} {s.direction || ""}</div><div className="text-xs text-muted-foreground">{s.timeframe || "Auto"} · {new Date(s.published_at).toLocaleString()}</div></td><td className="p-3">{s.confidence ?? "—"}</td><td className="p-3 text-xs uppercase">{s.status.replaceAll("_", " ")}</td><td className="p-3"><div className="flex flex-wrap justify-end gap-1">{statuses.map(([id,label]) => <button key={id} onClick={() => onStatus(s.id, id)} className="rounded-md border px-2 py-1 text-[10px] hover:bg-accent">{label}</button>)}</div></td></tr>)}</tbody>
        </table>
        {signals.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">No Telegram signals published yet.</div>}
      </div>
    </div>
  );
}

function TelegramSettings({ status }: { status: { configured: boolean; missing: string[] } | null }) {
  const missing = status?.missing ?? [];
  return (
    <div className="glass rounded-xl p-6 max-w-4xl space-y-4">
      <div>
        <h2 className="text-xl font-bold">Telegram Integration</h2>
        <p className="mt-1 text-sm text-muted-foreground">Used for testimonial approvals and official signal broadcasts.</p>
      </div>
      <div className={`rounded-lg border p-4 ${status?.configured ? "border-bull/50 bg-bull/10 text-bull" : "border-amber-500/50 bg-amber-500/10 text-amber-300"}`}>
        {status?.configured ? "Connected. Testimonial and signal publishing is live." : `Telegram not configured. Missing: ${missing.join(", ") || "loading…"}`}
      </div>
      <ol className="list-decimal space-y-3 pl-5 text-sm text-muted-foreground">
        <li><strong className="text-foreground">Bot Token:</strong> Open Telegram, search for BotFather, send /newbot, follow the prompts, then add the token as TELEGRAM_BOT_TOKEN in Vercel Environment Variables.</li>
        <li><strong className="text-foreground">Private Admin Group Chat ID:</strong> Add the bot to your private admin group, send a message, open https://api.telegram.org/botYOUR_BOT_TOKEN/getUpdates, then copy the group chat id into TELEGRAM_ADMIN_GROUP_CHAT_ID.</li>
        <li><strong className="text-foreground">Official Channel Chat ID:</strong> Add the bot as an admin in your official channel, post once, use getUpdates, then copy the channel chat id into TELEGRAM_CHANNEL_CHAT_ID.</li>
        <li>After adding or changing env vars, redeploy the Vercel project so the app can read them.</li>
      </ol>
    </div>
  );
}

function NewStrategyForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [weight, setWeight] = useState(1);
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        setBusy(true);
        await apiFetch("/api/strategies", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, category, description, short_code: shortCode, weight }),
        });
        setName(""); setShortCode(""); setCategory(""); setDescription(""); setWeight(1); setBusy(false); onCreated();
      }}
      className="glass sticky top-24 h-fit space-y-3 rounded-xl p-5"
    >
      <h2 className="font-semibold">New Strategy</h2>
      <div className="grid grid-cols-[1fr_90px] gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Eagle Way" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Code</label>
          <input value={shortCode} onChange={(e) => setShortCode(e.target.value.toUpperCase().slice(0, 6))} placeholder="EW" className="w-full rounded-md border bg-background px-2 py-2 mono text-sm uppercase" />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Category</label>
        <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Reversal, Scalping" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Weight ({weight}) — how much this strategy counts toward the final signal</label>
        <input type="range" min={1} max={10} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="w-full" />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Description</label>
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short summary; the AI reads this too." className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      </div>
      <button disabled={busy} className="glow-primary w-full rounded-md bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {busy ? "Creating…" : "Create Strategy"}
      </button>
    </form>
  );
}

const KB_PHASES = [
  "Uploading file…",
  "Reading document…",
  "Extracting trading rules…",
  "Learning patterns & confluences…",
  "Updating knowledge base…",
  "Optimizing scanner…",
];

function DocsPanel({ strategyId, docs, onChange }: { strategyId: string; docs: Doc[]; onChange: () => void }) {
  const [kind, setKind] = useState("pdf");
  const [title, setTitle] = useState("");
  const [noteText, setNoteText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [done, setDone] = useState(false);
  const [reprocessId, setReprocessId] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setBusy(true); setDone(false); setPhaseIdx(0);
    // Kick off staggered phases so the admin sees real progress feedback while the AI extracts.
    const phaseTimer = setInterval(() => {
      setPhaseIdx((p) => (p < KB_PHASES.length - 1 ? p + 1 : p));
    }, 1200);
    try {
      const form = new FormData();
      form.set("strategyId", strategyId);
      form.set("kind", kind);
      form.set("title", title || (file?.name ?? "Untitled"));
      if (kind === "note") {
        if (!noteText.trim()) { setError("Note text required"); setBusy(false); clearInterval(phaseTimer); return; }
        form.set("noteText", noteText);
      } else {
        if (!file) { setError("File required"); setBusy(false); clearInterval(phaseTimer); return; }
        form.set("file", file);
      }
      const res = await apiFetch("/api/documents", { method: "POST", body: form });
      clearInterval(phaseTimer);
      if (!res.ok) {
        setError(await res.text());
      } else {
        setPhaseIdx(KB_PHASES.length - 1);
        setDone(true);
        setTitle(""); setNoteText(""); setFile(null);
        onChange();
        setTimeout(() => { setDone(false); setPhaseIdx(0); }, 2400);
      }
    } finally { setBusy(false); }
  };

  const reprocess = async (id: string) => {
    setReprocessId(id); setError(null);
    try {
      const res = await apiFetch("/api/documents", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) setError(await res.text());
      else onChange();
    } finally { setReprocessId(null); }
  };

  return (
    <div className="border-t bg-surface-elevated/40 p-4">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[160px_1fr_auto]">
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-md border bg-background px-2 py-2 text-sm" disabled={busy}>
          {DOC_KINDS.map((k) => (<option key={k.value} value={k.value}>{k.label}</option>))}
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" className="rounded-md border bg-background px-3 py-2 text-sm" disabled={busy} />
        <button disabled={busy} className="glow-primary rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {busy ? "Processing…" : "Analyze & Add to Knowledge Base"}
        </button>
        {kind === "note" ? (
          <textarea rows={3} value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Paste rules, notes, or corrections here…" className="sm:col-span-3 w-full rounded-md border bg-background px-3 py-2 text-sm" disabled={busy} />
        ) : (
          <input type="file" accept={kind === "pdf" ? "application/pdf,.pdf" : "image/*,application/pdf"} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="sm:col-span-3 rounded-md border bg-background px-3 py-2 text-sm" disabled={busy} />
        )}
      </form>

      <AnimatePresence>
        {(busy || done) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-4 overflow-hidden rounded-lg border border-primary/30 bg-primary/5 p-4"
          >
            <div className="mb-2 flex items-center justify-between text-xs font-semibold">
              <span className="text-primary">
                {done ? "✓ Knowledge Base Updated Successfully" : "Processing Strategy…"}
              </span>
              <span className="mono text-[10px] text-muted-foreground">
                {Math.min(phaseIdx + 1, KB_PHASES.length)}/{KB_PHASES.length}
              </span>
            </div>
            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-background">
              <motion.div
                className="h-full bg-gradient-to-r from-primary to-primary/60"
                initial={{ width: 0 }}
                animate={{ width: `${((phaseIdx + (done ? 1 : 0.5)) / KB_PHASES.length) * 100}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
            <ul className="space-y-1 text-xs">
              {KB_PHASES.map((label, i) => {
                const state = done || i < phaseIdx ? "done" : i === phaseIdx ? "active" : "pending";
                return (
                  <li
                    key={label}
                    className={`flex items-center gap-2 ${
                      state === "done" ? "text-bull" : state === "active" ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    <span className="grid h-4 w-4 place-items-center">
                      {state === "done" ? (
                        <span className="text-[10px]">✓</span>
                      ) : state === "active" ? (
                        <motion.span
                          className="h-1.5 w-1.5 rounded-full bg-primary"
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 1, repeat: Infinity }}
                        />
                      ) : (
                        <span className="h-1 w-1 rounded-full bg-muted-foreground/50" />
                      )}
                    </span>
                    <span>{label}</span>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

      <div className="mt-4 space-y-2">
        {docs.length === 0 && (<p className="text-xs text-muted-foreground">No documents uploaded yet.</p>)}
        {docs.map((d) => {
          const canReprocess = d.kind !== "note";
          const chars = d.extracted_text?.length ?? 0;
          return (
            <div key={d.id} className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase tracking-wider">{d.kind}</span>
                  <span className="truncate font-medium">{d.title}</span>
                  {chars > 0 ? (
                    <span className="rounded-full border border-bull/40 bg-bull/10 px-1.5 py-0.5 mono text-[10px] text-bull">
                      {(chars / 1000).toFixed(1)}k chars in KB
                    </span>
                  ) : (
                    <span className="rounded-full border border-yellow-500/40 bg-yellow-500/10 px-1.5 py-0.5 mono text-[10px] text-yellow-500">
                      no text extracted
                    </span>
                  )}
                </div>
                {d.extracted_text && (<p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{d.extracted_text.slice(0, 200)}</p>)}
              </div>
              <div className="flex items-center gap-2">
                {canReprocess && (
                  <button
                    onClick={() => reprocess(d.id)}
                    disabled={reprocessId === d.id}
                    className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10 disabled:opacity-50"
                  >
                    {reprocessId === d.id ? "Re-analyzing…" : "Re-analyze"}
                  </button>
                )}
                <button
                  onClick={async () => {
                    if (!confirm("Delete this document?")) return;
                    await apiFetch("/api/documents", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: d.id }) });
                    onChange();
                  }}
                  className="text-xs text-muted-foreground hover:text-destructive"
                >Remove</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
