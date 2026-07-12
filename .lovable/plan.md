# RFG CHART SCANNER — Build Plan

No sign-in/sign-up for now (as requested). Admin panel is open at `/admin` in this first version — we'll lock it down when auth is added.

## Scope for v1

Two surfaces:

1. **Scanner** (`/`) — user uploads 1–10 chart screenshots (multi-timeframe), gets a structured analysis card + reasoning.
2. **Admin** (`/admin`) — upload/manage strategy PDFs, notes, annotated charts, examples (winning/losing), toggle enable/disable, view analysis history.

## Backend (Lovable Cloud)

Enable Lovable Cloud for:
- **Storage buckets**: `strategy-docs` (PDFs/images/notes for strategies) and `chart-uploads` (user chart screenshots, ephemeral).
- **Tables**:
  - `strategies` — id, name, category, description, enabled, created_at
  - `strategy_documents` — id, strategy_id, kind (`pdf` | `note` | `chart` | `win_example` | `loss_example` | `correction`), title, storage_path, mime, extracted_text, created_at
  - `analyses` — id, pair (nullable), image_paths[], result_json, verdict, confidence, matched_strategy_id, created_at
- Public read on `strategies` (enabled ones) is fine; writes go through server functions. No auth yet so admin routes are open — flagged clearly in UI.

## AI pipeline (Lovable AI Gateway)

- **Ingestion**: when a PDF/doc is uploaded, a server function calls `google/gemini-3-flash-preview` to extract full text + a structured summary (rules, concepts, entries/exits, examples). Text stored in `strategy_documents.extracted_text` so future analyses stay cheap and grounded.
- **Analysis**: `/api/analyze` server route accepts chart image URLs. It:
  1. Loads all **enabled** strategies + their `extracted_text` and small annotated-chart references.
  2. Builds a strict system prompt: "You may ONLY use the concepts in the STRATEGY DOCUMENTS below. If a concept is not defined there, respond with the exact refusal string. BOS uses candle body closes only." etc. — mirrors the user's highest-priority rules verbatim.
  3. Sends the strategy corpus as text + the chart images as multimodal input to `google/gemini-3-flash-preview` (vision-capable). Uses structured output (JSON schema) so the UI can render deterministically.
  4. Persists to `analyses`.
- **Verdicts allowed** (enum, enforced by schema): `possible_buy`, `possible_sell`, `wait`, `no_trade`, `setup_developing`, `needs_confirmation`, `avoid`, `invalid_setup`, `no_strategy_match`.
- **Confidence**: `very_high | high | medium | low | very_low`, plus a numeric 0–100 for the meter.

Non-negotiable prompt clauses:
- "Uploaded strategy documents are your ONLY trading knowledge."
- BOS = candle **body** close only, wicks ignored.
- No "BUY NOW"/"SELL NOW" — only the allowed verdicts.
- If a concept isn't in the docs: return `"This concept is not defined inside the uploaded strategy documents."`
- If nothing matches: `"No valid setup found according to the uploaded strategy documents."`
- If chart is blurry/incomplete: `"Chart quality is insufficient for accurate analysis."`

## UI (dark, premium, trading feel)

- Design system update in `styles.css`: dark base, deep navy/near-black background, emerald green (long) and rose red (short) accents, subtle glow shadows, monospace numeric font for prices.
- Routes:
  - `/` — Landing + Scanner. Drag-drop area, "Add another timeframe" button (max 10), pair input (optional), Analyze button, animated loading state, then the analysis card.
  - `/admin` — tabs: **Strategies**, **Documents**, **History**. Create strategy → upload PDFs/images/notes → toggle enabled → view extracted summary.
- Analysis card sections: header (pair, verdict badge, confidence meter), detected strategy + why, timeframe breakdown, structure/S&R/zones/liquidity, invalidation & target zones (only if strategy defines them), expandable "AI Reasoning".
- Responsive, framer-motion for entrance + confidence meter fill.
- SEO metadata on both routes.

## Files (new)

- `src/routes/index.tsx` — scanner page (replaces placeholder).
- `src/routes/admin.tsx` — admin dashboard.
- `src/routes/api/analyze.ts` — server route (multimodal AI call, streaming not required).
- `src/lib/ai-gateway.server.ts` — provider helper (per knowledge).
- `src/lib/strategies.functions.ts` — server functions: list/create/update/delete strategies, upload doc, extract text.
- `src/lib/analyze.functions.ts` — analysis history queries.
- `src/components/scanner/*` — Dropzone, TimeframeGrid, AnalysisCard, ConfidenceMeter, VerdictBadge.
- `src/components/admin/*` — StrategyList, StrategyForm, DocumentUploader, HistoryTable.
- Migrations for the three tables + grants + RLS (open policies for v1 since no auth; documented as temporary).
- Storage buckets created via storage tool.

## Deferred (explicitly out of v1)

- Sign in / sign up, per-user data isolation, role-based admin gate (open admin now, gate later).
- Payments, video uploads, export logs to CSV (view-only history for now).
- Real-time market prices (analysis shows what user provides; "Current Price" is optional user input).

Ready to build on approval.