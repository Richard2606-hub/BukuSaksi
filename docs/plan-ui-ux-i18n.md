# Buku Saksi: UI/UX improvements and multilingual plan (BM · EN · 中文)

Written 5 Dec 2026. Priorities set by the owner: **interactivity, simplicity, easy to understand**, plus support for Bahasa Malaysia, English and Chinese.

## 0. How this was evaluated

- **Lenses:** the three installed plugins:
  - **frontend-design:** visual identity, typography, colour, motion, copy.
  - **VectorLab UI/UX Skills:** forms, empty states, errors, loaders, motion, labels, verbs, icon buttons, viewports.
  - **UI/UX Behaves:** rules for every screen state, accessibility, responsiveness and copy.

  Their skills were installed mid-session and could not be loaded, so the review follows the guidance each plugin publishes. After Milestone 1, re-run them as a check in a fresh session: Behaves `/audit` and `/copy-check`, and VectorLab `ux-audit`.
- **Code:** every page and shared component in `app/`, plus the libraries that produce user-facing text (`lib/wa.ts`, `lib/pengawal.ts`, `lib/parse-local.ts`, the API routes).
- **Live app:** checked at phone size (375 × 812) in local mode: home, Catat hutang, Pelanggan, Peringatan, Bil Kilat, and the menu.

## 1. What already works (keep it)

- **A real identity, not a template.** The ledger paper, deep green and serif headings feel like a *buku 555*. Don't replace this with a generic card UI.
- **Safe flows.** Code computes the money, and the owner reviews every AI result before saving. Customers confirm with one big "Ya, sahkan / Tak betul" choice.
- **Solid basics:**
  - 44 px tap targets and visible focus outlines.
  - 16 px inputs on mobile, so iOS doesn't zoom.
  - Light/dark theme with no flash.
  - Role-aware screens for helpers.

## 2. Findings, ranked

The tag after each title says which priority it serves: **I** = interactivity, **S** = simplicity, **U** = understandability.

### High impact

**F1. Money reads like letters (U).** Georgia uses old-style figures, so on `/customers` the big balance renders as "RMo.oo". This is a money app, and the most important number is the hardest to read.
*Fix:* give every amount `font-variant-numeric: lining-nums tabular-nums` (`.balance-summary strong`, `.receipt-amount`, `.report-grid`, list totals), or set amounts in the sans face.

**F2. Daily jobs are hidden behind ☰ (I, S).** On every module page, all nine destinations sit in a dropdown, so getting from Pelanggan to Catat hutang takes two taps plus reading a list.
*Fix:* add a **mobile bottom bar** with five items: Utama · Catat · Bil · Pelanggan · Lagi. Lagi opens a sheet with Peringatan, Import, Ukur, Akaun and Tentang. On desktop, keep the current top menu.

**F3. Browser pop-ups for key actions (I, U):**
- `window.prompt` asks for the payment amount (`customers/page.tsx:53`).
- `window.alert` shows errors and success (`customers:63`, `customers:80`, `snap-bill:137`).
- `window.confirm` confirms removing a helper (`helpers-panel.tsx:71`).

These look like system warnings, can't be styled or translated in the app's voice, and the prompt opens a full keyboard instead of a number pad.
*Fix:*
- One small **bottom sheet** built on native `<dialog>`: the amount field reuses `PriceInput`, with a "Bayar penuh RMxx" quick button.
- One **toast** for confirmations.
- An inline error under the field that failed.

**F4. Weak feedback after a tap (I):**
- Busy buttons show only "…" (`add-debt` "Baca baris", `reminders`, `c/[token]` "Semak").
- Success cards appear below the fold with no scroll or announcement.
- Nothing tells a screen reader that something changed.

*Fix:*
- Busy labels use a verb ("Membaca…", "Menyimpan…").
- On success, scroll the result into view and move focus to it.
- Wrap results in `role="status"` (aria-live).
- Add a short toast, e.g. "Hutang Ali RM8.50 dicatat".

**F5. The Catat hutang form asks too much (S).** After parsing, the review card shows customer, phone, items, a *Keutamaan* toggle, a *Status* toggle and the total. Marking a brand-new debt "Selesai" is contradictory. Below it, the list adds four filter chips and two toggle buttons per row.
*Fix:*
- Drop *Status* at creation; a new debt is always unfinished.
- Turn *Penting* into one star checkbox.
- In the list, each row gets a star icon button plus one "Tandakan selesai" button.
- Collapse the list under "Hutang terkini (n)", since Pelanggan already shows balances.

**F6. Empty states that dead-end (U):**
- Peringatan shows an empty dropdown with no explanation when nobody owes money.
- Pelanggan shows four "RM0.00" figures and a heading before "Belum ada pelanggan".
- A first-time user on Catat hutang sees only a bare text box.

*Fix (Behaves empty-state rule):* one card that says what this is, why it's empty and what to do, with one primary button. Hide the zero totals until there's at least one customer.

**F7. Raw codes and jargon on screen (U):**
- The tone and language buttons show internal values: "lembut / biasa / tegas", "bm / english / manglish".
- Ukur "Acara terkini" lists raw event names (`entry_debt` …).
- The integrity check prints "RANTAI ROSAK pada … #seq 3 (problem)".
- The tone-check problems are in English ("legal threat") inside a BM screen.
- Small labels like "dikira oleh kod", "disunting secara tempatan" and "dibaca oleh ILMU" carry technical meaning.

*Fix:* show human labels everywhere, and move technical details (hashes, sequence numbers, model names) behind a "Butiran teknikal" disclosure.

**F8. One feature, two names (U).** The same screen is "Snap bil" on home but "Bil Kilat" in its page title and the menu. Other unclear labels: "Senarai Catat Hutang", "Dah bayar → resit".
*Fix:* fix one name per feature in a glossary (§4.6). This must happen before translation, or every inconsistency gets copied three times.

### Medium impact

**F9. Typography won't survive Chinese (U):**
- Georgia has no CJK glyphs.
- Headings use tight negative letter-spacing (−0.055 to −0.06 em), which crushes Chinese characters.
- The body font is Arial.

*Fix:* see the CJK rules in §4.4. Keep the Georgia headings for Latin text only.

**F10. All-caps eyebrow label (U).** "BUKU 555 DIGITAL" is uppercase and letter-spaced (`.ledger-kicker`). frontend-design lists this as a generic pattern, and uppercase means nothing in Chinese.
*Fix:* show the shop name in normal case.

**F11. Three token sets and hard-coded colours (S):**
- Token sets: `globals.css` (slate), `.ledger` (home) and `.module-page` (modules).
- Raw Tailwind colours that ignore the theme: `border-emerald-600`, `border-red-500`, `text-emerald-500`, `text-amber-500`, `border-amber-400`.

*Fix:* one token set in `globals.css`, and replace the raw colours with the existing `mod-*` classes.

**F12. Repeated button styles (I).** The string `rounded-xl mod-button py-3 font-semibold disabled:opacity-40` repeats across pages, so pressed, busy and disabled states can't be made consistent.
*Fix:* define `.btn`, `.btn-primary`, `.btn-secondary` and `.chip[aria-pressed]` once in `module.css`, with an `:active` pressed state.

**F13. Small accessibility gaps:**
- Toggle buttons in Catat hutang and its filter chips lack `aria-pressed` (Peringatan has it).
- The photo "×" remove button is 24 px; it should be 44 px.
- Unlabelled inputs in Bil Kilat and Import rely only on placeholders.

**F14. Disabled buttons with no reason (U).** "Baca baris" and "Draf peringatan" turn grey with no hint.
*Fix (Behaves `field.invalid` rule):* keep the button enabled and say what's missing when tapped, or show a short helper line.

**F15. Item rows are cramped and one-way (I).** At 375 px the quantity column is 46 px, and Bil Kilat lets you add an item but not remove a misread one.
*Fix:* a −/+ stepper for quantity, a wider price field and a remove button on each row.

**F16. The customer page mixes date formats (U).** `c/[token]` uses `ms-MY` for the pending date but `en-MY` for history, and the "Semak" button says nothing about what it checks.
*Fix:* one date helper (§4.4), and relabel it "Semak rekod tidak diubah".

### Motion: small and tied to actions (no GSAP)

Follow frontend-design: one deliberate moment beats effects everywhere, and motion should show what changed. Use CSS only, all wrapped in `@media (prefers-reduced-motion: no-preference)`:

1. Pressed feedback on buttons and links: `:active { transform: scale(.98) }`.
2. The review card unfolds once (opacity + height) when ILMU returns a result.
3. A success tick draws in on the "Hutang dicatat" and "Resit disimpan kekal" cards.
4. A newly added list row gets a brief background highlight.
5. Skeleton rows instead of "Memuat…" on Pelanggan and the customer page.

## 3. UI/UX work by milestone

| Milestone | Findings | Effort |
|---|---|---|
| **M1 Quick wins** | F1, F6, F7, F8, F10, F11, F13, F14, busy labels, pressed state | 1–2 days |
| **M4 Interaction rework** | F2 bottom bar, F3 sheet + toast, F4 feedback, F5 simpler Catat hutang, F12 button classes, F15 item rows, motion 2–5, skeletons | 3–5 days |

Milestone numbers match the combined order in §5. M4 comes after the i18n foundation, so the reworked screens use translations from the start and nothing gets extracted twice.

## 4. Multilingual plan

### 4.1 Scope

- **Languages:** `ms` (default, today's text), `en`, and `zh` (Simplified Chinese as written in Malaysia). The design allows adding Tamil (`ta`) later by adding one dictionary file.
- **Translated:**
  - All UI text and server error messages.
  - WhatsApp templates: bill, confirmation, receipt, reminder fallback.
  - The customer page, page titles and metadata.
- **Not translated:** customer and item names, the brand "Buku Saksi", "ILMU", receipt codes.
- **Money:** stays `RM8.50` in all three languages, which is the Malaysian convention.
- **Two separate languages:**
  - The **screen language** of whoever is looking.
  - The **message language** sent to a customer.

  An owner using Chinese may still send BM to a Malay customer. Never tie these together.

### 4.2 Architecture: cookie + proxy rewrite to `app/[lang]` (URLs unchanged)

**Why this design:**
- `next.config.ts` has `cacheComponents: true`. Reading `cookies()` in the root layout would make every page wait for the request ("blocking-prerender-runtime" in this Next version).
- A `[lang]` route segment keeps every page prerendered in all three languages.
- The proxy *rewrites* the URL instead of redirecting (the same idea as next-intl's `localePrefix: "never"`), so users never see `/ms/…`. Existing WhatsApp links `/c/<token>`, bookmarks and every `<Link href>` keep working unchanged.

**Pieces:**

| File | Change |
|---|---|
| `lib/i18n/dictionaries/ms.ts` | Source of truth, nested by screen (`home.*`, `debt.*`, `customers.*`, `wa.*`, `errors.*`), `as const`. |
| `lib/i18n/dictionaries/en.ts`, `zh.ts` | `export default {...} satisfies Dict` where `Dict` is the type of `ms`. **A missing or extra key is a TypeScript error**, which is the built-in completeness check. |
| `lib/i18n/index.ts` | `LOCALES = ["ms","en","zh"]`, `DEFAULT_LOCALE = "en"` (was `"ms"` until 6 Dec 2026), `pickLocale(cookie)`, `fmt(str, vars)` for `{name}` placeholders, `INTL = { ms: "ms-MY", en: "en-MY", zh: "zh-MY" }`. About 30 lines; no new dependency. |
| `app/[lang]/layout.tsx` | The root layout moves here: `generateStaticParams()` returns the three locales, `dynamicParams = false`, `<html lang={lang === "zh" ? "zh-Hans" : lang}>`, and the theme script stays. Passes **only the current dictionary** to the provider. |
| `app/i18n-provider.tsx` | Client context plus a `useT()` hook. Most pages are `"use client"`, so this is how they get text. |
| Server components | `getT()` reads the locale with `next/root-params` (`lang()`), per the guide in `node_modules/next/dist/docs/app/guides/internationalization.md`. |
| `proxy.ts` | Before the auth logic: if the path has no locale prefix, pick the locale (cookie `bs-lang`, else `en`; there was no `Accept-Language` step after all) and `NextResponse.rewrite` to `/${locale}${pathname}`. See the proxy notes below. |
| Route move | `git mv` `page.tsx, about, account, add-debt, c, customers, import, login, reminders, setup, snap-bill, ukur` into `app/[lang]/`. `app/api/` stays. CSS and shared components can stay where they are (imports use `@/app/...`). Do the move in **one commit with no other change**. |
| `app/language-switcher.tsx` | A "BM · EN · 中文" segmented control in the header menu, Akaun, Log masuk and the customer page. It writes the cookie (`bs-lang`, 1 year, `SameSite=Lax`) and then calls `location.reload()`. A full reload clears the router cache, so no half-translated prefetched pages remain. People rarely switch, so a reload is fine. |

**Proxy notes:**
- **Constraint: leave the Supabase setup exactly as it is.** Keep the keys, clients, the `getUser()` call, the auth flow, the dashboard settings and the database schema unchanged. The locale rewrite is added around the existing code, not into it.
- Supabase writes refreshed auth cookies onto the response, so the rewrite response must be the one carrying those cookies.
- The matcher must now **include `c/`**, so customer pages get a language. Customer pages were never matched before, so the existing Supabase auth code must keep not running for `/c/*`, exactly as today.
- Keep `api/` excluded.
- **Exclude paths with a file extension** (e.g. `/ledger-555.webp`); otherwise public files get rewritten to `/ms/ledger-555.webp` and break.

**First visit:** opens in English. There's no first-visit chooser and no guess from `Accept-Language`; the header switcher (BM · EN · 中文) is how people change it. *(Changed on 6 Dec 2026 by the owner's decision. This replaces the planned chooser and the `zh`/`ms` guess, and `DEFAULT_LOCALE` is now `"en"`.)*

**Customer page (`/c/<token>`):** it opens in the *message* language. Every customer link in a WhatsApp message carries that language (`/en/c/<token>`), and the proxy saves it in the customer's cookie and shows `/c/<token>`. So a Malay customer on an English phone who gets a BM message sees a BM page. The page has its own switcher, and the owner's *screen* language never applies there. Old unprefixed links use the customer's cookie, or English (BM before 6 Dec 2026). *(Changed in M3: this replaces the earlier `Accept-Language` rule, which would have shown many BM customers an English page.)*

**Alternative considered:** the `next-intl` library. It's worth it only if you later need ICU plural rules or a translator platform. BM and Chinese have no plural forms, and the few English plurals can use neutral wording ("Catatan: 3").

### 4.3 Text produced on the server

1. **API errors (69 sites in 13 files).** Route handlers read `request.cookies.get("bs-lang")`. Code in `lib/` throws `new AppError("errors.shopNotFound")` with a key, and the route's `catch` translates it; unknown errors fall back to `errors.generic`. Clients keep showing `json.error` unchanged.
2. **WhatsApp templates (`lib/wa.ts`).** Add a `lang` argument to `confirmMessage`, `billMessage` and `receiptMessage`, and move the text into `wa.*` dictionary keys.
   - Choose the message language with a small "Bahasa mesej" picker next to every send button.
   - The picker defaults to the customer's saved language, or the owner's screen language if none is saved.
   - The choice is not stored per customer: that would need a database change, and the Supabase setup stays as it is. The picker remembers the last language used on this phone instead (`localStorage`).
3. **Reminders (`app/api/reminder/route.ts`).** Add `zh` to the language list.
   - ILMU prompt: "Simplified Chinese as written by Malaysian Chinese, warm and polite".
   - Add a Chinese fallback template. Keep Manglish as an option.
   - Show the buttons as "BM · English · Manglish · 中文".
4. **⚠️ Safety: the tone guard (`lib/pengawal.ts`) must learn Chinese *before* `zh` reminders go live.**
   - Today's patterns are BM/English and use `\b`, which never matches between Chinese characters, so a Chinese threat would pass unchecked.
   - Add patterns without `\b`: 法庭 / 告你 / 起诉 / 律师信 (legal), 报警 / 警察 (police), 黑名单 (blacklist), 追债 / 讨债 / 大耳窿 (debt collector or Ah Long), 丢脸 / 笨蛋 / 不要再来 (shaming).
   - Return problem *codes* instead of English sentences, so the screen can show them in any language.
   - Add vitest cases for each language.
5. **Local parsing (`lib/parse-local.ts`).** Item names only accept Latin letters (`[a-zA-ZÀ-ɏ]`), so "阿明 2 面包 1 美禄 8.50" fails. Switch to `\p{L}` with the `u` flag and add that test case.
6. **ILMU with Chinese input is unverified:** Chinese handwriting OCR on Bil Kilat and Import, Chinese one-line parsing, and Chinese reminders. Test with 5–10 real samples before announcing Chinese support. If quality is poor, the screen can still be Chinese while AI reading stays limited, and the plan should say so on screen.
7. **Privacy scrub labels** (`[IC DIBUANG]`, `[NO. DIBUANG]`) go into outgoing text. Make them neutral (`[•••]`) or translate them.
8. **Helper invitation email:** out of scope. It is sent by Supabase `inviteUserByEmail` with a template in the Supabase dashboard, and the Supabase setup stays as it is.
9. **Page titles:** `generateMetadata` per locale.

### 4.4 Formatting and typography rules

- **Money:** one shared `rm(sen)` in `lib/totals.ts`, replacing the four copies in `add-debt`, `snap-bill`, `customers` and `c/[token]`. Always `RM8.50`.
- **Dates:** one `formatDate(date, lang)` using `INTL[lang]` with `dateStyle: "medium"`.
- **Numbers:** tabular lining figures (F1).
- **CJK typography (`:lang(zh)` in `globals.css`):**
  - Headings switch to a CJK sans stack: `"PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif`. Georgia stays for Latin only.
  - `letter-spacing: 0` on all headings.
  - Body `line-height: 1.7`.
  - No `text-transform: uppercase` anywhere.
- **Text length:**
  - Malay often runs 20–30 % longer than English; Chinese is much shorter.
  - Check at **320 px**: filter chips (4 columns), three-option toggles, item-row headers, bottom-bar labels, and the "Simpan & hantar untuk sah" button.
  - Prefer layouts that wrap over fixed column counts.

### 4.5 Translation workflow

1. Write `ms.ts` from today's text, fixing the copy issues in F7 and F8 at the same time.
2. Claude drafts `en.ts` and `zh.ts` from the BM source and the glossary below.
3. **Native review**, prioritising what customers see: WhatsApp templates, the customer page, and disclaimers ("bukan dokumen undang-undang", "Dah bayar bukan pengesahan bank").
   - Ideally the Chinese review is done by a Malaysian Chinese shop owner, not a mainland reader. Malaysian usage differs, e.g. 赊账, 美禄 for Milo.
4. New features add keys to all three files in the same PR; TypeScript enforces this.

### 4.6 Glossary: one word per concept, fixed across the app

Draft for native review.

| Concept | BM | EN | 中文 |
|---|---|---|---|
| Shop | Kedai | Shop | 店铺 |
| Owner / Helper | Pemilik / Pembantu | Owner / Helper | 店主 / 帮手 |
| Customer | Pelanggan | Customer | 顾客 |
| Debt (shop credit) | Hutang | Debt | 赊账 |
| Record a debt | Catat hutang | Record debt | 记赊账 |
| Bill | Bil | Bill | 账单 |
| Snap bill (photo to bill) | Bil Kilat | Snap bill | 拍照开单 |
| Receipt / Receipt code | Resit / Kod resit | Receipt / Receipt code | 收据 / 收据编号 |
| Balance | Baki | Balance | 余额 |
| Paid | Dah bayar | Paid | 已付款 |
| Pay later (bill becomes a debt) | Jadikan hutang | Make it a debt | 转为赊账 |
| Confirm / Not correct | Sahkan / Tak betul | Confirm / Not correct | 确认 / 不对 |
| Reminder | Peringatan | Reminder | 提醒 |
| Tone: gentle / normal / firm | Lembut / Biasa / Tegas | Gentle / Normal / Firm | 温和 / 普通 / 坚定 |
| Important | Penting | Important | 重要 |
| Finished / Not finished | Selesai / Belum selesai | Settled / Not settled | 已结清 / 未结清 |
| Import book | Import Buku | Import book | 导入账本 |
| Stats (Ukur) | Statistik | Stats | 统计 |
| Account | Akaun | Account | 账户 |
| About | Tentang | About | 关于 |

### 4.7 Testing

- **Type check:** `tsc` fails on any missing translation key.
- **vitest:** `pickLocale`, `fmt`, `formatDate`, `toneCheck` (BM, EN and zh patterns), `parseLocally` with Chinese items, and `wa.ts` templates per language.
- **Leftover-text sweep:** grep `app/` for common BM words in JSX (`Simpan`, `Pelanggan`, `Hutang`, `Memuat`) to catch strings that were never extracted.
- **Manual matrix:** every page × 3 languages × light/dark × 320 px and 375 px.
- **End-to-end:**
  1. The owner (screen in 中文) records a debt and sends it in BM.
  2. The customer opens `/c/<token>` on an English phone and sees English, can switch, and confirms.
  3. The owner sees the confirmation.
- **Plugins:** Behaves `/audit` + `/copy-check` and VectorLab `ux-audit`, once per language.
- **Usability test:** three shop owners, one per language, five tasks each (record debt, snap bill, record payment, send reminder, find a customer's balance). Note where they hesitate.

## 5. Combined order

**Status:**
- M1 done on 5 Dec 2026. Left on purpose for M4: the Bil Kilat `alert`, the payment `window.prompt`, and the bare receipt-code hashes on the customer page.
- M2 done on 5 Dec 2026.
- M3 done on 5 Dec 2026:
  - Login, setup and the customer page are translated, as are the page description, the WhatsApp templates (`lib/dictionaries/wa.ts`) and the user-facing server errors.
  - A "Bahasa mesej" picker sits next to the send buttons on Catat hutang, Bil Kilat and Pelanggan.
  - Left untranslated on purpose: developer-only validation errors (in English, e.g. "nickname required"; the forms check these first) and ILMU's own error text.
  - The rest of those three pages gets translated in M4.
- M4 done on 5 Dec 2026:
  - Catat hutang, Bil Kilat, Pelanggan and the customer page are reworked and fully translated.
  - New shared pieces: `app/feedback.tsx` (toast, reveal, tick), `app/sheet.tsx` (native `<dialog>`) and `app/item-rows.tsx` (stepper, remove, add).
  - Phones get the bottom bar plus a "Lagi" sheet; the desktop menu stays.
  - All motion sits behind `prefers-reduced-motion: no-preference`.
  - Saving now needs at least one item with a price.
  - Helpers panel: removal is confirmed in place. Its text stays BM until M5.
- M5 done on 5 Dec 2026:
  - Peringatan, Import Buku, Ukur, Akaun (with its helper, rename, switch and delete parts) and Tentang are translated. No BM is left on EN/ZH screens apart from shop and customer names.
  - The tone guard learned Chinese first (simplified and traditional, no `\b`). It now returns problem codes, and it checks two-character Chinese names of other customers.
  - Then `zh` reminders went on: a 中文 button, the ILMU prompt and a Chinese fallback template. The reminder language follows the message language until the owner picks one.
  - `parseLocally` accepts any script (`\p{L}`), so "阿明 2 面包 1 美禄 8.50" works.
  - The privacy scrub mark is `[•••]`. The cleanup removed `scrubForPrivacy` as unused; the merge below brought it back, because the teammates' reminder, note and import code calls it.
  - Still open: ILMU's Chinese quality (§4.3.6), native review of `en`/`zh`, and the developer-only English validation errors.
- M6, plugin audit part done on 6 Dec 2026. The audit is in `docs/audit-m6.md`; native review and the usability test are still to do, by people.
  - Fixed, must fix:
    - F1: paying more than the balance shows a warning and needs a second tap.
    - F2: a customer with no number is marked in Peringatan, and the draft offers "Salin mesej" plus a link to Pelanggan. If the clipboard is refused, the text is selected instead.
    - F3: items with no price are flagged on the review card. They show "—" on the customer page and no price in the bill message.
  - Fixed, should fix: F4–F11, F13 and F16–F23.
    - Every screen has its own `<title>`.
    - Login and setup have no menu.
    - Disputing on the customer page takes two steps.
    - ILMU-off errors are translated, and the config hint goes to the server log only.
    - Errors now say what to do next and clear when the field is edited.
    - Tap targets are at least 44 px, and the remaining transition sits behind reduced motion.
  - Fixed, copy: CC1–CC4, CB8, CB9, CE1–CE3, CZ1–CZ7, CZ13 and CZ14.
    - zh glossary: 项目 → 商品, 账簿 → 账本.
    - en: "Sign in".
  - Fixed on 6 Dec 2026, second pass:
    - F14: item rows have a visible "Kuantiti · Harga seunit (RM) · Jumlah" header. Import rows, the Pelanggan edit form and Akaun rename have visible labels.
    - F15: Pelanggan has search (name, or the number however it's typed) and sort (highest balance, or name). Each row links to that customer's own record page (balance and history, no confirm buttons). Row actions sit in one row on wide screens.
  - Dropped: F12, the first-visit chooser. By the owner's decision, the app opens in English and the header switcher changes the language (§4.2, §7.1).
  - Nice-to-haves, done on 6 Dec 2026: N1 and N3–N18 and N20.
    - Motion uses 200 and 300 ms. Two longer effects stay on purpose: the 1.8 s new-row glow and the skeleton loop.
    - Shadows are soft, with alpha below 0.08.
    - Icon buttons show a tooltip on desktop hover and focus.
    - Tone is a radio group. The reminder language is the same select as everywhere else, with Manglish added only there. The review star is a checkbox.
    - Ukur names the customer and amount and dates older events. Bil Kilat and Import explain the steps on first use. An empty filter offers "Show all".
    - The customer page header is plain text. Item buttons name the item.
    - Akaun shows a skeleton while loading and renames in place.
    - Pages use three widths (600, 780 and 1040 px). Tentang prose runs about 70 characters per line.
    - Catat hutang and Bil Kilat keep their draft in `sessionStorage`.
    - Failed loads show an error with "Try again".
    - Pelanggan has one primary button per screen and counts money entries only.
    - Tentang's technical details sit under a disclosure.
  - Kept as they are:
    - N2: weights and h1 line-height, because §1 keeps the bold Georgia identity.
    - N19: the payment sheet stays a modal, a documented exception, because F3 chose it and a receipt can't be undone.
  - Copy rows, done on 6 Dec 2026: CC5–CC7, the smaller repeats, CB5–CB7, CB10–CB17, CE8–CE12 and CZ8–CZ12.
    - Customer page buttons follow the glossary: "Ya, sahkan / Tak betul", "Yes, confirm / Not correct", "确认 / 不对".
    - The history shows one legend, and each receipt code alone in mono. The pending card uses the same short date as the history.
    - Buttons start with a verb: "Rekod bayaran", "Dah bayar, keluarkan resit" and "Jadikan hutang", with the same pattern in EN and 中文.
    - BM: "Statistik", "Ubah", "aplikasi bank", "Tangkapan skrin", "butiran bank" and "Resit disimpan kekal". "Import" stays, as the glossary has it.
    - EN headline: "Every debt written, every customer a witness." This is also the tagline on Tentang and in the page description. At 375 × 812 the home no longer scrolls.
    - 中文:
      - A space goes only between Chinese and Latin text. `fmt()` adds it around a name, so it shows "阿明你好" but "Ali 你好".
      - Lists use 、 and ×, and labels use a full-width colon.
      - 我们不保证的事.
  - Cleanup, 6 Dec 2026:
    - Removed things nothing used: `scrubForPrivacy`, the `customer.create` action, four schema types and five starter images in `public/`.
    - Exports that only their own file used are now private.
    - Akaun uses the shared `.btn` styles, so the older `mod-button` set is gone.
    - Dictionary keys that repeated another key in all three languages were merged, e.g. `nav.tabHome` into `nav.home`.
    - Akaun no longer repeats the sign-in page's "customers don't need an account" line.
    - `correction.create` is removed by the owner's decision: it had no button. The "correction" entry type, its labels and its balance rule stay, so any existing correction records still show and add up.
  - Merged with `origin/main`, 6 Dec 2026: the teammates' 11 commits, carried into `app/[lang]` and translated into BM, EN and 中文.
    - Sign-in: Google sign-in first, the email link second with a 60 s resend wait, and clear email-limit errors.
    - Home no longer forces setup: someone with no shop sees their email and "Open your own shop". Setup has "Skip for now".
    - Helper invites say whether the email went out, wasn't needed, hit the email limit or failed.
    - New Privacy policy page in all three languages, linked from home, sign-in and Tentang. It says a mistake is fixed with a new entry, since `correction.create` is gone.
    - Bil Kilat: "Or type the items yourself", items read before a failed photo are kept, and a copy-link button when there's no number. Pelanggan rows can copy the record link. Import rows can be skipped or included. Peringatan re-checks an edited draft and blocks WhatsApp while the check fails.
    - Server side: debt totals are always computed from the items, notes and imported items are scrubbed, appends retry on a seq clash, and a receipt only lowers the balance when its bill went on credit.
  - Still to do, by people: native review of every row marked Native, and the usability test.

| # | Milestone | Done when | Effort |
|---|---|---|---|
| M1 | UI quick wins (F1, F6, F7, F8, F10, F11, F13, F14) | Money reads clearly; no raw codes on screen; every empty screen offers a next step | 1–2 days |
| M2 | i18n foundation: route move, proxy rewrite, dictionaries, provider, switcher, CJK CSS, shared `rm()` / `formatDate()` | The app runs in `ms` exactly as before, and switching to `en`/`zh` changes the header and home | 2 days |
| M3 | Translate shell, home, login/setup, customer page, WhatsApp templates, server errors | A customer can complete the whole confirm flow in any language | 2–3 days |
| M4 | Interaction rework (§3), written with `t()` from the start | Bottom bar, sheet + toast, simpler Catat hutang, item stepper/remove, motion | 3–5 days |
| M5 | Remaining pages (Import, Ukur, Akaun, Tentang), `zh` reminders, **tone guard in Chinese first**, parse-local fix | No BM text left when the screen is in EN/ZH; tone-guard tests pass in three languages | 2 days |
| M6 | QA: plugin audits, native review, usability test | Review notes fixed | 2 days |

## 6. Risks

- **The proxy now does rewrite + auth.** A mistake could lock owners out or break customer links. Test login redirect, `/c/<token>`, public images and API calls first in M2.
- **The route move touches every page.** Land it alone, with no other changes, and merge any open branches first.
- **ILMU's Chinese quality is unknown** (§4.3.6). Test before promising it.
- **Tone guard:** shipping `zh` reminders before the Chinese patterns land would let threats through.
- **Mistranslated customer-facing or legal text** damages trust. Native review is required for anything a customer sees.

## 7. Decisions, with recommended defaults

1. **First-visit language:** English, with no chooser. *(Decided by the owner on 6 Dec 2026. The plan recommended a one-time chooser.)*
2. **Chinese script:** Simplified only. *(Recommended; Malaysian schools and media use Simplified.)*
3. **Remember message language per customer:** no; that needs a database change and the Supabase setup stays as it is. The picker remembers the last language used on this phone.
4. **Tamil:** not now; the structure supports adding it later.
