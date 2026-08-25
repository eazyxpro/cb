const TELEGRAM_API = "https://api.telegram.org";

export type TelegramConfig = {
  botToken?: string;
  adminGroupChatId?: string;
  channelChatId?: string;
  missing: string[];
  configured: boolean;
};

export function getTelegramConfig(): TelegramConfig {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const adminGroupChatId = process.env.TELEGRAM_ADMIN_GROUP_CHAT_ID;
  const channelChatId = process.env.TELEGRAM_CHANNEL_CHAT_ID;
  const missing = [
    !botToken ? "TELEGRAM_BOT_TOKEN" : null,
    !adminGroupChatId ? "TELEGRAM_ADMIN_GROUP_CHAT_ID" : null,
    !channelChatId ? "TELEGRAM_CHANNEL_CHAT_ID" : null,
  ].filter(Boolean) as string[];
  return { botToken, adminGroupChatId, channelChatId, missing, configured: missing.length === 0 };
}

async function telegramFetch(method: string, body: FormData | Record<string, unknown>) {
  const cfg = getTelegramConfig();
  if (!cfg.botToken) throw new Error("Missing TELEGRAM_BOT_TOKEN");
  const isForm = body instanceof FormData;
  const res = await fetch(`${TELEGRAM_API}/bot${cfg.botToken}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "content-type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.ok) {
    throw new Error(payload?.description || `Telegram ${method} failed`);
  }
  return payload.result;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return new Blob([Buffer.from(match[2], "base64")], { type: match[1] });
}

export async function sendTelegramMessage(chatId: string, text: string) {
  return telegramFetch("sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
}

export async function sendTelegramPhotos(chatId: string, imageDataUrls: string[], caption: string) {
  const images = imageDataUrls.slice(0, 10).map(dataUrlToBlob).filter(Boolean) as Blob[];
  if (images.length === 0) return sendTelegramMessage(chatId, caption);
  if (images.length === 1) {
    const form = new FormData();
    form.set("chat_id", chatId);
    form.set("caption", caption);
    form.set("parse_mode", "HTML");
    form.set("photo", images[0], "rfg-testimonial.png");
    return telegramFetch("sendPhoto", form);
  }
  const form = new FormData();
  form.set("chat_id", chatId);
  const media = images.map((_, i) => ({
    type: "photo",
    media: `attach://photo${i}`,
    ...(i === 0 ? { caption, parse_mode: "HTML" } : {}),
  }));
  form.set("media", JSON.stringify(media));
  images.forEach((blob, i) => form.set(`photo${i}`, blob, `rfg-testimonial-${i + 1}.png`));
  return telegramFetch("sendMediaGroup", form);
}

export function testimonialCaption(t: {
  display_name?: string | null;
  plan_label?: string | null;
  email?: string | null;
  comment?: string | null;
}) {
  return [
    "<b>New Eazy X Capital Testimonial Pending Review</b>",
    `Name: ${escapeHtml(t.display_name || "Not provided")}`,
    `Plan: ${escapeHtml(t.plan_label || "Unknown")}`,
    `Email: ${escapeHtml(t.email || "Unknown")}`,
    t.comment ? `Comment: ${escapeHtml(t.comment)}` : null,
    "",
    "Approve or reject this inside Eazy X Capital Control → Pending Testimonials.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function publicTestimonialCaption(t: {
  display_name?: string | null;
  plan_label?: string | null;
  comment?: string | null;
}) {
  return [
    "<b>EAZYXPRO TESTIMONIAL</b>",
    t.display_name ? `From: ${escapeHtml(t.display_name)}` : null,
    `Plan: ${escapeHtml(t.plan_label || "Eazy X Capital User")}`,
    t.comment ? `\n${escapeHtml(t.comment)}` : null,
    "",
    "Powered by Eazy X Capital.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function signalText(s: Record<string, unknown>) {
  return [
    "🚨 EAZYXPRO AI",
    `📈 Pair: ${escapeHtml(String(s.pair || "Unknown"))}`,
    `🕒 Timeframe: ${escapeHtml(String(s.timeframe || "Auto"))}`,
    `📊 Direction: ${escapeHtml(String(s.direction || "WAIT"))}`,
    s.entry_zone ? `🎯 Entry Zone: ${escapeHtml(String(s.entry_zone))}` : null,
    s.break_even ? `🟣 Break-even: ${escapeHtml(String(s.break_even))}` : null,
    s.stop_loss ? `🛑 Stop Loss: ${escapeHtml(String(s.stop_loss))}` : null,
    s.tp1 ? `🎯 TP1: ${escapeHtml(String(s.tp1))}` : null,
    s.tp2 ? `🎯 TP2: ${escapeHtml(String(s.tp2))}` : null,
    s.tp3 ? `🎯 TP3: ${escapeHtml(String(s.tp3))}` : null,
    s.confidence != null ? `🔥 AI Confidence: ${escapeHtml(String(s.confidence))}%` : null,
    s.strategy ? `🧠 Strategy: ${escapeHtml(String(s.strategy))}` : null,
    s.explanation ? `📝 AI Explanation: ${escapeHtml(String(s.explanation))}` : null,
    "",
    "⚠️ Manage your risk. This is AI-assisted market analysis and not financial advice.",
    "Powered by Eazy X Capital.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function signalUpdateText(signal: Record<string, unknown>, status: string) {
  const pair = escapeHtml(String(signal.pair || "Signal"));
  const direction = escapeHtml(String(signal.direction || ""));
  const title = `${pair}${direction ? ` ${direction}` : ""}`;
  const map: Record<string, string> = {
    tp1_hit: `🟢 UPDATE\n${title}\n✅ TP1 HIT\nCongratulations to everyone who followed the signal.`,
    tp2_hit: `🟢 UPDATE\n${title}\n✅ TP2 HIT\nCongratulations to everyone who followed the signal.`,
    full_target_hit: `🏆 UPDATE\n${title}\n🎯 ALL TAKE PROFITS HIT\nTrade completed successfully.`,
    stop_loss_hit: `🔴 UPDATE\n${title}\nStop Loss reached.\nRisk management remains important.`,
    still_running: `⏳ UPDATE\n${title}\nStill running. Keep managing risk and follow the plan.`,
  };
  return map[status] || `UPDATE\n${title}\n${escapeHtml(status)}`;
}

export function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
