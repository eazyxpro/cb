# RFG AI Chart Scanner

AI-powered trading chart analysis SaaS, built on TanStack Start (React 19 + SSR), Supabase (Postgres/Auth/Storage), and Google Gemini, grounded in a proprietary strategy knowledge base under the Rich Forever Global (RFG) brand.

## Stack
- **Frontend/SSR:** TanStack Start, React 19, Tailwind
- **Database/Auth/Storage:** Supabase
- **AI:** Google Gemini, via `src/lib/analyzer-prompt.server.ts` + `src/lib/strategy-library.server.ts` (17 strategy documents compiled directly into the prompt corpus)
- **Payments:** Paystack (checkout, callback, webhook — see `src/routes/api/paystack-*.ts`)
- **Notifications:** Telegram bot (`src/lib/telegram.server.ts`)
- **Deployment:** Vercel (`vercel.json`), also buildable for Cloudflare Workers

## Core features
- Email/Password + Google Sign-In (no public sign-up form beyond registration — no anonymous scanning)
- Admin-configurable free trial (length, daily/total scan caps, on/off — see Admin -> Settings)
- AI chart scanner with server-side scan-limit enforcement
- Paystack subscriptions (Pro / Elite)
- Telegram notifications (subscriptions, high-grade scans, testimonials, trade signals)
- Testimonials with verified-customer badges and reactions (`/testimonials`)
- Legal pages: Terms, Privacy, Risk & AI Disclaimer (`/legal/*`)
- Full admin dashboard: users, strategies, documents, trial settings, gifted scans, manual plan conversion, stats

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in real values - see below
npm run dev
```

## Environment variables

See `.env.example` for the full list with comments. At minimum you need:
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`.
Everything else (Telegram, Paystack, news APIs) is optional until you need that feature.

**Client-side (`VITE_*`) variables are baked in at build time** - set them in Vercel and trigger a fresh deploy whenever they change; adding them after a build won't retroactively apply.

## Database

Migrations live in `supabase/migrations/`, applied in filename order. Apply with the Supabase CLI (`supabase db push`) or paste them into the SQL editor in order.

## Admin access

Super Admin access is auto-granted to the email addresses hard-coded in the `handle_new_user()` trigger (see the migrations). From the admin panel (`/rfg-control-8k2m4x`), a Super Admin can promote/demote other admins and grant unlimited or gifted scans to any user.

## Documentation

- `FINAL_IMPLEMENTATION_REPORT.md` - what's built, what's not, full checklists
- `DEPLOYMENT_GUIDE.pdf` - step-by-step, written for a non-developer
- `CHANGELOG.md` - dated summary of changes
