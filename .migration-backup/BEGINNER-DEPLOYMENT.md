# EazyXPro beginner deployment notes

You do **not** need every AI provider key today.

## Simple workflow

1. Push this repository to GitHub.
2. Deploy the GitHub repository on Render.
3. Add only the keys you already have.
4. Add more AI provider keys later from **Admin -> AI Management** or Render environment variables.

## Required now

These are required for the core app:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_URL`
- `VITE_PUBLIC_APP_URL`

The scanner needs at least one working AI key. Start with Gemini if that is the only one you have:

- `GEMINI_API_KEY`
- `GEMINI_MODEL=gemini-2.0-flash`

## Optional later

Leave these blank until you have accounts/keys:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `OPENROUTER_API_KEY`
- `GROQ_API_KEY`
- `TOGETHER_API_KEY`
- `EDENAI_API_KEY`
- `REPLICATE_API_TOKEN`
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION`

## What `AI_KEYS_ENCRYPTION_SECRET` is

This is just a private server password used to encrypt AI keys saved in the Admin Dashboard before they go into Supabase.

You do not need to understand it. Put one long random value into Render once and leave it there forever.

Example:

```txt
AI_KEYS_ENCRYPTION_SECRET=change-this-to-a-long-random-secret
```

Never put real secrets in GitHub.

## SQL migration

Run the SQL in:

```txt
supabase/migrations/20260729090000_ai_admin_polish.sql
```

If you use Supabase CLI later, migrations can be applied from the repo. If you are using the Supabase website, copy that SQL into the Supabase SQL editor and click Run.

## GitHub push

This container currently has no `origin` remote configured. The current branch is `work`.

If GitHub is connected in your UI, use the UI push button.

If pushing from terminal, add your GitHub remote once:

```bash
git remote add origin YOUR_GITHUB_REPO_URL
git push -u origin work
```
