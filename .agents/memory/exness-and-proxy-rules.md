---
name: Exness API and Replit proxy constraints
description: Exness Public Trader API eligibility rules and TanStack Start CSRF middleware behavior behind the Replit proxy
---

- **Exness Public Trader API does not support standard MT4/MT5 accounts.** Only eligible platform-based Exness accounts with API access and KYC can connect, and every account uses its own Gateway host (from Exness API Key Management) to discover its account-specific Access Point via `GET /v1/trading/access-point`.
  - **Why:** Assuming universal MT4/MT5 server names or hardcoded hosts fails verification and exposes users to SSRF if arbitrary hosts are accepted.
  - **How to apply:** Always require the user's account-specific HTTPS Exness Gateway host, restrict outbound requests to `exness.com` / `exness-api.com` origins, sign requests with Ed25519, and keep credentials encrypted per member.

- **Do not add TanStack Start `createCsrfMiddleware()` globally in `start.ts`.**
  - **Why:** Behind the Replit preview proxy, `createCsrfMiddleware()` rejects normal page requests with `403 Forbidden`.
  - **How to apply:** Keep `errorMiddleware` and `clerkMiddleware()` in `start.ts` without global `createCsrfMiddleware()`.
