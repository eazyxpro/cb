// Shared by paystack-callback.ts (user's browser redirect — fast UX
// feedback) and paystack-webhook.ts (Paystack's server-to-server call — the
// actual source of truth). Both can fire for the same payment; this is
// written to be safe if called twice for the same reference.

export async function activateSubscriptionFromReference(
  reference: string,
): Promise<{ ok: boolean; message: string }> {
  const { verifyTransaction, PLAN_PRICES_USD } = await import("@/lib/paystack.server");
  const { supabaseAdmin: _saRaw } = await import("@/integrations/supabase/client.server");
  const supabaseAdmin = _saRaw as any;

  const verified = await verifyTransaction(reference);
  if (!verified.status || !verified.data || verified.data.status !== "success") {
    return { ok: false, message: verified.message || "Payment not successful" };
  }

  const data = verified.data;
  const metadata = data.metadata ?? {};
  const userId = metadata.user_id as string | undefined;
  const plan = metadata.plan as "scan_pack" | "signals" | "pro" | "elite" | undefined;
  if (!userId || (plan !== "scan_pack" && plan !== "signals" && plan !== "pro" && plan !== "elite")) {
    return { ok: false, message: "Payment verified but missing user/plan metadata" };
  }

  // Idempotency: payments.provider_reference is UNIQUE. If this reference
  // was already recorded (callback ran, then webhook ran, or vice versa),
  // don't double-activate or double-count revenue.
  const { data: existing } = await supabaseAdmin
    .from("payments")
    .select("id, status")
    .eq("provider_reference", reference)
    .maybeSingle();

  if (existing && existing.status === "success") {
    return { ok: true, message: "Already processed" };
  }

  const amountUsd = PLAN_PRICES_USD[plan];
  const amountZar = data.currency === "ZAR" ? data.amount / 100 : null;

  if (existing) {
    await supabaseAdmin
      .from("payments")
      .update({ status: "success", verified_at: new Date().toISOString() })
      .eq("id", existing.id);
  } else {
    await supabaseAdmin.from("payments").insert({
      user_id: userId,
      email: data.customer.email,
      provider: "paystack",
      provider_reference: reference,
      product_code: plan,
      amount_usd: amountUsd,
      amount_zar: amountZar ?? 0,
      status: "success",
      verified_at: new Date().toISOString(),
    });
  }

  if (plan === "scan_pack") {
    await supabaseAdmin.from("scan_entitlements").insert({
      user_id: userId,
      email: data.customer.email,
      entitlement_type: "scan_pack",
      scans_total: 20,
      scans_used: 0,
      active: true,
    });

    await supabaseAdmin.from("user_activity").insert({
      actor_user_id: userId,
      target_user_id: userId,
      action: "scan_pack_purchased",
      metadata: { plan, reference, amount_usd: amountUsd, scans_total: 20 },
    });
  } else {
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await supabaseAdmin
      .from("profiles")
      .update({
        plan_code: plan,
        subscription_status: "active",
        subscription_expires_at: expiresAt,
        retention_delete_after: null, // paying customer — never auto-purged
      })
      .eq("id", userId);

    await supabaseAdmin.from("user_activity").insert({
      actor_user_id: userId,
      target_user_id: userId,
      action: "subscription_activated",
      metadata: { plan, reference, amount_usd: amountUsd },
    });
  }

  try {
    const { getTelegramConfig, sendTelegramMessage, escapeHtml } =
      await import("@/lib/telegram.server");
    const cfg = getTelegramConfig();
    if (cfg.adminGroupChatId) {
      const label =
        plan === "scan_pack"
          ? "Scan Pack ($20)"
          : plan === "signals"
            ? "Signals (R200/mo)"
            : plan === "elite"
            ? "Elite ($199/mo)"
            : "Pro ($45/mo)";
      await sendTelegramMessage(
        cfg.adminGroupChatId,
        `💳 <b>New Paystack payment</b>\n${escapeHtml(data.customer.email)} purchased <b>${label}</b>.\nReference: <code>${escapeHtml(reference)}</code>`,
      );
    }
  } catch (e) {
    // Never let a notification failure block a real payment activation.
    console.error("[subscription-activation] Telegram notify failed:", (e as Error).message);
  }

  return { ok: true, message: "Activated" };
}
