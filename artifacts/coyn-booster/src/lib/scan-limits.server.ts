// Server-side scan-limit enforcement.
//
// WHY THIS FILE EXISTS: /api/analyze previously authenticated the caller but
// never checked how many scans they were allowed to run. This file is the
// single source of truth for "is this user allowed to scan right now."
// Never trust the frontend for this — the frontend only reflects what this
// function returns.
//
// Trial length and scan caps are admin-configurable via `app_settings`
// (edited from the admin dashboard, /api/admin-settings.ts) — nothing here
// is hardcoded, so the project owner can change or disable the trial without
// a code change or redeploy.

export type ScanAllowance = {
  allowed: boolean;
  limit: number | null; // null = unlimited
  used: number;
  planCode: string;
  reason?: "TRIAL_ENDED" | "TRIAL_DISABLED" | "DAILY_LIMIT" | "TOTAL_LIMIT";
  trialDay?: number;
  trialDays?: number;
  bonusEntitlementId: string | null;
};

const PAID_DAILY_LIMIT_BY_PLAN: Record<string, number | null> = {
  pro: 20,
  elite: null, // unlimited
};

function startOfTodayUtcIso(): string {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return start.toISOString();
}

async function findUsableBonusPack(supabaseAdmin: any, userId: string) {
  const { data: packs } = await supabaseAdmin
    .from("scan_entitlements")
    .select("id, scans_total, scans_used, valid_until, active")
    .eq("user_id", userId)
    .eq("entitlement_type", "scan_pack")
    .eq("active", true)
    .order("created_at", { ascending: true });

  const now = Date.now();
  return (
    (packs ?? []) as Array<{
      id: string;
      scans_total: number | null;
      scans_used: number;
      valid_until: string | null;
    }>
  ).find((p) => {
    const notExpired = !p.valid_until || new Date(p.valid_until).getTime() > now;
    const hasBalance = p.scans_total == null || p.scans_used < p.scans_total;
    return notExpired && hasBalance;
  });
}

async function checkAgainstDailyLimit(
  supabaseAdmin: any,
  userId: string,
  planCode: string,
  dailyLimit: number | null,
): Promise<ScanAllowance> {
  if (dailyLimit == null)
    return { allowed: true, limit: null, used: 0, planCode, bonusEntitlementId: null };
  const { count } = await supabaseAdmin
    .from("analyses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startOfTodayUtcIso());
  const used = count ?? 0;
  if (used < dailyLimit)
    return { allowed: true, limit: dailyLimit, used, planCode, bonusEntitlementId: null };
  const pack = await findUsableBonusPack(supabaseAdmin, userId);
  if (pack)
    return { allowed: true, limit: dailyLimit, used, planCode, bonusEntitlementId: pack.id };
  return {
    allowed: false,
    limit: dailyLimit,
    used,
    planCode,
    reason: "DAILY_LIMIT",
    bonusEntitlementId: null,
  };
}

export async function checkAndConsumeScanAllowance(
  userId: string,
  _opts: { reserve: boolean } = { reserve: false },
): Promise<ScanAllowance> {
  const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  const supabaseAdmin = _saRaw as any;

  // 1. Admins and super admins are never limited.
  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  const isAdmin = ((roles ?? []) as Array<{ role: string }>).some(
    (r) => r.role === "admin" || r.role === "super_admin",
  );
  if (isAdmin) {
    return { allowed: true, limit: null, used: 0, planCode: "admin", bonusEntitlementId: null };
  }

  // 2. Load the profile for plan and any time-limited admin access grant.
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select(
      "plan_code, subscription_status, subscription_expires_at, has_unlimited_scans, trial_started_at, trial_ends_at, manual_access_until",
    )
    .eq("id", userId)
    .maybeSingle();

  const planCode = (profile?.plan_code as string | undefined) ?? "free_trial";
  const manualAccessUntil = profile?.manual_access_until
    ? new Date(profile.manual_access_until as string).getTime()
    : 0;
  const manualAccessActive = manualAccessUntil > Date.now();
  const subscriptionExpiresAt = profile?.subscription_expires_at
    ? new Date(profile.subscription_expires_at).getTime()
    : 0;
  const subscriptionActive =
    (profile?.subscription_status === "active" ||
      profile?.subscription_status === "cancel_at_period_end") &&
    subscriptionExpiresAt > Date.now();

  if (profile?.has_unlimited_scans) {
    return { allowed: true, limit: null, used: 0, planCode, bonusEntitlementId: null };
  }
  if (planCode === "elite" && subscriptionActive) {
    return { allowed: true, limit: null, used: 0, planCode, bonusEntitlementId: null };
  }
  if (planCode === "pro" && subscriptionActive) {
    return checkAgainstDailyLimit(
      supabaseAdmin,
      userId,
      planCode,
      PAID_DAILY_LIMIT_BY_PLAN.pro ?? null,
    );
  }

  // 3. Anyone else is on the free trial. Load admin-configurable settings.
  const { data: settings } = await supabaseAdmin
    .from("app_settings")
    .select(
      "trial_enabled, trial_days, trial_scan_limit_daily, trial_scan_limit_total, trial_picture_limit_daily",
    )
    .eq("id", "default")
    .maybeSingle();

  if (settings?.trial_enabled !== true && !manualAccessActive) {
    return {
      allowed: false,
      limit: 0,
      used: 0,
      planCode: "free_trial",
      reason: "TRIAL_DISABLED",
      bonusEntitlementId: null,
    };
  }

  const trialDays = settings?.trial_days ?? 3;
  const trialEndsAt = profile?.trial_ends_at ? new Date(profile.trial_ends_at as string) : null;
  const trialStartedAt = profile?.trial_started_at
    ? new Date(profile.trial_started_at as string)
    : null;

  if (!manualAccessActive && trialEndsAt && Date.now() > trialEndsAt.getTime()) {
    const pack = await findUsableBonusPack(supabaseAdmin, userId);
    if (pack) {
      return {
        allowed: true,
        limit: null,
        used: 0,
        planCode: "free_trial",
        bonusEntitlementId: pack.id,
      };
    }
    return {
      allowed: false,
      limit: 0,
      used: 0,
      planCode: "free_trial",
      reason: "TRIAL_ENDED",
      trialDays,
      bonusEntitlementId: null,
    };
  }

  const trialDay = trialStartedAt
    ? Math.min(
        trialDays,
        Math.floor((Date.now() - trialStartedAt.getTime()) / (24 * 60 * 60 * 1000)) + 1,
      )
    : 1;

  const dailyLimit = settings?.trial_scan_limit_daily ?? 5;
  const totalLimit = settings?.trial_scan_limit_total ?? null;

  const { count: todayCount } = await supabaseAdmin
    .from("analyses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startOfTodayUtcIso());
  const used = todayCount ?? 0;

  if (totalLimit != null) {
    const { count: totalCount } = await supabaseAdmin
      .from("analyses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", (trialStartedAt ?? new Date(0)).toISOString());
    if ((totalCount ?? 0) >= totalLimit) {
      const pack = await findUsableBonusPack(supabaseAdmin, userId);
      if (pack)
        return {
          allowed: true,
          limit: dailyLimit,
          used,
          planCode: "free_trial",
          trialDay,
          trialDays,
          bonusEntitlementId: pack.id,
        };
      return {
        allowed: false,
        limit: totalLimit,
        used: totalCount ?? 0,
        planCode: "free_trial",
        reason: "TOTAL_LIMIT",
        trialDay,
        trialDays,
        bonusEntitlementId: null,
      };
    }
  }

  if (dailyLimit == null || used < dailyLimit) {
    return {
      allowed: true,
      limit: dailyLimit,
      used,
      planCode: "free_trial",
      trialDay,
      trialDays,
      bonusEntitlementId: null,
    };
  }

  const pack = await findUsableBonusPack(supabaseAdmin, userId);
  if (pack) {
    return {
      allowed: true,
      limit: dailyLimit,
      used,
      planCode: "free_trial",
      trialDay,
      trialDays,
      bonusEntitlementId: pack.id,
    };
  }
  return {
    allowed: false,
    limit: dailyLimit,
    used,
    planCode: "free_trial",
    reason: "DAILY_LIMIT",
    trialDay,
    trialDays,
    bonusEntitlementId: null,
  };
}

/** Call once, only after a genuine new analysis was produced and stored
 *  (never for a cached/reused result), when checkAndConsumeScanAllowance
 *  returned a non-null bonusEntitlementId. */
export async function commitBonusScanUsage(bonusEntitlementId: string): Promise<void> {
  const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  const supabaseAdmin = _saRaw as any;
  const { data: pack } = await supabaseAdmin
    .from("scan_entitlements")
    .select("scans_used")
    .eq("id", bonusEntitlementId)
    .maybeSingle();
  const nextUsed = ((pack?.scans_used as number | undefined) ?? 0) + 1;
  await supabaseAdmin
    .from("scan_entitlements")
    .update({ scans_used: nextUsed })
    .eq("id", bonusEntitlementId);
}

/** Logs (never blocks on its own) a device fingerprint against a user, and
 *  flags a security_event if the same fingerprint is already tied to a
 *  different account — a signal for admin review, per the "flag, don't
 *  silently block a legitimate user" abuse-prevention rule. */
export async function recordDeviceSignal(
  userId: string,
  fingerprintHash: string,
  ip: string | null,
  userAgent: string | null,
): Promise<void> {
  if (!fingerprintHash) return;
  const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  const supabaseAdmin = _saRaw as any;

  await supabaseAdmin.from("user_device_signals").upsert(
    {
      user_id: userId,
      fingerprint_hash: fingerprintHash,
      ip_address: ip,
      user_agent: userAgent,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "user_id,fingerprint_hash" },
  );

  const { data: others } = await supabaseAdmin
    .from("user_device_signals")
    .select("user_id")
    .eq("fingerprint_hash", fingerprintHash)
    .neq("user_id", userId);

  const otherUserIds = Array.from(
    new Set(((others ?? []) as Array<{ user_id: string }>).map((o) => o.user_id)),
  );
  if (otherUserIds.length === 0) return;

  await supabaseAdmin.from("security_events").insert({
    event_type: "shared_device_multiple_accounts",
    user_id: userId,
    metadata: { fingerprint_hash: fingerprintHash, other_user_ids: otherUserIds },
  });
}
