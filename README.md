# Buku Saksi

**Hutang dicatat, pelanggan jadi saksi.** (Every debt written, every customer a witness.)

Buku Saksi is a bill and credit book for kedai runcit, warung and self-employed sellers.
Snap a handwritten order for a clean bill, import the old 555 book from photos, and let the
customer confirm every debt over WhatsApp. Confirmed entries are sealed into a hash-chained
history that neither side can quietly change — verified in the customer's own browser.

Built for the **ILMUcode: Jom Bina Hackathon 2026** (YTL AI Labs), single ILMUcode track.

## Who it's for

Small Malaysian sellers who give credit to regulars — and their customers, who deserve a
record they agreed to. Customers never install anything or sign up: their WhatsApp link is
their key.

## The core loop

1. **Record** — owner snaps an order (Bil Kilat) or types one line ("Ali 2 roti 1 milo 8.50").
   ILMU reads it; code computes the total.
2. **Confirm** — WhatsApp opens with a confirm link. The customer taps **Ya, sahkan** or **Tak betul**.
3. **Seal** — the result is appended to the customer's hash chain with a receipt code.
4. **Check** — **Semak** recomputes every hash in the browser with Web Crypto.

## ILMU models used

| Job | Model |
|---|---|
| Read 555 pages and handwritten orders | `ilmu-vision-v1.3` |
| Parse one-line entries into JSON | `ilmu-mini-v3.3` |
| Draft reminders (BM / English / Manglish) | `ilmu-v3.1` |

All money math, totals, balances and hashes are computed in plain code — never by a model.
The owner reviews every AI output before it is saved.

## Integrity limits (what we claim)

- An edited or deleted entry is detected: the chain breaks and receipt codes stop matching.
- Confirmation requires the customer's one-time link.
- `Dah bayar` records the owner's own bank check — it is **not** a bank confirmation.
  A payment screenshot is never treated as proof.
- A confirmation proves someone with the message tapped, not who they are.
- This is a shared record, not a legal document. Not blockchain: no tokens, no wallets.

## Run it

Owner APIs (/api/entries, /api/ocr, /api/parse, /api/reminder, /api/ukur) and owner
pages require a signed-in owner; /api/confirm and customer links (/c/*) stay public —
the customer's one-time link is their key.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit + tamper tests (vitest)
npm run build      # production build
```

No keys are needed to try it: without `ILMU_API_KEY`, line parsing and reminders fall back
to a local parser/draft, and photo reading returns a clear message.

### Environment (.env.local)

```
ILMU_API_KEY=          # https://console.ilmu.ai — enables vision, parsing, reminders
ILMU_API_BASE_URL=https://api.ilmu.ai/v1
SHOP_NAME=Kedai Demo

# Optional: Supabase (Postgres, Singapore region). Without these, a local file store
# (data/db.json) is used and entries are still append-only (no update/delete path exists).
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_ANON_KEY=       # public anon key — required for owner magic-link sign-in
OWNER_EMAILS=            # comma-separated allowlist; empty = any signed-in email
```

## Layout

```
app/
  (owner)     home, snap-bill, customers, add-debt, import, reminders, ukur, about
  c/[token]/  customer page: balance, history, Ya betul / Tak betul, Semak
  api/        ocr, parse, entries, confirm, reminder, ukur
lib/
  chain.ts    canonical JSON + SHA-256, shared by server and browser
  totals.ts   money in sen, never floats
  schemas.ts  zod schemas for every model output
  pengawal.ts guardrails: tone check, privacy scrubbing
  wa.ts       wa.me message builder
  ilmu.ts     ILMU client (OpenAI SDK, baseURL api.ilmu.ai/v1)
supabase/migrations/  tables, trigger blocking UPDATE/DELETE on entries, RLS closing tables to the anon key
tests/unit/           chain, totals, guardrails — incl. tamper tests
```

## Privacy

Only nicknames, phone numbers, amounts, items and page photos, with consent.
No IC numbers, no bank details, no credit scoring. Demos use a made-up shop.
Keys live only in environment variables, never in the repo.
