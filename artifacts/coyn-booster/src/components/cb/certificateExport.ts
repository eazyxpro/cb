export interface CertificateData {
  sessionId: string;
  botName: string;
  holderName?: string;
  status: "active" | "completed";
  accountId: string;
  accountMode: "demo" | "real";
  symbol: string;
  strategyLabel: string;
  startedAt: string;
  endedAt: string | null;
  startBalance: number;
  endBalance: number;
  trades: number;
  wins: number;
  losses: number;
  netPnl: number;
  currency: string;
}

export function formatDuration(startedAt: string, endedAt: string | null, nowMs = Date.now()): string {
  const start = new Date(startedAt).getTime();
  const end = endedAt ? new Date(endedAt).getTime() : nowMs;
  const totalSec = Math.max(0, Math.floor((end - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hrs)}h ${pad(mins)}m ${pad(secs)}s`;
}

export function formatJohannesburgTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-ZA", {
      timeZone: "Africa/Johannesburg",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleTimeString();
  }
}

export function formatJohannesburgDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-ZA", {
      timeZone: "Africa/Johannesburg",
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

export function currencyFlag(currency?: string | null): string {
  switch ((currency || "USD").toUpperCase()) {
    case "USD":
      return "🇺🇸";
    case "GBP":
      return "🇬🇧";
    case "EUR":
      return "🇪🇺";
    case "ZAR":
      return "🇿🇦";
    case "AUD":
      return "🇦🇺";
    case "BTC":
      return "₿";
    case "ETH":
      return "Ξ";
    case "USDT":
    case "USDC":
      return "💵";
    default:
      return "🌐";
  }
}

function money(v: number, currency: string): string {
  const sign = v < 0 ? "-" : "";
  return `${sign}${Math.abs(v).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function maskedAccountId(accountId: string): string {
  return accountId.length > 4 ? `••••${accountId.slice(-4)}` : accountId;
}

export function downloadCertificatePng(cert: CertificateData): void {
  const width = 1600;
  const height = 1040;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Deep obsidian prop-firm certificate background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#07110C");
  bg.addColorStop(0.5, "#050706");
  bg.addColorStop(1, "#08100C");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Top radial emerald spotlight
  const glow = ctx.createRadialGradient(width / 2, 160, 40, width / 2, 160, 720);
  glow.addColorStop(0, "rgba(16,185,129,0.22)");
  glow.addColorStop(1, "rgba(16,185,129,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Ornate prop-firm double border + gold-emerald corner accents
  ctx.strokeStyle = "rgba(52,211,153,0.6)";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  // Corner L-brackets
  const corners = [
    [72, 72, 1, 1],
    [width - 72, 72, -1, 1],
    [72, height - 72, 1, -1],
    [width - 72, height - 72, -1, -1],
  ] as const;
  ctx.strokeStyle = "#34D399";
  ctx.lineWidth = 3;
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * 34);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * 34, y);
    ctx.stroke();
  }

  // Centered geometric CB hexagonal crest
  const cx = width / 2;
  const cy = 148;
  const r = 46;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "#0B1510";
  ctx.fill();
  ctx.strokeStyle = "#34D399";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 30px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CB", cx, cy + 1);
  ctx.restore();

  // Prop-firm centered title + DEMO / REAL badge + Custom Holder Name
  const holder = (cert.holderName || "CB Trader").trim() || "CB Trader";
  const isReal = cert.accountMode === "real";

  // Top-right DEMO / REAL ribbon badge
  ctx.save();
  ctx.fillStyle = isReal ? "rgba(239,68,68,0.18)" : "rgba(16,185,129,0.16)";
  ctx.strokeStyle = isReal ? "#F87171" : "#34D399";
  ctx.lineWidth = 2;
  ctx.fillRect(width - 280, 96, 180, 42);
  ctx.strokeRect(width - 280, 96, 180, 42);
  ctx.textAlign = "center";
  ctx.fillStyle = isReal ? "#FCA5A5" : "#6EE7B7";
  ctx.font = "800 17px system-ui, -apple-system, sans-serif";
  ctx.fillText(isReal ? "REAL ACCOUNT" : "DEMO ACCOUNT", width - 190, 123);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = "#34D399";
  ctx.font = "800 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("COYN BOOSTER  ·  SESSION RECORD", cx, 224);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 42px system-ui, -apple-system, sans-serif";
  ctx.fillText("CERTIFICATE OF TRADING PERFORMANCE", cx, 276);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("PROUDLY PRESENTED TO", cx, 314);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 32px Georgia, serif";
  ctx.fillText(holder, cx, 352);

  ctx.fillStyle = "#71717A";
  ctx.font = "500 16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `${cert.accountMode.toUpperCase()} account ${maskedAccountId(cert.accountId)} · ${cert.symbol}`,
    cx,
    384,
  );
  ctx.font = "500 13px system-ui, -apple-system, sans-serif";
  ctx.fillText("Generated from session records; not an independent audit or profit guarantee.", cx, 405);

  // Ornamental divider
  ctx.strokeStyle = "rgba(52,211,153,0.35)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(320, 424);
  ctx.lineTo(width - 320, 424);
  ctx.stroke();

  // Centered Net P/L Hero
  ctx.fillStyle = "#A1A1AA";
  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("TOTAL SESSION PROFIT / LOSS", cx, 444);

  const pnlPositive = cert.netPnl >= 0;
  ctx.fillStyle = pnlPositive ? "#34D399" : "#F87171";
  ctx.font = "800 88px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(`${pnlPositive ? "+" : ""}${money(cert.netPnl, cert.currency)}`, cx, 532);

  // Time Running badge
  const duration = formatDuration(cert.startedAt, cert.endedAt);
  ctx.fillStyle = "rgba(16,185,129,0.14)";
  ctx.strokeStyle = "rgba(52,211,153,0.45)";
  ctx.lineWidth = 2;
  ctx.fillRect(cx - 210, 560, 420, 54);
  ctx.strokeRect(cx - 210, 560, 420, 54);
  ctx.fillStyle = "#6EE7B7";
  ctx.font = "700 22px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(`TIME RUNNING:  ${duration}`, cx, 594);

  // 3 Clean Metric Columns
  const winRate = cert.trades > 0 ? `${Math.round((cert.wins / cert.trades) * 100)}%` : "0%";
  const cols = [
    {
      label: "SESSION TRADES",
      value: `${cert.wins} Wins · ${cert.losses} Losses (${winRate})`,
    },
    {
      label: "START BALANCE",
      value: money(cert.startBalance, cert.currency),
    },
    {
      label: "END BALANCE",
      value: money(cert.endBalance, cert.currency),
    },
  ];
  const colW = (width - 220) / 3;
  cols.forEach((col, i) => {
    const bx = 110 + i * colW;
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(bx + 10, 654, colW - 20, 120);
    ctx.strokeRect(bx + 10, 654, colW - 20, 120);

    ctx.textAlign = "center";
    ctx.fillStyle = "#71717A";
    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.fillText(col.label, bx + colW / 2, 694);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 24px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(col.value, bx + colW / 2, 740);
  });

  // Bot signature and session-record stamp
  ctx.textAlign = "left";
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(120, 892);
  ctx.lineTo(440, 892);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 22px Georgia, serif";
  ctx.fillText("Coyn Booster", 120, 876);
  ctx.fillStyle = "#71717A";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("GENERATED BY COYN BOOSTER", 120, 922);

  // Official Circular CB Logo Stamp center-bottom
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, 886, 60, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(16,185,129,0.12)";
  ctx.fill();
  ctx.strokeStyle = "#34D399";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 886, 51, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(52,211,153,0.45)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("CB", cx, 870);
  ctx.fillStyle = "#34D399";
  ctx.font = "800 12px system-ui, -apple-system, sans-serif";
  ctx.fillText("SESSION RECORD", cx, 892);
  ctx.fillStyle = "#D4D4D8";
  ctx.font = "700 11px ui-monospace, monospace";
  ctx.fillText(cert.sessionId, cx, 912);
  ctx.restore();

  // Right date & Johannesburg timestamp
  ctx.textAlign = "right";
  ctx.fillStyle = "#E4E4E7";
  ctx.font = "700 18px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(
    `${formatJohannesburgDateTime(cert.startedAt)} SAST`,
    width - 120,
    882,
  );
  ctx.fillStyle = "#71717A";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("JOHANNESBURG TIME (UTC+2)", width - 120, 916);

  const link = document.createElement("a");
  link.download = `CB-Certificate-${cert.sessionId}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function printCertificatePdf(cert: CertificateData): void {
  const duration = formatDuration(cert.startedAt, cert.endedAt);
  const winRate = cert.trades > 0 ? `${Math.round((cert.wins / cert.trades) * 100)}%` : "0%";
  const pnlColor = cert.netPnl >= 0 ? "#10b981" : "#ef4444";
  const pnlStr = `${cert.netPnl >= 0 ? "+" : ""}${money(cert.netPnl, cert.currency)}`;

  const win = window.open("", "_blank", "width=980,height=720");
  if (!win) return;
  win.document.write(`<!doctype html>
<html>
<head>
  <title>CB Certificate of Trading Performance · ${cert.sessionId}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #050505; color: #fff; font-family: system-ui, -apple-system, sans-serif; padding: 32px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .cert { max-width: 880px; margin: 0 auto; border: 3px solid rgba(52,211,153,.6); border-radius: 20px; background: linear-gradient(135deg,#08130d,#050706); padding: 40px; text-align: center; }
    .inner { border: 1px solid rgba(255,255,255,.12); border-radius: 14px; padding: 32px; }
    .eyebrow { color: #34d399; font-size: 11px; font-weight: 800; letter-spacing: .22em; text-transform: uppercase; margin-top: 12px; }
    .title { font-size: 28px; font-weight: 800; letter-spacing: -.02em; margin-top: 8px; }
    .sub { color: #a1a1aa; font-size: 13px; margin-top: 6px; }
    .div { width: 220px; height: 1px; background: rgba(52,211,153,.35); margin: 22px auto; }
    .pnl-l { font-size: 11px; font-weight: 700; letter-spacing: .16em; color: #a1a1aa; text-transform: uppercase; }
    .pnl { font-family: ui-monospace, monospace; font-size: 56px; font-weight: 800; color: ${pnlColor}; margin-top: 6px; }
    .dur { display: inline-block; margin-top: 14px; border: 1px solid rgba(52,211,153,.4); background: rgba(16,185,129,.12); color: #6ee7b7; padding: 8px 16px; border-radius: 10px; font-family: ui-monospace, monospace; font-size: 13px; font-weight: 700; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 26px; }
    .box { border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.03); border-radius: 12px; padding: 16px; }
    .box-l { font-size: 10px; font-weight: 700; letter-spacing: .14em; color: #71717a; text-transform: uppercase; }
    .box-v { font-family: ui-monospace, monospace; font-size: 16px; font-weight: 700; margin-top: 6px; }
    .foot { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 32px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,.1); text-align: left; }
    .sig { font-family: Georgia, serif; font-size: 18px; font-weight: 700; }
    .seal { border: 2px solid #34d399; border-radius: 999px; padding: 10px 18px; text-align: center; color: #34d399; font-size: 11px; font-weight: 800; letter-spacing: .1em; }
  </style>
</head>
<body>
  <div class="cert"><div class="inner">
    <svg width="56" height="56" viewBox="0 0 64 64" fill="none">
      <polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" fill="#0b1510" stroke="#34d399" stroke-width="3"/>
      <path d="M28.5 22.5H22.5C19.2 22.5 17 24.7 17 28V36C17 39.3 19.2 41.5 22.5 41.5H28.5" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M34 22.5H41.5C44.1 22.5 46 24.1 46 26.6C46 28.7 44.6 30.2 42.6 30.7C45 31.2 46.8 33 46.8 35.6C46.8 39 44.3 41.5 40.8 41.5H34V22.5Z" stroke="#34d399" stroke-width="3.4"/>
    </svg>
    <div class="eyebrow">Coyn Booster · Session Record · ${cert.accountMode.toUpperCase()} ACCOUNT</div>
    <div class="title">CERTIFICATE OF TRADING PERFORMANCE</div>
    <div style="font-size:11px;letter-spacing:.18em;color:#a1a1aa;margin-top:14px">PROUDLY PRESENTED TO</div>
    <div style="font-family:Georgia,serif;font-size:26px;font-weight:700;margin-top:4px">${(cert.holderName || "CB Trader").replace(/</g, "&lt;")}</div>
    <div class="sub">${cert.accountMode.toUpperCase()} account ${maskedAccountId(cert.accountId)} · ${cert.symbol}</div>
    <div class="sub" style="font-size:10px">Generated from session records; not an independent audit or profit guarantee.</div>
    <div class="div"></div>
    <div class="pnl-l">Total Session Profit / Loss</div>
    <div class="pnl">${pnlStr}</div>
    <div class="dur">TIME RUNNING: ${duration}</div>
    <div class="grid">
      <div class="box"><div class="box-l">Session Trades</div><div class="box-v">${cert.wins} Wins · ${cert.losses} Losses (${winRate})</div></div>
      <div class="box"><div class="box-l">Start Balance</div><div class="box-v">${money(cert.startBalance, cert.currency)}</div></div>
      <div class="box"><div class="box-l">End Balance</div><div class="box-v">${money(cert.endBalance, cert.currency)}</div></div>
    </div>
    <div class="foot">
      <div><div class="sig">Coyn Booster</div><div style="font-size:10px;color:#71717a;margin-top:3px">GENERATED BY COYN BOOSTER</div></div>
      <div class="seal">SESSION RECORD<br/><span style="color:#fff;font-family:ui-monospace,monospace">${cert.sessionId}</span></div>
      <div style="text-align:right;font-family:ui-monospace,monospace;font-size:11px;color:#a1a1aa">
        <div style="color:#fff;font-weight:700">${formatJohannesburgDateTime(cert.startedAt)} SAST</div>
        <div style="font-size:10px;color:#71717a;margin-top:2px">JOHANNESBURG TIME</div>
      </div>
    </div>
  </div></div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
