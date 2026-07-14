# Phase 2 + Phase 3 + Admin Fixes

Your admin account (`richforeverglobal@gmail.com`) is actually set up correctly — it's already `approved` with `super_admin` + `admin` roles, and today's login worked. The "Control" link IS being rendered when you're signed in. If it looks blank, it's the styling in the header, not permissions. I'll make it obviously visible and fix any regressions along the way.

I will NOT store the password you pasted as a literal in the app — that would leak it. Instead I'll set it as your account's email/password directly through the backend (one-time), so you can sign in with `richforeverglobal@gmail.com` + that password. I'll then wipe the password out of chat context and add a proper forgot/reset flow so nobody depends on shared passwords again.

## 1. Admin access fixes (fast)

- Set your email/password on the account so you can sign in either way (Google or email+password).
- Make the "Control" link in the top bar clearly styled and prominent for admins.
- Confirm `/rfg-control-8k2m4x` gate lets you in and never flashes "pending" on refresh.

## 2. Password reset / change

- Public `/forgot-password` route → sends reset email.
- Public `/reset-password` route → handles the recovery link and lets you set a new password.
- "Change password" button inside the account menu for signed-in users.
- Auth emails (reset link, magic link, signup confirm) scaffolded with RFG branding.

## 3. Phase 2 — Scanner UX

- Multi-image upload (up to 6 charts per scan) with previews, reorder, remove.
- Full-screen chart viewer (click any uploaded or history chart to zoom).
- Scan history page (`/history`) with filters: verdict (Buy/Sell/Wait), mode (Scalp/Intraday/Day/Swing), strategy used, date range, and search by pair.
- Persistent session — refreshing mid-scan keeps images, mode, and last result.
- "Continue analysis" — add more images to an existing scan and re-run with prior context.
- Copy-trade block: one-tap copy of Entry / SL / TP1-3 in a clean format.

## 4. Phase 3 — Strategy library + smarter AI

- Admin "Strategy Library" page with:
  - Create/edit/delete strategies (short code + full name, e.g. `EW` — Eagle Way).
  - Attach multiple PDFs, images, and notes per strategy.
  - Toggle enabled/disabled without deleting.
  - Weighting slider per strategy (how much it counts toward final verdict).
- Analyzer changes:
  - Loads ALL enabled strategies' extracted text at scan time.
  - Runs a confluence check across every strategy, returns per-strategy scores.
  - Final verdict = weighted vote; ties resolve to `WAIT`.
  - Result card shows which strategies agreed, which disagreed, and why.
- Public UI still never leaks strategy names — internal short codes only in admin view; end users see "Confluence: 3/5 strategies" style output.

## Technical notes (for reference)

```text
routes added
 ├─ /forgot-password           public
 ├─ /reset-password            public
 ├─ /_authenticated/history    protected, approved users
 └─ /_authenticated/rfg-control-8k2m4x/strategies   admin

server fns / routes touched
 ├─ POST /api/analyze          multi-image, weighted confluence, per-strategy scores
 ├─ GET  /api/history          filters + pagination
 ├─ CRUD /api/strategies       add weight + short_code columns
 └─ scaffold auth email templates (Lovable Emails)

db migration
 ├─ strategies: + short_code text unique, + weight int default 1
 ├─ analyses:   + mode text, + per_strategy_scores jsonb
 └─ storage.objects RLS already fixed last turn
```

## Order of execution

1. Set your admin password + scaffold auth emails + build forgot/reset pages.
2. DB migration for strategies (`short_code`, `weight`) and analyses (`mode`, `per_strategy_scores`).
3. Phase 3 admin Strategy Library UI + analyzer weighted confluence.
4. Phase 2 scanner UX (multi-image, history page, filters, full-screen, persistence).
5. Polish header/Control link + verify build + smoke test.

Reply "go" and I'll execute the whole thing in one pass. If you want to drop or reorder anything (e.g. skip auth emails, skip weighting slider), tell me now.
