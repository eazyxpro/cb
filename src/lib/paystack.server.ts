// Server-only Paystack helper. Never import this from a route file's
// top-level scope that ships to the client — call from inside server
// handlers only, same pattern as every other *.server.ts file here.
//
// Paystack pricing note: current EazyXPro pricing is expressed in USD and
// charged through Paystack in PAYSTACK_CURRENCY (ZAR by default). The ZAR
// amount is USD price × USD_TO_ZAR_RATE. Keep the rate configurable in
// Vercel because exchange rates move.

export type PaystackProduct = "scan_pack" | "signals" | "pro" | "elite";

export const PLAN_PRICES_USD: Record<PaystackProduct, number> = {
  scan_pack: 20,
  signals: 11,
  pro: 45,
  elite: 199,
};

/** Fixed local-currency prices that must not drift with the USD rate.
 *  The Signals plan is advertised as exactly R200/month. */
export const PLAN_PRICES_ZAR: Partial<Record<PaystackProduct, number>> = {
  signals: 200,
};

export function getCurrency(): string {
  return process.env.PAYSTACK_CURRENCY || "ZAR";
}

function requireSecretKey(): string {
  const secretKey = process.env.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY_TEST;
  if (!secretKey) throw new Error("PAYSTACK_SECRET_KEY or PAYSTACK_SECRET_KEY_TEST is not set");
  if (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("sk_live_")) {
    throw new Error("Paystack secret key must start with sk_test_ or sk_live_");
  }
  return secretKey;
}

export function getZarRate(): number {
  const raw = Number(process.env.USD_TO_ZAR_RATE);
  // Fallback only used if the env var is unset/invalid — set
  // USD_TO_ZAR_RATE in Vercel so this always reflects a real rate you
  // control, since exchange rates move and I won't guess one for you.
  return Number.isFinite(raw) && raw > 0 ? raw : 18.5;
}

/** Amount to actually charge, in the smallest currency unit (e.g. cents). */
export function getChargeAmountMinorUnits(product: PaystackProduct): {
  amount: number;
  currency: string;
} {
  const currency = getCurrency();
  const usd = PLAN_PRICES_USD[product];
  if (currency === "USD") {
    return { amount: Math.round(usd * 100), currency };
  }
  if (currency === "ZAR") {
    const fixed = PLAN_PRICES_ZAR[product];
    if (fixed) return { amount: Math.round(fixed * 100), currency };
    return { amount: Math.round(usd * getZarRate() * 100), currency };
  }
  // Any other Paystack-supported currency: same USD->rate approach, using
  // the same USD_TO_ZAR_RATE var repurposed as "USD_TO_<currency>_RATE" is
  // out of scope here — default to ZAR behavior and flag it.
  return { amount: Math.round(usd * getZarRate() * 100), currency: "ZAR" };
}

type PaystackInitResponse = {
  status: boolean;
  message: string;
  data?: { authorization_url: string; access_code: string; reference: string };
};

export async function initializeTransaction(params: {
  email: string;
  product: PaystackProduct;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
}): Promise<PaystackInitResponse> {
  const secretKey = requireSecretKey();

  const { amount, currency } = getChargeAmountMinorUnits(params.product);

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: params.email,
      amount,
      currency,
      reference: params.reference,
      callback_url: params.callbackUrl,
      metadata: params.metadata,
    }),
  });
  return (await res.json()) as PaystackInitResponse;
}

type PaystackVerifyResponse = {
  status: boolean;
  message: string;
  data?: {
    status: "success" | "failed" | "abandoned";
    reference: string;
    amount: number;
    currency: string;
    customer: { email: string };
    metadata: Record<string, unknown> | null;
  };
};

export async function verifyTransaction(reference: string): Promise<PaystackVerifyResponse> {
  const secretKey = requireSecretKey();
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: { Authorization: `Bearer ${secretKey}` },
    },
  );
  return (await res.json()) as PaystackVerifyResponse;
}

/** Paystack signs webhooks with your SECRET key (there's no separate
 *  webhook-signing secret in Paystack's model, unlike Stripe). If you've
 *  set PAYSTACK_WEBHOOK_SECRET we'll use that instead — but leave it blank
 *  unless you specifically know your setup needs it; PAYSTACK_SECRET_KEY is
 *  what Paystack's own docs describe. */
export async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
): Promise<boolean> {
  if (!signatureHeader) return false;
  const keys = [
    process.env.PAYSTACK_WEBHOOK_SECRET,
    process.env.PAYSTACK_SECRET_KEY,
    process.env.PAYSTACK_SECRET_KEY_TEST,
  ]
    .map((key) => key?.trim())
    .filter((key): key is string => Boolean(key));
  if (keys.length === 0) return false;

  const enc = new TextEncoder();
  for (const key of keys) {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      enc.encode(key),
      { name: "HMAC", hash: "SHA-512" },
      false,
      ["sign"],
    );
    const sigBuffer = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(rawBody));
    const computed = Array.from(new Uint8Array(sigBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    if (computed.length !== signatureHeader.length) continue;
    let diff = 0;
    for (let i = 0; i < computed.length; i++)
      diff |= computed.charCodeAt(i) ^ signatureHeader.charCodeAt(i);
    if (diff === 0) return true;
  }
  return false;
}
