# Changelog

## 19 July 2026 — Trial system, Paystack, Telegram, auth fix, testimonials, legal pages

This supersedes all previous phase changelogs (`PHASE_1_CHANGELOG.md`,
`PHASE_2_CHANGELOG.md`, `PHASE_3_CHANGELOG.md`) — those documented the same
work incrementally as it was built; this is the consolidated record.

**Fixed**
- Email/Password login "Invalid API key" — removed a custom fetch header
  hack in the Supabase client that was stripping the `Authorization` header
  on requests. Google Sign-In untouched.
- Silent auth failures — `auth.tsx` and `AuthGate.tsx` now surface real
  error messages instead of failing with no feedback.
- Site footer's Terms/Privacy/Risk links previously pointed nowhere — now
  point to real pages.
- `/api/analyze` previously had no scan-limit enforcement at all — any
  signed-in user could scan unlimited times regardless of plan.
- Your existing 30-day inactive-account cleanup cron was built but never
  wired to anything — now actually receives the data it needs.

**Added**
- Full free-trial system: admin-configurable length/limits, device
  fingerprint + IP abuse signal, live trial-status banner.
- Paystack: checkout, callback, webhook, idempotent activation.
- Telegram: subscription and high-grade-scan admin notifications.
- Testimonials: public page, submission form, verified-customer badge,
  reactions.
- Legal pages: Terms, Privacy, Risk & AI Disclaimer.
- Admin: Settings tab (trial config), gift scans, convert user to Pro/Elite,
  Trial/Pro/Elite stat cards.

**Database**
- 3 additive migrations — see `FINAL_IMPLEMENTATION_REPORT.md` §4 for full
  detail. No existing table, column, or row was dropped or altered
  destructively.
