# Production Secrets You Must Supply

Set these in Vercel Environment Variables for Production and Preview. Never commit real values.

## Required now
- `SUPABASE_URL` and `VITE_SUPABASE_URL` — your Supabase project URL.
- `SUPABASE_PUBLISHABLE_KEY` and `VITE_SUPABASE_PUBLISHABLE_KEY` — your Supabase publishable key.
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key, server-only. Required for API routes, admin reads, strategy uploads, testimonials, payments, and retention.
- `GEMINI_API_KEY` — Google AI Studio Gemini key, server-only. Required for chart analysis and document extraction.
- `CRON_SECRET` — random secret for the retention cron endpoint.

## Required for Google sign-in
- Configure Google OAuth directly in Supabase Auth Providers.
- Set `VITE_ENABLE_GOOGLE_OAUTH=true` after Supabase has the Google client ID and secret.

## Required for Telegram
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ADMIN_GROUP_CHAT_ID`
- `TELEGRAM_CHANNEL_CHAT_ID`

## Required for Paystack when payments go live
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PUBLIC_KEY`
- `PAYSTACK_WEBHOOK_SECRET`
- `USD_TO_ZAR_RATE` or a future exchange-rate provider key
