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
import { SignalsPanel } from "@/components/admin/SignalsPanel";
import { SystemPanel } from "@/components/admin/SystemPanel";


import { BrandBackdrop } from "@/components/brand/BrandBackdrop";

export const Route = createFileRoute("/_authenticated/cb-control-no-acces")({
  head: () => ({
    meta: [
      { title: "CB Control — Coyn Booster" },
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

interface StrategyIntake {
  id: string;
  title: string;
  filename: string;
  extracted_text: string;
  extraction_json: {
    name?: string;
    category?: string;
    description?: string;
    indicators?: string[];
    entries?: string[];
    exits?: string[];
    confirmations?: string[];
    riskManagement?: string[];
    marketStructure?: string[];
    psychology?: string[];
    timeframes?: string[];
  };
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

interface Analysis {
  id: string;
  pair: string | null;
  verdict: string;
  confidence: string | null;
  confidence_score: number | null;
  image_count: number;
  created_at: string;
  mode?: string | null;
  outcome?: "win" | "loss" | "open" | "breakeven" | null;
  pnl_amount?: number | null;
  pnl_currency?: "USD" | "ZAR" | "EUR" | "GBP" | "NGN" | null;
  journal_notes?: string | null;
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
  pair: string | null;
  order_type: string | null;
  entry: string | null;
  stop_loss: string | null;
  tp1: string | null;
  tp2: string | null;
  tp3: string | null;
  risk_note: string | null;
  confidence: number | null;
  status: string;
  published_at: string | null;
  created_at: string;
}


interface Broker {
  id: string;
  name: string;
  logo_url: string | null;
  description: string;
  feature_1: string | null;
  feature_2: string | null;
  feature_3: string | null;
  referral_url: string;
  referral_code: string | null;
  enabled: boolean;
  sort_order: number;
  created_at: string;
}

interface Announcement {
  id: string;
  title: string;
  body: string;
  priority: "low" | "normal" | "high" | "urgent";
  pinned: boolean;
  hidden: boolean;
  scheduled_at: string | null;
  expires_at: string | null;
  created_at: string;
}

interface MarketNewsItem {
  id: string;
  title: string;
  summary: string;
  kind: "market_update" | "economic_event";
  impact: "low" | "medium" | "high";
  scheduled_for: string | null;
  source_url: string | null;
  published: boolean;
  created_at: string;
}

interface AdminUser {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  status: "pending" | "approved" | "rejected" | "suspended";
  created_at: string;
  roles: string[];
  manual_access_until?: string | null;
  plan_code?: string | null;
  subscription_status?: string | null;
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

interface AiUsageEntry {
  id: string;
  created_at: string;
  provider: string;
  model: string;
  success: boolean;
  input_tokens: number | null;
  output_tokens: number | null;
  estimated_cost: number | null;
  purpose: string | null;
}

type Section =
  | "comingSoon"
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
  | "journal"
  | "api"
  | "announcements"
  | "brokers"
  | "analytics"
  | "settings"
  | "system"
  | "about"
  | "terms"
  | "usage";

function confirmContinue() {
  return window.confirm("Are you sure you want to continue?");
}

const NAV: Array<{
  id: Section;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
}> = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard, group: "Workspace" },
  { id: "scanner", label: "Scanner activity", icon: ScanLine, group: "Workspace" },
  { id: "strategies", label: "Strategy library", icon: BookOpen, group: "Workspace" },
  { id: "members", label: "Users & access", icon: Users, group: "Management" },
  {
    id: "analytics",
    label: "Subscriptions & payments",
    icon: BarChart3,
    group: "Management",
  },
  { id: "usage", label: "AI usage", icon: Brain, group: "Management" },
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
  const [signalStats, setSignalStats] = useState({
    total: 0,
    winRate: 0,
    avgConfidence: 0,
    tp1: 0,
    tp2: 0,
    fullTargets: 0,
    stopLosses: 0,
  });
  const [billingAnalytics, setBillingAnalytics] = useState<BillingAnalytics | null>(null);
  const [aiUsage, setAiUsage] = useState<AiUsageEntry[]>([]);
  const [aiUsageError, setAiUsageError] = useState("");

  const [brokers, setBrokers] = useState<Broker[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [builtinStrategyCount, setBuiltinStrategyCount] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      try {
        const response = await apiFetch("/api/admin-session");
        if (response.status === 401) {
          await navigate({ to: "/auth" });
          return;
        }
        if (response.status === 403) {
          await navigate({ to: "/" });
          return;
        }
        if (!response.ok)
          throw new Error(`Admin access could not be verified (HTTP ${response.status}).`);
        if (active) setAllowed(true);
      } catch (error) {
        console.error("[admin-access]", error);
        await navigate({ to: "/auth" });
      } finally {
        if (active) setChecked(true);
      }
    }
    void verifyAdmin();
    return () => {
      active = false;
    };
  }, [navigate]);

  const loadStrategies = useCallback(async () => {
    const res = await apiFetch("/api/strategies");
    if (res.ok) {
      const d = await res.json();
      setStrategies(d.strategies ?? []);
    }
  }, []);
  const loadDocs = useCallback(async (sid: string) => {
    const res = await apiFetch(`/api/documents?strategyId=${sid}`);
    if (res.ok) {
      const d = await res.json();
      setDocsByStrategy((p) => ({ ...p, [sid]: d.documents ?? [] }));
    }
  }, []);
  const loadHistory = useCallback(async () => {
    const res = await apiFetch("/api/history");
    if (res.ok) {
      const d = await res.json();
      setAnalyses(d.analyses ?? []);
    }
  }, []);
  const loadUsers = useCallback(async (q = "") => {
    const res = await apiFetch(`/api/admin-users${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    if (res.ok) {
      const d = await res.json();
      setUsers(d.users ?? []);
    }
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
      setSignalStats(
        d.stats ?? {
          total: 0,
          winRate: 0,
          avgConfidence: 0,
          tp1: 0,
          tp2: 0,
          fullTargets: 0,
          stopLosses: 0,
        },
      );
    }
  }, []);
  const loadBillingAnalytics = useCallback(async () => {
    const res = await apiFetch("/api/admin-billing");
    if (res.ok) setBillingAnalytics(await res.json());
  }, []);
  const loadAiUsage = useCallback(async () => {
    const res = await apiFetch("/api/ai-providers");
    if (!res.ok) {
      setAiUsageError(await res.text());
      return;
    }
    const data = await res.json();
    setAiUsage(data.logs ?? []);
    setAiUsageError("");
  }, []);
  const loadBuiltinStrategies = useCallback(async () => {
    const res = await apiFetch("/api/strategy-library");
    if (res.ok) {
      const data = await res.json();
      setBuiltinStrategyCount((data.builtin ?? []).length);
    }
  }, []);
  const loadBrokers = useCallback(async () => {
    const res = await apiFetch("/api/admin-settings?brokers-admin=1");
    if (res.ok) {
      const data = await res.json();
      setBrokers(data.brokers ?? []);
    }
  }, []);
  const loadAnnouncements = useCallback(async () => {
    const res = await apiFetch("/api/admin-settings?announcements-admin=1");
    if (res.ok) {
      const data = await res.json();
      setAnnouncements(data.announcements ?? []);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    loadStrategies();
    loadHistory();
    loadUsers();
    loadBillingAnalytics();
    loadAiUsage();
  }, [
    allowed,
    loadStrategies,
    loadHistory,
    loadUsers,
    loadBillingAnalytics,
    loadAiUsage,
  ]);


  const decideTestimonial = useCallback(
    async (id: string, action: "approve" | "reject") => {
      if (!confirmContinue()) return;
      const res = await apiFetch("/api/testimonials", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (!res.ok) alert(await res.text());
      await loadTestimonials();
    },
    [loadTestimonials],
  );

  const sendSignal = useCallback(
    async (analysisId: string) => {
      if (!confirmContinue()) return;
      const res = await apiFetch("/api/signals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ analysisId }),
      });
      if (!res.ok) alert(await res.text());
      await loadSignals();
    },
    [loadSignals],
  );


  const updateSignalStatus = useCallback(
    async (id: string, status: string) => {
      if (!confirmContinue()) return;
      const res = await apiFetch("/api/signals", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) alert(await res.text());
      await loadSignals();
    },
    [loadSignals],
  );

  const updateUser = useCallback(
    async (
      id: string,
      patch: {
        status?: AdminUser["status"];
        roleAction?: "grant_admin" | "revoke_admin";
        convertToPlan?: "free_trial" | "pro" | "elite";
        grantAccessHours?: number;
      },
    ) => {
      if (!confirmContinue()) return;
      const res = await apiFetch("/api/admin-users", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, ...patch }),
      });
      if (!res.ok) alert(await res.text());
      loadUsers(userQuery);
    },
    [loadUsers, userQuery],
  );

  const updateUserStatus = useCallback(
    async (id: string, status: AdminUser["status"]) => updateUser(id, { status }),
    [updateUser],
  );

  const stats = useMemo(
    () => ({
      total: users.length,
      active: users.filter((u) => u.status === "approved").length,
      suspended: users.filter((u) => u.status === "suspended").length,
      strategies: strategies.length,
      enabledStrategies: strategies.filter((s) => s.enabled).length,
      scans: analyses.length,
      proSubscribers: users.filter(
        (u) => u.plan_code === "pro" && u.subscription_status === "active",
      ).length,
      eliteSubscribers: users.filter(
        (u) => u.plan_code === "elite" && u.subscription_status === "active",
      ).length,
    }),
    [users, strategies, analyses],
  );

  if (!checked)
    return <div className="p-20 text-center text-sm text-muted-foreground">Verifying access…</div>;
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
          {!collapsed && (
            <span className="text-xs font-bold uppercase tracking-widest text-primary">
              CB Control
            </span>
          )}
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
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-foreground/50 md:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "tween", duration: 0.2 }}
              className="fixed inset-y-0 left-0 z-50 w-64 border-r bg-surface md:hidden overflow-y-auto"
            >
              <div className="px-3 py-4 border-b text-xs font-bold uppercase tracking-widest text-primary">
                CB Control
              </div>
              <nav className="p-2 space-y-4">
                {Object.entries(groups).map(([group, items]) => (
                  <div key={group}>
                    <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      {group}
                    </div>
                    {items.map((item) => {
                      const Icon = item.icon;
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            setSection(item.id);
                            setMobileOpen(false);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${active ? "bg-primary/15 text-primary" : "text-muted-foreground"}`}
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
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
              <h1 className="text-lg font-bold">
                {NAV.find((n) => n.id === section)?.label ?? "Dashboard"}
              </h1>
              <p className="text-xs text-muted-foreground">CB owner console</p>
            </div>
          </div>
          <div className="rounded-md border border-primary/40 bg-primary/10 px-3 py-1 text-[11px] text-primary">
            Super Admin
          </div>
        </div>

        <div className="p-4 md:p-6">
          {section === "dashboard" && <DashboardView stats={stats} onGo={setSection} />}

          {section === "members" && (
            <UsersView
              users={filteredUsers("all")}
              userQuery={userQuery}
              setUserQuery={(q) => {
                setUserQuery(q);
                loadUsers(q);
              }}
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
              setUserQuery={(q) => {
                setUserQuery(q);
                loadUsers(q);
              }}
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
              setUserQuery={(q) => {
                setUserQuery(q);
                loadUsers(q);
              }}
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

          {section === "history" && (
            <HistoryView
              analyses={analyses}
              onSendSignal={sendSignal}
            />
          )}

          {section === "pendingTestimonials" && (
            <TestimonialsView
              title="Pending Testimonials"
              testimonials={pendingTestimonials}
              pending
              onDecide={decideTestimonial}
            />
          )}
          {section === "publishedTestimonials" && (
            <TestimonialsView title="Published Testimonials" testimonials={publishedTestimonials} />
          )}
          {section === "signals" && (
            <div className="space-y-6">
              <SignalsPanel authHeaders={authHeaders} />
              <SignalsView signals={signals} stats={signalStats} onStatus={updateSignalStatus} />
            </div>
          )}

          {section === "scanner" && (

            <LiveScannerView
              analyses={analyses}
              onRefresh={loadHistory}
              onOpenScanner={() => navigate({ to: "/" })}
            />
          )}
          {section === "knowledge" && (
            <KnowledgeMapView
              strategies={strategies}
              builtinCount={builtinStrategyCount}
              docsByStrategy={docsByStrategy}
              loadDocs={loadDocs}
              onOpenStrategies={() => setSection("strategies")}
            />
          )}
          {section === "journal" && <JournalRollupView analyses={analyses} />}
          {section === "api" && <IntegrationVerificationView />}
          {section === "comingSoon" && <ComingSoonView />}
          {section === "announcements" && (
            <AnnouncementManagementView
              announcements={announcements}
              onChange={loadAnnouncements}
            />
          )}
          {section === "brokers" && (
            <BrokerManagementView brokers={brokers} onChange={loadBrokers} />
          )}
          {section === "analytics" && (
            <BillingAnalyticsView data={billingAnalytics} />
          )}
          {section === "usage" && (
            <AiUsageView logs={aiUsage} error={aiUsageError} onRefresh={loadAiUsage} />
          )}
          {section === "settings" && <TrialSettingsView />}
          {section === "system" && <SystemPanel authHeaders={authHeaders} />}

          {section === "about" && (
            <div className="glass rounded-xl p-6 max-w-3xl">
              <h2 className="text-xl font-bold mb-2">About Coyn Booster</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Coyn Booster is a trading dashboard preview. MT5 integration and automated
                execution are not connected. Existing strategy documents and chart-analysis
                services remain preserved for later integration.
              </p>
            </div>
          )}
          {section === "terms" && (
            <div className="glass rounded-xl p-6 max-w-3xl prose prose-invert prose-sm">
              <h2 className="text-xl font-bold mb-2">Terms & Conditions</h2>
              <p className="text-sm text-muted-foreground">
                Coyn Booster provides educational trading analysis. Signals are generated from the
                administrator's uploaded strategies and are not financial advice. Users trade at
                their own risk. By using the platform you agree not to redistribute strategy content
                or reverse-engineer the analysis engine.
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
  stats: {
    total: number;
    active: number;
    suspended: number;
    strategies: number;
    enabledStrategies: number;
    scans: number;
    proSubscribers: number;
    eliteSubscribers: number;
  };
  onGo: (s: Section) => void;
}) {
  const cards = [
    { label: "Users", value: stats.total, icon: Users, go: "members" as const },
    { label: "Active users", value: stats.active, icon: UserCheck, go: "members" as const },
    { label: "Suspended users", value: stats.suspended, icon: Users, go: "members" as const },
    {
      label: "Enabled strategies",
      value: `${stats.enabledStrategies}/${stats.strategies}`,
      icon: BookOpen,
      go: "strategies" as const,
    },
    { label: "Chart scans", value: stats.scans, icon: History, go: "scanner" as const },
    {
      label: "Active subscriptions",
      value: stats.proSubscribers + stats.eliteSubscribers,
      icon: Trophy,
      go: "analytics" as const,
    },
  ];
  return (
    <div className="relative isolate">
      <BrandBackdrop intensity={0.8} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c, i) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              onClick={() => onGo(c.go)}
              style={{ animationDelay: `${i * 45}ms` }}
              className="glass-card hover-lift sheen rise-in rounded-2xl p-5 text-left"
            >
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {c.label}
                </div>
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/12 text-primary ring-1 ring-primary/25">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-3xl font-black tracking-tight">{c.value}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const COMING_SOON = [
  {
    title: "Telegram",
    desc: "Telegram setup screens and broadcasts are parked until the active product is ready.",
  },
  {
    title: "Google Drive Sync",
    desc: "Auto-mirror strategy documents and scan exports to a connected Drive folder.",
  },
  {
    title: "MT5 Auto Trading",
    desc: "Push validated Coyn Booster setups straight to MetaTrader 5 with managed risk.",
  },
  {
    title: "Broker Synchronization",
    desc: "Live account balance, open positions and equity pulled from your broker.",
  },
  {
    title: "Cloud Backups",
    desc: "Scheduled encrypted snapshots of the vault, users and analysis history.",
  },
  {
    title: "Marketplace",
    desc: "Install extra analysis engines and community strategy packs in one click.",
  },
];

function ComingSoonView() {
  return (
    <div className="relative isolate">
      <BrandBackdrop intensity={0.6} />
      <div className="mb-6">
        <h2 className="text-2xl font-black tracking-tight">Coming Soon</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Planned modules. Nothing here is active yet — placeholders only.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {COMING_SOON.map((item, i) => (
          <div
            key={item.title}
            style={{ animationDelay: `${i * 60}ms` }}
            className="glass-card hover-lift rise-in relative overflow-hidden rounded-2xl p-6"
          >
            <span className="inline-flex rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.22em] text-primary">
              Coming Soon
            </span>
            <div className="mt-4 text-lg font-bold">{item.title}</div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
            <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-border/60">
              <div className="h-full w-1/3 rounded-full bg-primary/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LiveScannerView({
  analyses,
  onRefresh,
  onOpenScanner,
}: {
  analyses: Analysis[];
  onRefresh: () => void;
  onOpenScanner: () => void;
}) {
  const recent = analyses.slice(0, 12);
  const verdictClass = (verdict: string) => {
    const value = verdict.toUpperCase();
    if (value.includes("BUY")) return "border-bull/40 bg-bull/10 text-bull";
    if (value.includes("SELL")) return "border-bear/40 bg-bear/10 text-bear";
    return "border-border bg-surface-elevated text-muted-foreground";
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Scanner activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Read-only view of recent saved analysis results. The scanner is not launched from this
            preview.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onRefresh}
            className="rounded-md border px-3 py-2 text-xs font-medium hover:bg-accent"
          >
            Refresh feed
          </button>
          <button
            onClick={onOpenScanner}
            className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
          >
            Open dashboard preview
          </button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MonitorMetric label="Saved scans" value={String(analyses.length)} />
        <MonitorMetric
          label="Last 24 hours"
          value={String(
            analyses.filter(
              (analysis) => Date.now() - new Date(analysis.created_at).getTime() < 86_400_000,
            ).length,
          )}
        />
        <MonitorMetric
          label="Actionable now"
          value={String(analyses.filter((analysis) => /BUY|SELL/i.test(analysis.verdict)).length)}
        />
      </div>
      <div className="glass overflow-hidden rounded-xl">
        {recent.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No saved scans yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-elevated text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3">Time</th>
                  <th className="p-3">Pair</th>
                  <th className="p-3">Verdict</th>
                  <th className="p-3">Confidence</th>
                  <th className="p-3">Mode</th>
                  <th className="p-3">Charts</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((analysis) => (
                  <tr key={analysis.id} className="border-t">
                    <td className="p-3 text-xs text-muted-foreground">
                      {new Date(analysis.created_at).toLocaleString()}
                    </td>
                    <td className="p-3 font-medium">{analysis.pair || "Unspecified"}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${verdictClass(analysis.verdict)}`}
                      >
                        {analysis.verdict.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="p-3">
                      {analysis.confidence_score ?? analysis.confidence ?? "-"}
                    </td>
                    <td className="p-3 capitalize text-muted-foreground">{analysis.mode ?? "-"}</td>
                    <td className="p-3 text-muted-foreground">{analysis.image_count}</td>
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

function MonitorMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass rounded-xl p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-2xl font-black">{value}</p>
    </div>
  );
}

function JournalRollupView({ analyses }: { analyses: Analysis[] }) {
  const closed = analyses.filter(
    (analysis) => analysis.outcome === "win" || analysis.outcome === "loss",
  );
  const wins = closed.filter((analysis) => analysis.outcome === "win").length;
  const losses = closed.filter((analysis) => analysis.outcome === "loss").length;
  const winRate = closed.length ? Math.round((wins / closed.length) * 100) : 0;
  const open = analyses.filter((analysis) => analysis.outcome === "open").length;
  const unmarked = analyses.filter((analysis) => !analysis.outcome).length;
  const pnl = analyses.reduce<Record<string, number>>((total, analysis) => {
    if (analysis.pnl_amount != null && analysis.pnl_currency)
      total[analysis.pnl_currency] =
        (total[analysis.pnl_currency] ?? 0) + Number(analysis.pnl_amount);
    return total;
  }, {});

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Trading journal performance</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Aggregate outcomes from user-marked scans. P/L is grouped by currency and is not
          converted.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <MonitorMetric label="Closed trades" value={String(closed.length)} />
        <MonitorMetric label="Win rate" value={`${winRate}%`} />
        <MonitorMetric label="Wins / losses" value={`${wins} / ${losses}`} />
        <MonitorMetric label="Open trades" value={String(open)} />
        <MonitorMetric label="Unmarked scans" value={String(unmarked)} />
      </div>
      <div className="glass rounded-xl p-5">
        <h3 className="font-semibold">Reported net P/L</h3>
        <div className="mt-4 flex flex-wrap gap-3">
          {Object.entries(pnl).length === 0 ? (
            <p className="text-sm text-muted-foreground">No user P/L has been recorded yet.</p>
          ) : (
            Object.entries(pnl).map(([currency, amount]) => (
              <div
                key={currency}
                className={`rounded-lg border px-4 py-3 ${amount >= 0 ? "border-bull/40 bg-bull/10" : "border-bear/40 bg-bear/10"}`}
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {currency}
                </p>
                <p className={`mt-1 text-xl font-bold ${amount >= 0 ? "text-bull" : "text-bear"}`}>
                  {amount >= 0 ? "+" : ""}
                  {amount.toFixed(2)}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="glass overflow-hidden rounded-xl">
        <div className="border-b px-5 py-4">
          <h3 className="font-semibold">Recently journaled scans</h3>
        </div>
        {analyses
          .filter(
            (analysis) => analysis.outcome || analysis.journal_notes || analysis.pnl_amount != null,
          )
          .slice(0, 12).length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            No journal outcomes have been recorded yet.
          </p>
        ) : (
          <div className="divide-y">
            {analyses
              .filter(
                (analysis) =>
                  analysis.outcome || analysis.journal_notes || analysis.pnl_amount != null,
              )
              .slice(0, 12)
              .map((analysis) => (
                <div
                  key={analysis.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div>
                    <p className="font-medium">
                      {analysis.pair || "Unspecified"}{" "}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {analysis.verdict.replace(/_/g, " ")}
                      </span>
                    </p>
                    {analysis.journal_notes && (
                      <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
                        {analysis.journal_notes}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="capitalize">{analysis.outcome ?? "Unmarked"}</span>
                    {analysis.pnl_amount != null && (
                      <span className={analysis.pnl_amount >= 0 ? "text-bull" : "text-bear"}>
                        {analysis.pnl_amount >= 0 ? "+" : ""}
                        {analysis.pnl_amount.toFixed(2)} {analysis.pnl_currency}
                      </span>
                    )}
                    <span className="text-muted-foreground">
                      {new Date(analysis.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function KnowledgeMapView({
  strategies,
  builtinCount,
  docsByStrategy,
  loadDocs,
  onOpenStrategies,
}: {
  strategies: Strategy[];
  builtinCount: number;
  docsByStrategy: Record<string, Doc[]>;
  loadDocs: (id: string) => void;
  onOpenStrategies: () => void;
}) {
  useEffect(() => {
    strategies.forEach((strategy) => {
      if (!docsByStrategy[strategy.id]) loadDocs(strategy.id);
    });
  }, [strategies, docsByStrategy, loadDocs]);

  const enabled = strategies.filter((strategy) => strategy.enabled);
  const totalEnabled = enabled.length;
  const totalStrategies = strategies.length;
  const customDocumentCount = Object.values(docsByStrategy).reduce(
    (total, documents) => total + documents.length,
    0,
  );
  const extractedCustomCount = Object.values(docsByStrategy)
    .flat()
    .filter((document) => Boolean(document.extracted_text?.trim())).length;
  const documentCount = customDocumentCount + builtinCount;
  const extractedCount = extractedCustomCount + builtinCount;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">AI knowledge map</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Only enabled strategies and their extracted documents are available to the scanner.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenStrategies}
          className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
        >
          Upload or approve strategy
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MonitorMetric label="Enabled strategies" value={`${totalEnabled}/${totalStrategies}`} />
        <MonitorMetric label="Source documents" value={String(documentCount)} />
        <MonitorMetric label="Extracted for AI" value={String(extractedCount)} />
      </div>
      {strategies.length === 0 ? (
        <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
          Create and approve a strategy to begin building the scanner knowledge base.
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {strategies.map((strategy) => {
            const documents = docsByStrategy[strategy.id] ?? [];
            return (
              <article
                key={strategy.id}
                className={`glass rounded-xl p-5 ${strategy.enabled ? "" : "opacity-60"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                      Strategy
                    </p>
                    <h3 className="mt-1 font-semibold">{strategy.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {strategy.category || "Uncategorized"}
                      {strategy.weight ? ` · Weight ${strategy.weight}` : ""}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${strategy.enabled ? "border-bull/40 bg-bull/10 text-bull" : "border-border text-muted-foreground"}`}
                  >
                    {strategy.enabled ? "In scanner" : "Disabled"}
                  </span>
                </div>
                {strategy.description && (
                  <p className="mt-3 text-sm text-muted-foreground">{strategy.description}</p>
                )}
                <div className="mt-4 border-t pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Knowledge sources
                  </p>
                  {documents.length === 0 ? (
                    <p className="mt-2 text-xs text-muted-foreground">No documents attached.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {documents.map((document) => (
                        <li
                          key={document.id}
                          className="flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="truncate">{document.title}</span>
                          <span
                            className={document.extracted_text?.trim() ? "text-bull" : "text-warn"}
                          >
                            {document.extracted_text?.trim() ? "Extracted" : "Pending text"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NewsManagementView() {
  const blank = {
    title: "",
    summary: "",
    kind: "market_update" as MarketNewsItem["kind"],
    impact: "medium" as MarketNewsItem["impact"],
    scheduledFor: "",
    sourceUrl: "",
    published: false,
  };
  const [items, setItems] = useState<MarketNewsItem[]>([]);
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const response = await apiFetch("/api/admin-settings?news=1");
    if (response.ok) setItems((await response.json()).items ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await apiFetch("/api/admin-settings?news=1", {
      method: editingId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...form, id: editingId }),
    });
    if (!response.ok) setError(await response.text());
    else {
      setForm(blank);
      setEditingId(null);
      await load();
    }
    setBusy(false);
  };
  const edit = (item: MarketNewsItem) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      summary: item.summary,
      kind: item.kind,
      impact: item.impact,
      scheduledFor: item.scheduled_for ? item.scheduled_for.slice(0, 16) : "",
      sourceUrl: item.source_url ?? "",
      published: item.published,
    });
  };
  const remove = async (id: string) => {
    if (!confirmContinue()) return;
    const response = await apiFetch("/api/admin-settings?news=1", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) setError(await response.text());
    else await load();
  };
  const impactClass = (impact: MarketNewsItem["impact"]) =>
    impact === "high"
      ? "text-bear border-bear/40 bg-bear/10"
      : impact === "medium"
        ? "text-warn border-warn/40 bg-warn/10"
        : "text-muted-foreground border-border";

  return (
    <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
      <section className="glass h-fit rounded-xl p-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
            Market operations
          </p>
          <h2 className="mt-1 font-semibold">
            {editingId ? "Edit market item" : "Add market item"}
          </h2>
        </div>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input
            value={form.title}
            onChange={(event) => update("title", event.target.value)}
            placeholder="Headline or event name"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            required
            maxLength={180}
          />
          <textarea
            value={form.summary}
            onChange={(event) => update("summary", event.target.value)}
            placeholder="Context, expected volatility, or key levels"
            className="w-full resize-none rounded-md border bg-background px-3 py-2 text-sm"
            rows={5}
            required
            maxLength={3000}
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={form.kind}
              onChange={(event) => update("kind", event.target.value as MarketNewsItem["kind"])}
              className="rounded-md border bg-background px-2 py-2 text-sm"
            >
              <option value="market_update">Market update</option>
              <option value="economic_event">Economic event</option>
            </select>
            <select
              value={form.impact}
              onChange={(event) => update("impact", event.target.value as MarketNewsItem["impact"])}
              className="rounded-md border bg-background px-2 py-2 text-sm"
            >
              <option value="low">Low impact</option>
              <option value="medium">Medium impact</option>
              <option value="high">High impact</option>
            </select>
          </div>
          <input
            type="datetime-local"
            value={form.scheduledFor}
            onChange={(event) => update("scheduledFor", event.target.value)}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <input
            type="url"
            value={form.sourceUrl}
            onChange={(event) => update("sourceUrl", event.target.value)}
            placeholder="Source URL (optional)"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.published}
              onChange={(event) => update("published", event.target.checked)}
            />{" "}
            Publish to the member feed
          </label>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              disabled={busy}
              className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? "Saving..." : editingId ? "Save changes" : "Add item"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(blank);
                }}
                className="rounded-md border px-3 py-2 text-xs"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Economic calendar and market updates</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage the items that are ready for the member news feed.
            </p>
          </div>
          <button onClick={() => void load()} className="rounded-md border px-3 py-2 text-xs">
            Refresh
          </button>
        </div>
        {items.length === 0 ? (
          <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
            No market items have been created.
          </div>
        ) : (
          items.map((item) => (
            <article key={item.id} className="glass rounded-xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-accent px-2 py-1 text-[10px] font-semibold uppercase tracking-wider">
                      {item.kind.replace("_", " ")}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${impactClass(item.impact)}`}
                    >
                      {item.impact}
                    </span>
                    {item.published && (
                      <span className="rounded-md border border-bull/40 bg-bull/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-bull">
                        Published
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 font-semibold">{item.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {item.summary}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => edit(item)}
                    className="rounded-md border px-2.5 py-1.5 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => void remove(item.id)}
                    className="rounded-md border border-destructive/40 px-2.5 py-1.5 text-xs text-destructive"
                  >
                    Delete
                  </button>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                {item.scheduled_for && (
                  <span>Scheduled: {new Date(item.scheduled_for).toLocaleString()}</span>
                )}
                {item.source_url && (
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    Source
                  </a>
                )}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function AnnouncementManagementView({
  announcements,
  onChange,
}: {
  announcements: Announcement[];
  onChange: () => void;
}) {
  const blank = {
    title: "",
    body: "",
    priority: "normal" as Announcement["priority"],
    pinned: false,
    hidden: false,
  };
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const edit = (announcement: Announcement) => {
    setEditingId(announcement.id);
    setForm({
      title: announcement.title,
      body: announcement.body,
      priority: announcement.priority,
      pinned: announcement.pinned,
      hidden: announcement.hidden,
    });
  };
  const reset = () => {
    setEditingId(null);
    setForm(blank);
    setError(null);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const payload = {
      ...form,
      id: editingId,
    };
    const res = await apiFetch("/api/admin-settings?announcements-admin=1", {
      method: editingId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) setError(await res.text());
    else {
      reset();
      await onChange();
    }
    setBusy(false);
  };
  const remove = async (id: string) => {
    if (!confirmContinue()) return;
    const res = await apiFetch("/api/admin-settings?announcements-admin=1", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) setError(await res.text());
    else await onChange();
  };
  return (
    <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
      <section className="glass h-fit rounded-xl p-5">
        <div className="flex items-center gap-3">
          <img src="/coyn-booster-mark.svg" alt="Coyn Booster" className="h-10 w-10 rounded-md object-contain" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
              Public announcements
            </p>
            <h2 className="mt-1 font-semibold">
              {editingId ? "Edit announcement" : "Add announcement"}
            </h2>
          </div>
        </div>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input
            value={form.title}
            onChange={(e) => update("title", e.target.value)}
            placeholder="Announcement title"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            required
          />
          <textarea
            value={form.body}
            onChange={(e) => update("body", e.target.value)}
            placeholder="Announcement message"
            rows={5}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            required
          />
          <select
            value={form.priority}
            onChange={(e) => update("priority", e.target.value as Announcement["priority"])}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="low">Low</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.pinned}
              onChange={(e) => update("pinned", e.target.checked)}
            />
            Pinned
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.hidden}
              onChange={(e) => update("hidden", e.target.checked)}
            />
            Hidden
          </label>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              disabled={busy}
              className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
            >
              {busy ? "Saving..." : editingId ? "Save announcement" : "Add announcement"}
            </button>
            {editingId && (
              <button type="button" onClick={reset} className="rounded-md border px-3 py-2 text-xs">
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold">Announcements</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These show as their own public announcement popup, separate from recommended brokers.
          </p>
        </div>
        {announcements.length === 0 ? (
          <div className="glass rounded-xl p-8 text-sm text-muted-foreground">
            No announcements configured yet.
          </div>
        ) : (
          announcements.map((announcement) => (
            <article key={announcement.id} className="glass rounded-xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <img src="/coyn-booster-mark.svg" alt="" className="h-9 w-9 shrink-0 rounded-md object-contain" />
                  <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">{announcement.title}</h3>
                    <span className="rounded-full border px-2 py-0.5 text-[10px] text-primary">
                      {announcement.priority}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] ${announcement.hidden ? "text-muted-foreground" : "text-bull border-bull/40"}`}
                    >
                      {announcement.hidden ? "Hidden" : "Visible"}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {announcement.body}
                  </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => edit(announcement)}
                    className="rounded-md border px-2.5 py-1.5 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => void remove(announcement.id)}
                    className="rounded-md border border-destructive/40 px-2.5 py-1.5 text-xs text-destructive"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function BrokerManagementView({ brokers, onChange }: { brokers: Broker[]; onChange: () => void }) {
  const blank = {
    name: "",
    logo_url: "",
    description: "",
    feature_1: "",
    feature_2: "",
    feature_3: "",
    referral_url: "",
    referral_code: "",
    enabled: true,
    sort_order: 0,
  };
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const edit = (broker: Broker) => {
    setEditingId(broker.id);
    setForm({
      name: broker.name,
      logo_url: broker.logo_url ?? "",
      description: broker.description,
      feature_1: broker.feature_1 ?? "",
      feature_2: broker.feature_2 ?? "",
      feature_3: broker.feature_3 ?? "",
      referral_url: broker.referral_url,
      referral_code: broker.referral_code ?? "",
      enabled: broker.enabled,
      sort_order: broker.sort_order ?? 0,
    });
  };
  const reset = () => {
    setEditingId(null);
    setForm(blank);
    setError(null);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await apiFetch("/api/admin-settings?brokers-admin=1", {
      method: editingId ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...form, id: editingId, sort_order: Number(form.sort_order) || 0 }),
    });
    if (!res.ok) setError(await res.text());
    else {
      reset();
      await onChange();
    }
    setBusy(false);
  };
  const remove = async (id: string) => {
    if (!confirmContinue()) return;
    const res = await apiFetch("/api/admin-settings?brokers-admin=1", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) setError(await res.text());
    else await onChange();
  };
  return (
    <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
      <section className="glass h-fit rounded-xl p-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
            Broker referrals
          </p>
          <h2 className="mt-1 font-semibold">{editingId ? "Edit broker" : "Add broker"}</h2>
        </div>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="Broker name"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            required
          />
          <input
            value={form.logo_url}
            onChange={(e) => update("logo_url", e.target.value)}
            placeholder="Logo URL (optional)"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
          <textarea
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="Short description"
            rows={3}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            required
          />
          <input
            value={form.referral_url}
            onChange={(e) => update("referral_url", e.target.value)}
            placeholder="Referral URL"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            required
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={form.referral_code}
              onChange={(e) => update("referral_code", e.target.value)}
              placeholder="Partner code"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
            <input
              type="number"
              value={form.sort_order}
              onChange={(e) => update("sort_order", Number(e.target.value))}
              placeholder="Sort order"
              className="rounded-md border bg-background px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => update("enabled", e.target.checked)}
            />{" "}
            Enabled
          </label>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              disabled={busy}
              className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
            >
              {busy ? "Saving..." : editingId ? "Save broker" : "Add broker"}
            </button>
            {editingId && (
              <button type="button" onClick={reset} className="rounded-md border px-3 py-2 text-xs">
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold">Recommended Brokers</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            These power the public recommended broker popup. Users can dismiss it without blocking
            scanner access.
          </p>
        </div>
        {brokers.length === 0 ? (
          <div className="glass rounded-xl p-8 text-sm text-muted-foreground">
            No brokers configured yet. Add Weltrade and XM here or run the repair SQL seed.
          </div>
        ) : (
          brokers.map((broker) => (
            <article key={broker.id} className="glass rounded-xl p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{broker.name}</h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] ${broker.enabled ? "text-bull border-bull/40" : "text-muted-foreground"}`}
                    >
                      {broker.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{broker.description}</p>
                  <p className="mt-2 font-mono text-xs text-primary">
                    {broker.referral_code || "No code"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => edit(broker)}
                    className="rounded-md border px-2.5 py-1.5 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => void remove(broker.id)}
                    className="rounded-md border border-destructive/40 px-2.5 py-1.5 text-xs text-destructive"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function IntegrationVerificationView() {
  const [items, setItems] = useState<Array<{ name: string; configured: boolean; detail?: string }>>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const response = await apiFetch("/api/admin-settings?integrations=1");
    if (response.ok) setItems((await response.json()).integrations ?? []);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Integration verification</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Configuration checks only. Values and credentials are never exposed in the dashboard.
          </p>
        </div>
        <button onClick={() => void load()} className="rounded-md border px-3 py-2 text-xs">
          Run checks
        </button>
      </div>
      {loading ? (
        <div className="glass rounded-xl p-6 text-sm text-muted-foreground">
          Checking configured services...
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <div key={item.name} className="glass rounded-xl p-4">
              <p className="text-sm font-semibold">{item.name}</p>
              <p
                className={`mt-2 text-xs font-medium ${item.configured ? "text-bull" : "text-warn"}`}
              >
                {item.configured ? "Configured" : "Needs configuration"}
              </p>
              {item.detail && <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BillingAnalyticsView({ data }: { data: BillingAnalytics | null }) {
  if (!data)
    return (
      <div className="glass rounded-xl p-6 text-sm text-muted-foreground">
        Loading billing analytics...
      </div>
    );
  const { summary, payments } = data;
  const cards = [
    { label: "Active subscribers", value: summary.activeSubscribers },
    { label: "Cancellation queue", value: summary.cancelledAtPeriodEnd },
    {
      label: "Monthly recurring revenue",
      value: `$${summary.monthlyRecurringRevenueUsd.toFixed(2)}`,
    },
    { label: "Total revenue", value: `$${summary.totalRevenueUsd.toFixed(2)}` },
    { label: "Successful payments", value: summary.paymentCount },
    { label: "Pro", value: summary.proSubscribers },
    { label: "Elite", value: summary.eliteSubscribers },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">Subscription analytics</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Live totals from verified Paystack payments and active subscription records.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="glass rounded-xl p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-2 text-2xl font-black">{card.value}</p>
          </div>
        ))}
      </div>
      <div className="glass overflow-hidden rounded-xl">
        <div className="border-b px-5 py-4">
          <h3 className="font-semibold">Recent payment history</h3>
        </div>
        {payments.length === 0 ? (
          <p className="px-5 py-8 text-sm text-muted-foreground">
            No Paystack payments have been recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-elevated text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Plan</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Reference</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-t">
                    <td className="p-3 text-xs text-muted-foreground">
                      {new Date(payment.verified_at ?? payment.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-3">{payment.email}</td>
                    <td className="p-3 capitalize">{payment.product_code}</td>
                    <td className="p-3">${Number(payment.amount_usd).toFixed(2)}</td>
                    <td className="p-3 capitalize">{payment.status}</td>
                    <td className="p-3 font-mono text-[10px] text-muted-foreground">
                      {payment.provider_reference ?? "-"}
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

function AiUsageView({
  logs,
  error,
  onRefresh,
}: {
  logs: AiUsageEntry[];
  error: string;
  onRefresh: () => void;
}) {
  const totals = logs.reduce(
    (result, log) => ({
      requests: result.requests + 1,
      tokens: result.tokens + Number(log.input_tokens ?? 0) + Number(log.output_tokens ?? 0),
      cost: result.cost + Number(log.estimated_cost ?? 0),
    }),
    { requests: 0, tokens: 0, cost: 0 },
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">AI usage</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Latest recorded model requests and their token/cost estimates.
          </p>
        </div>
        <button type="button" onClick={onRefresh} className="rounded-md border px-3 py-2 text-xs">
          Refresh
        </button>
      </div>
      <div className="rounded-xl border border-border/70 bg-muted/40 p-4 text-sm text-muted-foreground">
        This panel reports requests recorded by Coyn Booster. It does not show Replit account
        credits or billing balances; those require a separate supported Replit usage integration.
      </div>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/50 p-4 text-sm text-destructive"
        >
          Usage data could not be loaded: {error}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <UsageMetric label="Requests shown" value={totals.requests} />
        <UsageMetric label="Tokens shown" value={totals.tokens.toLocaleString()} />
        <UsageMetric label="Estimated cost shown" value={`$${totals.cost.toFixed(4)}`} />
      </div>
      <div className="overflow-hidden rounded-xl border border-border/70">
        <div className="border-b px-4 py-3 font-semibold">Recent requests (up to 40)</div>
        {logs.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No AI request records are available.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3">Time</th>
                  <th className="p-3">Provider / model</th>
                  <th className="p-3">Purpose</th>
                  <th className="p-3">Tokens</th>
                  <th className="p-3">Est. cost</th>
                  <th className="p-3">Result</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-t">
                    <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="p-3">
                      <div>{log.provider}</div>
                      <div className="text-xs text-muted-foreground">{log.model}</div>
                    </td>
                    <td className="p-3">{log.purpose ?? "—"}</td>
                    <td className="p-3">
                      {(
                        Number(log.input_tokens ?? 0) + Number(log.output_tokens ?? 0)
                      ).toLocaleString()}
                    </td>
                    <td className="p-3">${Number(log.estimated_cost ?? 0).toFixed(4)}</td>
                    <td className="p-3">{log.success ? "Success" : "Failed"}</td>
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

function UsageMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-4">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold">{value}</p>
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
  onUserPatch: (
    id: string,
    patch: {
      roleAction?: "grant_admin" | "revoke_admin";
      convertToPlan?: "free_trial" | "pro" | "elite";
      grantAccessHours?: number;
    },
  ) => void;
  title: string;
  emptyText: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">
            {title} <span className="text-muted-foreground font-normal">· {users.length}</span>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Suspend access to preserve accounts and history. Public free trials are paused; admins
            can grant temporary access.
          </p>
        </div>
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
                  <th className="p-3">Plan</th>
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
                    </td>
                    <td className="p-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="p-3 text-xs">
                      {u.roles.length ? (
                        u.roles.map((r) => (
                          <span
                            key={r}
                            className="mr-1 rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase"
                          >
                            {r}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted-foreground">user</span>
                      )}
                    </td>
                    <td className="p-3 text-xs capitalize">
                      {u.plan_code && u.plan_code !== "free_trial" ? u.plan_code : "Free access"} ·{" "}
                      {u.subscription_status ?? "none"}
                      {u.manual_access_until && (
                        <div className="mt-1 text-[10px] text-muted-foreground">
                          {new Date(u.manual_access_until).getTime() > Date.now()
                            ? "Temporary access until"
                            : "Temporary access expired"}{" "}
                          {new Date(u.manual_access_until).toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {u.status !== "approved" && (
                          <button
                            onClick={() => onStatus(u.id, "approved")}
                            className="rounded-md border border-bull/50 bg-bull/10 px-2.5 py-1 text-[11px] text-bull hover:bg-bull/20"
                          >
                            Approve
                          </button>
                        )}
                        {u.status === "pending" && (
                          <button
                            onClick={() => onStatus(u.id, "rejected")}
                            className="rounded-md border border-destructive/50 px-2.5 py-1 text-[11px] text-destructive hover:bg-destructive/10"
                          >
                            Reject
                          </button>
                        )}
                        {u.status === "approved" && (
                          <button
                            onClick={() => onStatus(u.id, "suspended")}
                            className="rounded-md border px-2.5 py-1 text-[11px] hover:bg-accent"
                          >
                            Suspend
                          </button>
                        )}
                        {u.status === "suspended" && (
                          <button
                            onClick={() => onStatus(u.id, "approved")}
                            className="rounded-md border border-primary/50 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10"
                          >
                            Reactivate
                          </button>
                        )}
                        {u.roles.includes("admin") ? (
                          <button
                            onClick={() => onUserPatch(u.id, { roleAction: "revoke_admin" })}
                            className="rounded-md border px-2.5 py-1 text-[11px] hover:bg-accent"
                          >
                            Remove admin
                          </button>
                        ) : (
                          <button
                            onClick={() => onUserPatch(u.id, { roleAction: "grant_admin" })}
                            className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10"
                          >
                            Make admin
                          </button>
                        )}
                        {u.plan_code !== "pro" && (
                          <button
                            onClick={() => onUserPatch(u.id, { convertToPlan: "pro" })}
                            className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10"
                          >
                            Upgrade to Pro
                          </button>
                        )}
                        {u.plan_code !== "elite" && (
                          <button
                            onClick={() => onUserPatch(u.id, { convertToPlan: "elite" })}
                            className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10"
                          >
                            Upgrade to Elite
                          </button>
                        )}
                        <GrantAccessControl
                          disabled={u.status !== "approved"}
                          onGrant={(hours) => onUserPatch(u.id, { grantAccessHours: hours })}
                        />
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

function GrantAccessControl({
  disabled,
  onGrant,
}: {
  disabled: boolean;
  onGrant: (hours: number) => void;
}) {
  const [hours, setHours] = useState(24);
  return (
    <div className="flex items-center gap-1">
      <select
        aria-label="Temporary access duration"
        value={hours}
        onChange={(event) => setHours(Number(event.target.value))}
        disabled={disabled}
        className="rounded-md border bg-background px-2 py-1 text-[11px] disabled:opacity-50"
      >
        <option value={1}>1 hour</option>
        <option value={24}>1 day</option>
        <option value={168}>7 days</option>
        <option value={720}>30 days</option>
      </select>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onGrant(hours)}
        className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10 disabled:opacity-50"
      >
        Grant access
      </button>
    </div>
  );
}

type TrialSettings = {
  maintenance_mode?: boolean;
  publish_mode?: boolean;
  maintenance_access_mode?: "everyone" | "paid" | "trial" | "admins";
  trial_enabled: boolean;
  trial_days: number;
  trial_scan_limit_daily: number | null;
  trial_scan_limit_total: number | null;
  trial_picture_limit_daily: number | null;
  reentry_access_trial?: boolean;
  reentry_access_pro?: boolean;
  reentry_access_elite?: boolean;
  reentry_access_admin?: boolean;
  mentor_note_access_trial?: boolean;
  mentor_note_access_pro?: boolean;
  mentor_note_access_elite?: boolean;
  mentor_note_access_admin?: boolean;
  setup_required?: boolean;
};

function TrialSettingsView() {
  const [settings, setSettings] = useState<TrialSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const auth = await authHeaders();
      const res = await fetch("/api/admin-settings", { headers: auth });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setSettings(data.settings);
    } catch (loadError) {
      setError((loadError as Error).message || "Unable to load trial settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (patch: Partial<TrialSettings>) => {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const auth = await authHeaders();
      const res = await fetch("/api/admin-settings", {
        method: "PATCH",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setSettings(data.settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (saveError) {
      setError((saveError as Error).message || "Unable to save trial settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="glass rounded-xl p-6 max-w-2xl text-sm text-muted-foreground">
        Loading trial settings…
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="glass rounded-xl p-6 max-w-2xl text-sm text-destructive">
        {error ?? "Trial settings could not be loaded."}
      </div>
    );
  }

  return (
    <div className="glass rounded-xl p-6 max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold mb-1">Free Trial Settings</h2>
        <p className="text-sm text-muted-foreground">
          Controls the trial every new registered user gets automatically. Changes apply immediately
          to everyone still inside their trial window — no code change or redeploy needed.
        </p>
      </div>

      {settings.setup_required && (
        <div className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          Supabase setup is incomplete: the <code>app_settings</code> table is missing. The scanner
          uses safe defaults, but saving trial settings needs the database migration applied.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <ModeToggle
          label="Maintenance Mode"
          note="Show a professional maintenance page to users while admins keep Control access."
          enabled={settings.maintenance_mode === true}
          onToggle={() => save({ maintenance_mode: !(settings.maintenance_mode === true) })}
        />
        <ModeToggle
          label="Publish Mode"
          note="When off, public access is paused until you are ready to launch."
          enabled={settings.publish_mode !== false}
          onToggle={() => save({ publish_mode: !(settings.publish_mode !== false) })}
        />
      </div>
      <div className="rounded-lg border p-4">
        <label className="text-sm font-semibold">Maintenance access</label>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose who can still use the site while Maintenance Mode is on.
        </p>
        <select
          value={settings.maintenance_access_mode ?? "admins"}
          onChange={(event) =>
            save({
              maintenance_access_mode: event.target
                .value as TrialSettings["maintenance_access_mode"],
            })
          }
          className="mt-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
        >
          <option value="everyone">Everyone</option>
          <option value="paid">Paid Members Only</option>
          <option value="trial">Trial Users Only</option>
          <option value="admins">Admins Only</option>
        </select>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-4">
        <div>
          <div className="font-medium text-sm">Free trial enabled</div>
          <div className="text-xs text-muted-foreground">
            Turn off to require payment immediately for all new sign-ups.
          </div>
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
          onSave={(v) => {
            if (v !== null) save({ trial_days: v });
          }}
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
          label="Maximum picture uploads per day"
          value={settings.trial_picture_limit_daily}
          onSave={(v) => save({ trial_picture_limit_daily: v })}
          min={1}
          max={50}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border p-4">
          <h3 className="text-sm font-semibold">Re-entry Scanner access</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose which plan types can see and use the Break-even + Re-entry Scanner.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {(
              [
                ["Trial", "reentry_access_trial"],
                ["Pro", "reentry_access_pro"],
                ["Elite", "reentry_access_elite"],
                ["Admins", "reentry_access_admin"],
              ] as const
            ).map(([label, key]) => (
              <button
                key={key}
                onClick={() =>
                  save({
                    [key]: !(
                      settings[key] ??
                      (key === "reentry_access_elite" || key === "reentry_access_admin")
                    ),
                  } as Partial<TrialSettings>)
                }
                className={`rounded-md border px-3 py-2 text-left ${(settings[key] ?? (key === "reentry_access_elite" || key === "reentry_access_admin")) ? "border-primary/50 bg-primary/10 text-primary" : "text-muted-foreground"}`}
              >
                {label}:{" "}
                {(settings[key] ??
                (key === "reentry_access_elite" || key === "reentry_access_admin"))
                  ? "On"
                  : "Off"}
              </button>
            ))}
          </div>
        </section>
        <section className="rounded-lg border p-4">
          <h3 className="text-sm font-semibold">Optional note access</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose who can see the Optional note / mentor context box under the scanner.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            {(
              [
                ["Trial", "mentor_note_access_trial"],
                ["Pro", "mentor_note_access_pro"],
                ["Elite", "mentor_note_access_elite"],
                ["Admins", "mentor_note_access_admin"],
              ] as const
            ).map(([label, key]) => (
              <button
                key={key}
                onClick={() => save({ [key]: !(settings[key] ?? true) } as Partial<TrialSettings>)}
                className={`rounded-md border px-3 py-2 text-left ${(settings[key] ?? true) ? "border-primary/50 bg-primary/10 text-primary" : "text-muted-foreground"}`}
              >
                {label}: {(settings[key] ?? true) ? "On" : "Off"}
              </button>
            ))}
          </div>
        </section>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Trial settings apply platform-wide. Scans per day limits successful analyses; picture
        uploads per day limits how many chart images trial users can analyze each day.{" "}
        {saved && <span className="text-bull">Saved.</span>}
      </p>
    </div>
  );
}

function ModeToggle({
  label,
  note,
  enabled,
  onToggle,
}: {
  label: string;
  note: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border p-4">
      <div>
        <div className="font-medium text-sm">{label}</div>
        <div className="text-xs text-muted-foreground">{note}</div>
      </div>
      <button
        onClick={onToggle}
        className={`rounded-md px-4 py-2 text-xs font-semibold ${enabled ? "bg-primary/20 text-primary border border-primary/50" : "bg-muted text-muted-foreground border"}`}
      >
        {enabled ? "On" : "Off"}
      </button>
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
          onClick={() =>
            onSave(local.trim() === "" ? null : Math.max(min, Math.min(max, Number(local))))
          }
          className="rounded-md border border-primary/40 px-2.5 py-1.5 text-xs text-primary hover:bg-primary/10"
        >
          Save
        </button>
      </div>
    </div>
  );
}

function GiftScansControl({
  userId,
  onGift,
}: {
  userId: string;
  onGift: (amount: number) => void;
}) {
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

function ReduceScansControl({
  userId,
  onReduce,
}: {
  userId: string;
  onReduce: (amount: number) => void;
}) {
  const [value, setValue] = useState("1");
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min={1}
        max={1000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Reduce scans for user ${userId}`}
        className="w-14 rounded-md border bg-background px-1.5 py-1 text-[11px]"
      />
      <button
        onClick={() => {
          const amount = Math.floor(Number(value));
          if (Number.isFinite(amount) && amount > 0) onReduce(amount);
        }}
        className="rounded-md border border-warn/40 px-2.5 py-1 text-[11px] text-warn hover:bg-warn/10"
      >
        Reduce scans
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
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${map[status]}`}
    >
      {status}
    </span>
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
  strategies,
  docsByStrategy,
  expandedId,
  setExpandedId,
  loadStrategies,
  loadDocs,
}: {
  strategies: Strategy[];
  docsByStrategy: Record<string, Doc[]>;
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
  loadStrategies: () => void;
  loadDocs: (id: string) => void;
}) {
  const [builtin, setBuiltin] = useState<Array<{ name: string; source: string; chars: number }>>(
    [],
  );
  const [intakes, setIntakes] = useState<StrategyIntake[]>([]);
  const loadIntakes = useCallback(async () => {
    const res = await apiFetch("/api/documents?intakes=1");
    if (res.ok) {
      const data = await res.json();
      setIntakes(data.intakes ?? []);
    }
  }, []);
  useEffect(() => {
    (async () => {
      const res = await apiFetch("/api/strategy-library");
      if (res.ok) {
        const d = await res.json();
        setBuiltin(d.builtin ?? []);
      }
      await loadIntakes();
    })();
  }, [loadIntakes]);

  return (
    <div className="space-y-6">
      {/* Built-in vault — always available to the AI */}
      <div className="glass rounded-xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
          <h2 className="font-semibold">Built-in Knowledge Vault</h2>
            <p className="text-xs text-muted-foreground">
              {builtin.length} extracted strategy documents bundled with the AI. Always active and
              available on every scan.
            </p>
          </div>
          <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
            {builtin.length} ACTIVE
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {builtin.map((b) => (
            <div
              key={b.source}
              className="flex items-center gap-2 rounded-lg border bg-background/50 px-3 py-2"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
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
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium">{b.name}</div>
                <div className="mono text-[10px] text-muted-foreground">
                  {(b.chars / 1000).toFixed(1)}k chars
                </div>
              </div>
              <span
                className="h-2 w-2 rounded-full bg-bull shadow-[0_0_6px_rgb(0,200,120)]"
                aria-label="active"
              />
            </div>
          ))}
          {builtin.length === 0 && (
            <p className="text-xs text-muted-foreground">Loading bundled strategies…</p>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <StrategyIntakePanel
          intakes={intakes}
          onChange={() => {
            void loadIntakes();
            loadStrategies();
          }}
        />
        <div className="space-y-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Custom strategies
          </div>
          {strategies.length === 0 && (
            <div className="glass rounded-xl p-8 text-center text-sm text-muted-foreground">
              No custom strategies yet. The built-in vault above is already powering every scan.
              Upload a strategy PDF for AI extraction and review it before approving it into the
              library.
            </div>
          )}
          <AnimatePresence>
            {strategies.map((s) => (
              <motion.div
                key={s.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="glass overflow-hidden rounded-xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {s.short_code && (
                        <span className="rounded-md border border-primary/40 bg-primary/10 px-1.5 py-0.5 mono text-[10px] font-bold text-primary">
                          {s.short_code}
                        </span>
                      )}
                      <h3 className="truncate font-semibold">{s.name}</h3>
                      {s.category && (
                        <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] uppercase tracking-wider">
                          {s.category}
                        </span>
                      )}
                      <span className="text-[10px] text-muted-foreground">
                        Weight {s.weight ?? 1}
                      </span>
                    </div>
                    {s.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {s.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={s.enabled}
                        onChange={async (e) => {
                          await apiFetch("/api/strategies", {
                            method: "PATCH",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ id: s.id, enabled: e.target.checked }),
                          });
                          loadStrategies();
                        }}
                      />
                      <span className={s.enabled ? "text-bull" : "text-muted-foreground"}>
                        {s.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </label>
                    <button
                      onClick={async () => {
                        if (expandedId !== s.id) await loadDocs(s.id);
                        setExpandedId(expandedId === s.id ? null : s.id);
                      }}
                      className="rounded-md border px-3 py-1 text-xs hover:bg-accent"
                    >
                      {expandedId === s.id ? "Close" : "Manage docs"}
                    </button>
                    <button
                      onClick={async () => {
                        if (!confirmContinue()) return;
                        await apiFetch("/api/strategies", {
                          method: "DELETE",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ id: s.id }),
                        });
                        loadStrategies();
                      }}
                      className="rounded-md border border-destructive/50 px-3 py-1 text-xs text-destructive hover:bg-destructive/10"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {expandedId === s.id && (
                  <DocsPanel
                    strategyId={s.id}
                    docs={docsByStrategy[s.id] ?? []}
                    onChange={() => loadDocs(s.id)}
                  />
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function StrategyIntakePanel({
  intakes,
  onChange,
}: {
  intakes: StrategyIntake[];
  onChange: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [weight, setWeight] = useState(1);
  const pending = intakes.filter((intake) => intake.status === "pending");

  const upload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) {
      setError("Choose a strategy PDF first.");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("intake", "true");
      const response = await apiFetch("/api/documents", { method: "POST", body: form });
      if (!response.ok) throw new Error(await response.text());
      setFile(null);
      setStatus("Strategy extracted. Review it below, then approve it into the library.");
      onChange();
    } catch (uploadError) {
      setError((uploadError as Error).message || "Unable to extract this strategy.");
    } finally {
      setBusy(false);
    }
  };

  const review = async (intake: StrategyIntake, action: "approve" | "reject") => {
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      if (!confirmContinue()) return;
      const response =
        action === "approve"
          ? await apiFetch("/api/documents", {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                id: intake.id,
                action: "approve_intake",
                name,
                category,
                description,
                weight,
              }),
            })
          : await apiFetch("/api/documents", {
              method: "DELETE",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ id: intake.id, action: "reject_intake" }),
            });
      if (!response.ok) throw new Error(await response.text());
      setEditing(null);
      setStatus(
        action === "approve"
          ? "Strategy approved and added to the scanner library."
          : "Strategy intake rejected and deleted.",
      );
      onChange();
    } catch (reviewError) {
      setError((reviewError as Error).message || "Unable to update strategy intake.");
    } finally {
      setBusy(false);
    }
  };

  const openReview = (intake: StrategyIntake) => {
    setEditing(intake.id);
    setName(intake.extraction_json.name || intake.title);
    setCategory(intake.extraction_json.category || "");
    setDescription(intake.extraction_json.description || "");
    setWeight(1);
  };

  return (
    <section className="glass sticky top-24 h-fit space-y-4 rounded-xl p-5">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
          Reviewed ingestion
        </p>
        <h2 className="mt-1 font-semibold">Upload strategy PDF</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Coyn Booster AI extracts the complete document and its trading concepts. Nothing reaches the
          scanner until you approve it.
        </p>
      </div>
      <form onSubmit={upload} className="space-y-3">
        <input
          type="file"
          accept="application/pdf,.pdf"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="w-full rounded-md border bg-background px-3 py-2 text-xs"
          disabled={busy}
        />
        <button
          disabled={busy || !file}
          className="glow-primary w-full rounded-md bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Reading strategy…" : "Extract for review"}
        </button>
      </form>

      {error && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
      {status && (
        <p className="rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-xs text-primary">
          {status}
        </p>
      )}
      <div className="border-t pt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold">Pending review</h3>
          <span className="mono text-[10px] text-muted-foreground">{pending.length}</span>
        </div>
        <div className="mt-3 space-y-3">
          {pending.length === 0 && (
            <p className="text-xs text-muted-foreground">No extracted documents awaiting review.</p>
          )}
          {pending.map((intake) => (
            <div key={intake.id} className="rounded-lg border bg-background/60 p-3">
              <p className="truncate text-sm font-medium">
                {intake.extraction_json.name || intake.title}
              </p>
              <p className="mt-1 truncate text-[10px] text-muted-foreground">{intake.filename}</p>
              {editing === intake.id ? (
                <div className="mt-3 space-y-2">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    className="w-full rounded-md border bg-background px-2 py-1.5 text-xs"
                    placeholder="Strategy name"
                  />
                  <input
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="w-full rounded-md border bg-background px-2 py-1.5 text-xs"
                    placeholder="Category"
                  />
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={3}
                    className="w-full resize-none rounded-md border bg-background px-2 py-1.5 text-xs"
                    placeholder="Reviewed summary"
                  />
                  <label className="block text-[10px] text-muted-foreground">
                    Library weight {weight}
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={weight}
                      onChange={(event) => setWeight(Number(event.target.value))}
                      className="mt-1 w-full"
                    />
                  </label>
                  <ConceptList label="Indicators" items={intake.extraction_json.indicators} />
                  <ConceptList label="Entries" items={intake.extraction_json.entries} />
                  <ConceptList label="Exits" items={intake.extraction_json.exits} />
                  <ConceptList label="Confirmations" items={intake.extraction_json.confirmations} />
                  <ConceptList
                    label="Risk management"
                    items={intake.extraction_json.riskManagement}
                  />
                  <ConceptList
                    label="Market structure"
                    items={intake.extraction_json.marketStructure}
                  />
                  <ConceptList label="Psychology" items={intake.extraction_json.psychology} />
                  <ConceptList label="Timeframes" items={intake.extraction_json.timeframes} />
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void review(intake, "reject")}
                      disabled={busy}
                      className="rounded-md border border-destructive/50 px-2.5 py-1.5 text-xs text-destructive disabled:opacity-50"
                    >
                      Reject & delete
                    </button>
                    <button
                      type="button"
                      onClick={() => void review(intake, "approve")}
                      disabled={busy || !name.trim()}
                      className="ml-auto rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      Approve to library
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openReview(intake)}
                  className="mt-3 w-full rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
                >
                  Review extraction
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ConceptList({ label, items }: { label: string; items?: string[] }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{items.join(" · ")}</p>
    </div>
  );
}

function HistoryView({
  analyses,
  onSendSignal,
}: {
  analyses: Analysis[];
  onSendSignal: (id: string) => void;
}) {
  return (
    <div className="glass overflow-hidden rounded-xl">
      {analyses.length === 0 ? (
        <div className="p-8 text-center text-sm text-muted-foreground">No analyses yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-elevated text-left text-[10px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">Pair</th>
                <th className="p-3">Verdict</th>
                <th className="p-3">Confidence</th>
                <th className="p-3">Images</th>
                <th className="p-3 text-right">Signal</th>
              </tr>
            </thead>
            <tbody>
              {analyses.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="p-3 text-muted-foreground mono text-xs">
                    {new Date(a.created_at).toLocaleString()}
                  </td>
                  <td className="p-3 mono">{a.pair ?? "—"}</td>
                  <td className="p-3">{a.verdict}</td>
                  <td className="p-3">
                    {a.confidence} {a.confidence_score != null ? `(${a.confidence_score})` : ""}
                  </td>
                  <td className="p-3">{a.image_count}</td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => onSendSignal(a.id)}
                      className="rounded-md border border-primary/40 px-2.5 py-1 text-[11px] text-primary hover:bg-primary/10"
                    >
                      Publish Signal
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


function TestimonialsView({
  title,
  testimonials,
  pending,
  onDecide,
}: {
  title: string;
  testimonials: Testimonial[];
  pending?: boolean;
  onDecide?: (id: string, action: "approve" | "reject") => void;
}) {
  return (
    <div className="space-y-4">
      <h2 className="text-base font-semibold">
        {title} <span className="text-muted-foreground font-normal">· {testimonials.length}</span>
      </h2>
      <div className="grid gap-3 lg:grid-cols-2">
        {testimonials.length === 0 && (
          <div className="glass rounded-xl p-8 text-sm text-muted-foreground">
            Nothing here yet.
          </div>
        )}
        {testimonials.map((t) => (
          <div key={t.id} className="glass rounded-xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold">{t.display_name || "Anonymous"}</div>
                <div className="text-xs text-muted-foreground">
                  {t.plan_label} · {new Date(t.created_at).toLocaleString()}
                </div>
                {t.email && <div className="text-[11px] text-muted-foreground">{t.email}</div>}
              </div>
              <span className="rounded-full border px-2 py-0.5 text-[10px] uppercase text-muted-foreground">
                {t.status}
              </span>
            </div>
            {t.comment && <p className="mt-3 text-sm text-muted-foreground">{t.comment}</p>}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {(t.image_urls ?? []).slice(0, 4).map((src, i) => (
                <img
                  key={i}
                  src={src}
                  alt="testimonial"
                  className="h-20 w-full rounded-md border object-cover"
                />
              ))}
            </div>
            {pending && onDecide && (
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => onDecide(t.id, "reject")}
                  className="rounded-md border border-destructive/50 px-3 py-1 text-xs text-destructive hover:bg-destructive/10"
                >
                  Reject
                </button>
                <button
                  onClick={() => onDecide(t.id, "approve")}
                  className="rounded-md border border-primary/50 bg-primary/10 px-3 py-1 text-xs text-primary hover:bg-primary/20"
                >
                  Approve & Publish
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SignalsView({
  signals,
  stats,
  onStatus,
}: {
  signals: TelegramSignal[];
  stats: {
    total: number;
    winRate: number;
    avgConfidence: number;
    tp1: number;
    tp2: number;
    fullTargets: number;
    stopLosses: number;
  };
  onStatus: (id: string, status: string) => void;
}) {
  const statuses = [
    ["tp1_hit", "TP1 HIT"],
    ["tp2_hit", "TP2 HIT"],
    ["tp3_hit", "FULL TARGET"],
    ["sl_hit", "STOP LOSS"],
    ["still_running", "STILL RUNNING"],
    ["closed", "CLOSED"],
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Total", stats.total],
          ["Win Rate", `${stats.winRate}%`],
          ["Avg Confidence", `${stats.avgConfidence}%`],
          ["TP1", stats.tp1],
          ["TP2", stats.tp2],
          ["Stop Losses", stats.stopLosses],
        ].map(([k, v]) => (
          <div key={k} className="glass rounded-xl p-4">
            <div className="text-[10px] uppercase text-muted-foreground">{k}</div>
            <div className="text-2xl font-black">{v}</div>
          </div>
        ))}
      </div>
      <div className="glass overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-surface-elevated text-left text-[10px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="p-3">Signal</th>
              <th className="p-3">Confidence</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Update</th>
            </tr>
          </thead>
          <tbody>
            {signals.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="p-3">
                  <div className="font-medium">
                    {s.pair || "Unknown"} {s.order_type || ""}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.entry ? `Entry ${s.entry}` : ""} · SL {s.stop_loss || "—"} · TP1{" "}
                    {s.tp1 || "—"} · {new Date(s.published_at || s.created_at).toLocaleString()}
                  </div>
                </td>
                <td className="p-3">{s.confidence ?? "—"}%</td>
                <td className="p-3 text-xs uppercase">{(s.status || "").replaceAll("_", " ")}</td>
                <td className="p-3">
                  <div className="flex flex-wrap justify-end gap-1">
                    {statuses.map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => onStatus(s.id, id)}
                        className="rounded-md border px-2 py-1 text-[10px] hover:bg-accent"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {signals.length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No signals published yet.
          </div>
        )}
      </div>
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
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, category, description, short_code: shortCode, weight }),
        });
        setName("");
        setShortCode("");
        setCategory("");
        setDescription("");
        setWeight(1);
        setBusy(false);
        onCreated();
      }}
      className="glass sticky top-24 h-fit space-y-3 rounded-xl p-5"
    >
      <h2 className="font-semibold">New Strategy</h2>
      <div className="grid grid-cols-[1fr_90px] gap-2">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Eagle Way"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Code</label>
          <input
            value={shortCode}
            onChange={(e) => setShortCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="EW"
            className="w-full rounded-md border bg-background px-2 py-2 mono text-sm uppercase"
          />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Category</label>
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="e.g. Reversal, Scalping"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">
          Weight ({weight}) — how much this strategy counts toward the final signal
        </label>
        <input
          type="range"
          min={1}
          max={10}
          value={weight}
          onChange={(e) => setWeight(Number(e.target.value))}
          className="w-full"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-muted-foreground">Description</label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short summary; the AI reads this too."
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
      </div>
      <button
        disabled={busy}
        className="glow-primary w-full rounded-md bg-primary py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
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

function DocsPanel({
  strategyId,
  docs,
  onChange,
}: {
  strategyId: string;
  docs: Doc[];
  onChange: () => void;
}) {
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
    e.preventDefault();
    setError(null);
    setBusy(true);
    setDone(false);
    setPhaseIdx(0);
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
        if (!noteText.trim()) {
          setError("Note text required");
          setBusy(false);
          clearInterval(phaseTimer);
          return;
        }
        form.set("noteText", noteText);
      } else {
        if (!file) {
          setError("File required");
          setBusy(false);
          clearInterval(phaseTimer);
          return;
        }
        form.set("file", file);
      }
      const res = await apiFetch("/api/documents", { method: "POST", body: form });
      clearInterval(phaseTimer);
      if (!res.ok) {
        setError(await res.text());
      } else {
        setPhaseIdx(KB_PHASES.length - 1);
        setDone(true);
        setTitle("");
        setNoteText("");
        setFile(null);
        onChange();
        setTimeout(() => {
          setDone(false);
          setPhaseIdx(0);
        }, 2400);
      }
    } finally {
      setBusy(false);
    }
  };

  const reprocess = async (id: string) => {
    setReprocessId(id);
    setError(null);
    try {
      const res = await apiFetch("/api/documents", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) setError(await res.text());
      else onChange();
    } finally {
      setReprocessId(null);
    }
  };

  return (
    <div className="border-t bg-surface-elevated/40 p-4">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[160px_1fr_auto]">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="rounded-md border bg-background px-2 py-2 text-sm"
          disabled={busy}
        >
          {DOC_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (optional)"
          className="rounded-md border bg-background px-3 py-2 text-sm"
          disabled={busy}
        />
        <button
          disabled={busy}
          className="glow-primary rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {busy ? "Processing…" : "Analyze & Add to Knowledge Base"}
        </button>
        {kind === "note" ? (
          <textarea
            rows={3}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Paste rules, notes, or corrections here…"
            className="sm:col-span-3 w-full rounded-md border bg-background px-3 py-2 text-sm"
            disabled={busy}
          />
        ) : (
          <input
            type="file"
            accept={kind === "pdf" ? "application/pdf,.pdf" : "image/*,application/pdf"}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="sm:col-span-3 rounded-md border bg-background px-3 py-2 text-sm"
            disabled={busy}
          />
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
                      state === "done"
                        ? "text-bull"
                        : state === "active"
                          ? "text-foreground"
                          : "text-muted-foreground"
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
        {docs.length === 0 && (
          <p className="text-xs text-muted-foreground">No documents uploaded yet.</p>
        )}
        {docs.map((d) => {
          const canReprocess = d.kind !== "note";
          const chars = d.extracted_text?.length ?? 0;
          return (
            <div
              key={d.id}
              className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                    {d.kind}
                  </span>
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
                {d.extracted_text && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {d.extracted_text.slice(0, 200)}
                  </p>
                )}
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
                    if (!confirmContinue()) return;
                    await apiFetch("/api/documents", {
                      method: "DELETE",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ id: d.id }),
                    });
                    onChange();
                  }}
                  className="text-xs text-muted-foreground hover:text-destructive"
                >
                  Remove
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
