# Buku Saksi

**Hutang dicatat, pelanggan jadi saksi.** (Every debt written, every customer a witness.)

Buku Saksi is a bill and credit book for kedai runcit, warung and self-employed sellers. Snap a handwritten order for a clean bill (or print it to PDF), import the old 555 book from photos, and let the customer confirm every debt over WhatsApp. Confirmed entries are sealed into a hash-chained history that neither side can quietly change — verified in the customer's own browser.

Built for the **ILMUcode: Jom Bina Hackathon 2026** (YTL AI Labs), single ILMUcode track.

## Who it's for

Small Malaysian sellers who give credit to regulars — and their customers, who deserve a record they agreed to. Customers never install anything or sign up: their WhatsApp link is their key.

- **Languages:** English (default), Bahasa Malaysia (`BM`), and Simplified Chinese (`中文`), with payment reminders also supporting Manglish.
- **Shop accounts:** Owners sign in via Google OAuth or email magic link, can manage multiple shops, upload a shop DuitNow QR shown on bills and customer pages, and invite up to 2 family helpers (who can record debts/bills/reminders while payment receipts and corrections stay owner-only).

## The core loop

1. **Record** — owner snaps an order (Snap bill / Bil Kilat, with optional DuitNow QR and Print-to-PDF) or types one line (`"Ali 2 roti 1 milo 8.50"`). ILMU reads it; plain code computes the total.
2. **Confirm** — WhatsApp (`wa.me`) opens with a confirm link. The customer taps **Yes, confirm** or **Not correct**. If disputed or mistyped, the owner records a customer-confirmed correction from **Customers**.
3. **Seal** — every event is appended to the customer's SHA-256 hash chain with an 8-character receipt code.
4. **Check** — **Check record** (`Semak`) recomputes every hash in the customer's browser with Web Crypto.

## ILMU models used

| Job | Model |
|---|---|
| Read 555 pages and handwritten orders | `ilmu-vision-v1.3` |
| Parse one-line entries into JSON | `ilmu-mini-v3.3` |
| Draft reminders (BM / English / Manglish / Chinese) | `ilmu-v3.1` |

All money math (stored in integer sen), totals, balances and hashes are computed in plain code — never by a model. The owner checks every AI output before it is saved.

## Integrity limits (what we claim)

- An edited or deleted entry is detected: the chain breaks and receipt codes stop matching.
- Confirmation requires the customer's one-time link.
- `Mark paid` (`Dah bayar`) records the owner's own bank or e-wallet check — it is **not** a bank confirmation. A payment screenshot is never treated as proof.
- A confirmation proves someone with the WhatsApp message tapped, not who they are.
- This is a shared record, not a legal document. Not blockchain: no tokens, no wallets.
- `Stats` (`/ukur`) tracks real usage counts, dispute rate, reading accuracy (fields the vision model had right before the owner's review, on every imported 555 page), payments within 7 days of a reminder, daily AI quotas, and recent events.

## Run it

Owner APIs (`/api/entries`, `/api/ocr`, `/api/parse`, `/api/reminder`, `/api/ukur`, `/api/shop*`) and owner pages require a signed-in shop member when Supabase is configured; `/api/confirm` and customer links (`/[lang]/c/*`) stay public — the customer's one-time link is their key.

```bash
npm install
npm run dev           # http://localhost:3000
npm test              # unit + tamper + API-flow tests, plus the offline evaluation sets (vitest)
npm run eval          # ILMU evaluation on the labelled sets; writes tests/eval/results/latest.md
npm run lint          # eslint
npm run build         # production build
npm run test:e2e      # Playwright E2E (desktop + mobile against local production build)
npm run test:e2e:live # Playwright smoke suite against https://bukusaksi.vercel.app/
```

No keys are needed to try it locally: without `ILMU_API_KEY`, line parsing and reminders fall back to a local parser/template, and photo reading returns a clear translated message. Without `SUPABASE_URL`, a local file store (`data/db.json`) is used while keeping `entries` append-only.

### Environment (`.env.local`)

```
ILMU_API_KEY=          # https://console.ilmu.ai — enables vision, parsing, reminders
ILMU_API_BASE_URL=https://api.ilmu.ai/v1
SHOP_NAME=Kedai Demo

# Optional: Supabase (Postgres, Singapore region). Without these, local file store is used.
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_ANON_KEY=       # public anon key — required for owner Google & email sign-in
OWNER_EMAILS=            # comma-separated allowlist; empty = any signed-in email
```

## Layout

```
app/
  [lang]/           home, snap-bill, customers, add-debt, import, reminders, ukur, about, privacy, account, login, setup
  [lang]/c/[token]/ customer page: balance, DuitNow QR, history, confirm/dispute, Web Crypto verify
  api/              ocr, parse, entries, confirm, reminder, ukur, quota, shop, shop/helpers, shop/select, auth/*
lib/
  chain.ts          canonical JSON + SHA-256, shared by server and browser
  prompts.ts        every ILMU prompt, shared by the routes and the evaluation
  ilmu-read.ts      the app's ILMU reads with the code that checks them (items.ts makes items add up to the written total)
  ukur.ts           reading accuracy and payments-after-reminder measures
  totals.ts         money in sen, never floats
  schemas.ts        zod schemas for every model output
  pengawal.ts       guardrails: tone check, IC/bank/phone privacy scrubbing
  wa.ts             wa.me message builder
  ilmu.ts           ILMU client (OpenAI SDK, baseURL api.ilmu.ai/v1)
  roles.ts          owner vs helper permissions and shop scoping
supabase/migrations/  tables, trigger blocking UPDATE/DELETE on entries, RLS closing tables to anon key
tests/
  unit/             chain, totals, guardrails, roles, i18n, auth, API-flow tests
  e2e/              full-app.spec.ts (local) & live-prod.spec.ts (production smoke)
  eval/             labelled sets: 33 one-line entries, 31 reminder drafts, 22 order photos, 6 555 pages (see tests/eval/README.md)
```

## Privacy

Only nicknames, phone numbers, amounts, items, optional shop DuitNow QR, and photos of 555 pages and orders are used. Photos are read by ILMU and kept in a private Supabase Storage bucket (no public URL) for 90 days to measure reading accuracy, then removed. An owner can delete their shop with everything in it from the Account page. No IC numbers, no bank details, no credit scoring. Demos use a made-up shop. See `/privacy` in the app. Keys live only in environment variables, never in the repo.

## Licence

Copyright (c) 2026 the Buku Saksi team. All rights reserved.

This repository is public for the ILMUcode: Jom Bina Hackathon 2026 judges. You may read the code and run the app to evaluate it, but you may not copy it, reuse it in another product, or use it to train AI models without our written permission. See [LICENSE](LICENSE) for the full terms. Third-party libraries keep their own licences.
