# Deriv Digits Matches validation

Generated: 2026-12-21T00:13:18.585Z

## Scope and method

- Public Deriv WebSocket data only; the script never authenticates, buys a contract, or changes account state.
- Markets: R_75, R_100, and 1HZ15V. Contract: one-tick `DIGITMATCH`, barriers 0–9.
- Tick digits are extracted from the last decimal place using Deriv's returned `pip_size`, matching the app's current extraction.
- Requested 20,000 ticks per market. The API is paged in chronological order; the first 60% is the train sample and the later 40% is a fresh-history holdout.
- Every decision uses only prior ticks. The outcome is the next tick. A five-second minimum between simulated entries matches the app's current order cooldown.
- The current rule reproduces the app's coldest-digit selector and both gates: at least 20 session ticks, a low-frequency count threshold, and at most one appearance in the most recent 20 ticks.
- The random baseline chooses a seeded uniform digit at the exact same timestamps as the current rule, isolating digit selection from entry timing. Other rows test removing the recent-20 gate, removing both gates, or selecting the hottest digit as a diagnostic.
- Quote snapshot: $1 USD stake, all ten barriers quoted once per market at the timestamps shown below. Historical P&L uses these present-day quotes; it is not a reconstruction of historical payouts.
- Win-rate uncertainty is a 95% Wilson interval. Expectancy uncertainty is a 95% moving-block bootstrap interval (20-trade blocks, 2,000 seeded resamples). These intervals are estimates, not guarantees.
- The report measures continuous chronological segments without stopping at the bot's session take-profit/stop-loss limits. Drawdown is the maximum peak-to-trough simulated loss on each segment.
- This is one intraday snapshot, not evidence across multiple dates or market regimes. A positive result in one holdout would still need independent follow-up samples before it could support a claim of durable edge.

## Quote snapshot

| Market | Captured at (UTC) | Stake | Total payout quote (range across digits) | Effective break-even win rate |
|---|---|---:|---:|---:|
| R_75 | 2026-12-21T00:13:10.677Z | $1.00 | $8.93 ($8.93–$8.93) | 11.20% |
| R_100 | 2026-12-21T00:13:13.742Z | $1.00 | $8.33 ($8.33–$8.33) | 12.00% |
| 1HZ15V | 2026-12-21T00:13:17.743Z | $1.00 | $8.93 ($8.93–$8.93) | 11.20% |

## Tick samples

| Market | Ticks | Pages | Pip size | First tick (UTC) | Last tick (UTC) |
|---|---:|---:|---:|---|---|
| R_75 | 20,000 | 11 | 4 | 2026-12-20T13:06:30.000Z | 2026-12-21T00:13:08.000Z |
| R_100 | 20,000 | 11 | 2 | 2026-12-20T13:06:32.000Z | 2026-12-21T00:13:10.000Z |
| 1HZ15V | 20,000 | 11 | 3 | 2026-12-20T18:39:55.000Z | 2026-12-21T00:13:14.000Z |

## Results

Trades are shown as `placed / eligible decision points`. Net expectancy is average profit/loss per trade, using the quoted total payout on a win and loss of the full $1 stake otherwise. Effective break-even is adjusted for the average payout of the digits selected in that row.

| Market | Period | Rule | Trades / eligible | Win rate (95% Wilson CI) | Quoted break-even | Net expectancy / trade (95% block-bootstrap CI) | Max drawdown | Max loss streak |
|---|---|---|---:|---:|---:|---:|---:|---:|
| R_75 | Train (first 60%) | Current coldest + both gates | 3207 / 5566 | 9.98% (8.99%–11.06%) | 11.20% | $-0.1089 ($-0.2092–$-0.0115) | $426.32 | 63 |
| R_75 | Train (first 60%) | Uniform random digit on same entries | 3207 / 5566 | 9.26% (8.31%–10.31%) | 11.20% | $-0.1730 ($-0.2649–$-0.0755) | $594.85 | 59 |
| R_75 | Train (first 60%) | Coldest + frequency gate only | 3993 / 3996 | 9.89% (9.00%–10.86%) | 11.20% | $-0.1166 ($-0.2038–$-0.0294) | $528.00 | 73 |
| R_75 | Train (first 60%) | Coldest, no entry gates | 3994 / 3994 | 10.17% (9.27%–11.14%) | 11.20% | $-0.0922 ($-0.1772–$-0.0028) | $430.77 | 73 |
| R_75 | Train (first 60%) | Hottest, diagnostic only | 3994 / 3994 | 10.14% (9.24%–11.12%) | 11.20% | $-0.0945 ($-0.1705–$-0.0118) | $427.23 | 52 |
| R_75 | Holdout (last 40%) | Current coldest + both gates | 2124 / 3732 | 8.80% (7.67%–10.08%) | 11.20% | $-0.2138 ($-0.3063–$-0.1129) | $474.67 | 71 |
| R_75 | Holdout (last 40%) | Uniform random digit on same entries | 2124 / 3732 | 11.68% (10.38%–13.11%) | 11.20% | $0.0427 ($-0.0835–$0.1730) | $114.61 | 42 |
| R_75 | Holdout (last 40%) | Coldest + frequency gate only | 2658 / 2664 | 10.08% (9.00%–11.29%) | 11.20% | $-0.0996 ($-0.1937–$0.0045) | $279.55 | 41 |
| R_75 | Holdout (last 40%) | Coldest, no entry gates | 2660 / 2660 | 10.08% (8.99%–11.28%) | 11.20% | $-0.1003 ($-0.2044–$0.0038) | $281.55 | 41 |
| R_75 | Holdout (last 40%) | Hottest, diagnostic only | 2660 / 2660 | 11.20% (10.06%–12.46%) | 11.20% | $0.0004 ($-0.1003–$0.1011) | $170.51 | 63 |
| R_100 | Train (first 60%) | Current coldest + both gates | 3220 / 5541 | 9.97% (8.98%–11.05%) | 12.00% | $-0.1696 ($-0.2601–$-0.0765) | $560.06 | 71 |
| R_100 | Train (first 60%) | Uniform random digit on same entries | 3220 / 5541 | 9.38% (8.42%–10.43%) | 12.00% | $-0.2187 ($-0.3041–$-0.1308) | $716.66 | 98 |
| R_100 | Train (first 60%) | Coldest + frequency gate only | 3992 / 3996 | 10.02% (9.13%–10.99%) | 12.00% | $-0.1653 ($-0.2425–$-0.0881) | $692.30 | 68 |
| R_100 | Train (first 60%) | Coldest, no entry gates | 3994 / 3994 | 10.24% (9.34%–11.22%) | 12.00% | $-0.1470 ($-0.2221–$-0.0677) | $615.01 | 62 |
| R_100 | Train (first 60%) | Hottest, diagnostic only | 3994 / 3994 | 9.84% (8.95%–10.80%) | 12.00% | $-0.1803 ($-0.2575–$-0.1032) | $720.31 | 105 |
| R_100 | Holdout (last 40%) | Current coldest + both gates | 2170 / 3640 | 9.86% (8.68%–11.19%) | 12.00% | $-0.1785 ($-0.2860–$-0.0672) | $413.33 | 55 |
| R_100 | Holdout (last 40%) | Uniform random digit on same entries | 2170 / 3640 | 10.51% (9.29%–11.87%) | 12.00% | $-0.1248 ($-0.2323–$-0.0173) | $348.16 | 68 |
| R_100 | Holdout (last 40%) | Coldest + frequency gate only | 2656 / 2670 | 9.15% (8.11%–10.31%) | 12.00% | $-0.2379 ($-0.3351–$-0.1375) | $633.76 | 55 |
| R_100 | Holdout (last 40%) | Coldest, no entry gates | 2660 / 2660 | 8.53% (7.53%–9.66%) | 12.00% | $-0.2891 ($-0.3768–$-0.1983) | $778.37 | 56 |
| R_100 | Holdout (last 40%) | Hottest, diagnostic only | 2660 / 2660 | 10.45% (9.35%–11.67%) | 12.00% | $-0.1294 ($-0.2265–$-0.0323) | $428.32 | 60 |
| 1HZ15V | Train (first 60%) | Current coldest + both gates | 1961 / 4138 | 10.86% (9.56%–12.32%) | 11.20% | $-0.0300 ($-0.1484–$0.0929) | $128.39 | 40 |
| 1HZ15V | Train (first 60%) | Uniform random digit on same entries | 1961 / 4138 | 9.79% (8.55%–11.19%) | 11.20% | $-0.1257 ($-0.2350–$-0.0073) | $303.60 | 70 |
| 1HZ15V | Train (first 60%) | Coldest + frequency gate only | 2395 / 2403 | 10.23% (9.08%–11.51%) | 11.20% | $-0.0865 ($-0.1872–$0.0216) | $257.42 | 47 |
| 1HZ15V | Train (first 60%) | Coldest, no entry gates | 2396 / 2396 | 11.02% (9.83%–12.34%) | 11.20% | $-0.0161 ($-0.1353–$0.0995) | $154.55 | 49 |
| 1HZ15V | Train (first 60%) | Hottest, diagnostic only | 2396 / 2396 | 9.64% (8.52%–10.89%) | 11.20% | $-0.1391 ($-0.2546–$-0.0198) | $409.53 | 62 |
| 1HZ15V | Holdout (last 40%) | Current coldest + both gates | 1326 / 2676 | 9.95% (8.46%–11.68%) | 11.20% | $-0.1110 ($-0.2390–$0.0237) | $277.60 | 38 |
| 1HZ15V | Holdout (last 40%) | Uniform random digit on same entries | 1326 / 2676 | 9.35% (7.90%–11.04%) | 11.20% | $-0.1649 ($-0.3063–$-0.0302) | $259.28 | 44 |
| 1HZ15V | Holdout (last 40%) | Coldest + frequency gate only | 1595 / 1602 | 9.15% (7.83%–10.67%) | 11.20% | $-0.1826 ($-0.3002–$-0.0538) | $308.52 | 39 |
| 1HZ15V | Holdout (last 40%) | Coldest, no entry gates | 1596 / 1596 | 8.77% (7.48%–10.26%) | 11.20% | $-0.2167 ($-0.3286–$-0.1048) | $353.59 | 62 |
| 1HZ15V | Holdout (last 40%) | Hottest, diagnostic only | 1596 / 1596 | 10.65% (9.23%–12.26%) | 11.20% | $-0.0488 ($-0.1887–$0.0967) | $193.91 | 50 |

## Decision

The current digit-frequency selector is a heuristic, not a prediction model. Do not describe it as AI-predictive or claim a target win rate. A rule has not passed validation unless its later holdout shows positive net expectancy and the 95% block-bootstrap interval stays above zero on adequate samples. Real order entry remains disabled. If the holdout does not meet that bar, keep the strategy Demo-only and experimental.

## Reproduce

```sh
pnpm --filter @workspace/scripts run deriv:digit-matches -- --ticks=20000
```
