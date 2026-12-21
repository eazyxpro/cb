---
name: Digit Matches validation gate
description: Safety rule for enabling Real Deriv Digit Matches order entry.
---

Keep Real Deriv order entry disabled until a sufficiently large, out-of-sample validation shows positive net expectancy after quoted payouts and contract costs. The user selected Demo-only trading during validation. Treat earnings and win-rate figures in promotional videos as unverified examples, not evidence or promises.

**Why:** A recent sample of 2,000 ticks per symbol produced roughly 10.1–10.2% wins, below the quoted payout break-even range of about 11.2–12%.

**How to apply:** Keep both UI and API Real-start locks active. Require a new chronological holdout test to support positive expectancy before changing this gate.

The product scope is one-tick Digits Matches on R_75, R_100, and 1HZ15V only. Each new session starts with zero counters and a fresh digit sample; old session trades remain archived but never influence new-session signals. Stakes are flat for the whole session, with no Martingale or floating P/L.

**Why:** The user explicitly wants an automated Digits Matches scalper, separate session records, and fixed stakes rather than candle-based or multiplier trading.

**How to apply:** Keep market choices and contract types limited to this scope, freeze the stake at session start, and keep each session's analysis and ledger isolated.
