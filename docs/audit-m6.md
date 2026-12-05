# Buku Saksi: M6 plugin audit (BM · EN · 中文)

Written 5 Dec 2026, for milestone M6 in `docs/plan-ui-ux-i18n.md`. This file only reports findings; nothing in the app was changed.

> **Status, 6 Dec 2026:**
> - Fixed: F1–F11 and F13–F23.
> - Dropped: F12. By the owner's decision the app opens in English, with no chooser.
> - Fixed: N1, N3–N18 and N20.
> - Kept by decision:
>   - N2: plan §1 keeps the bold Georgia identity.
>   - N19: the payment sheet stays a modal, as a documented exception.
> - Copy rows: all done, and the Native rows still need a native reader.
>   - Earlier: CC1–CC4 (which cover CB1–CB4 and CE4–CE7), CB8, CB9, CE1–CE3, CZ1–CZ7, CZ13 and CZ14.
>   - 6 Dec: CC5–CC7, the smaller repeats, CB5–CB7, CB10–CB17, CE8–CE12 and CZ8–CZ12.
> - CC7 keeps the glossary's "Tak betul / Not correct / 不对" for the second button, so the follow-up dispute question and the Pelanggan tag stay the same word.
> - See plan §5, M6.

## 0. How this was run

- **Plugins:** all three claude.ai plugins were loaded in this session:
  - UI/UX Behaves: `/audit` and `/copy-check`.
  - VectorLab UI/UX Skills: `ux-audit`, which scores its other domain skills.
  - frontend-design: loaded, but not run as its own pass. The brief named the Behaves and VectorLab passes; frontend-design's earlier findings are already in the plan.
- **App:** `next dev` on port 3000 in local mode (no Supabase, no ILMU key).
  - A server for this folder was already running there, so it was reused, not restarted.
  - `data/db.json` was backed up first and restored at the end. The `bs-lang` cookie and the page's localStorage keys were cleared at the end too.
- **Seed data, entered through the UI:**
  - Ali (with a phone number): debt RM10.90, a RM5 payment, a paid Bil Kilat bill of RM2.40, and a confirm.
  - Siti (no phone, marked Penting): debt RM6.40, disputed on the customer page.
  - 阿明 (no phone): debt RM8.50, entered as the Chinese line "阿明 2 面包 1 美禄 8.50".
- **Screens:** home, Catat hutang, Bil Kilat, Pelanggan (with the payment sheet), Peringatan, Import Buku, Ukur, Akaun, Tentang, Log masuk, Setup, and `/c/<token>` (pending, confirmed and disputed).
  - Each screen was checked in BM, EN and 中文, at 375 × 812 and at 1280 × 800.
  - Extra checks: 320 px wide in BM (the longest language), and dark-mode contrast on home, Pelanggan and the customer page.
- **Method:**
  - A probe script read each screen's text in screen order (for `/copy-check`) and measured tap targets, overflow, input font size, labels, font sizes and contrast.
  - Layout was confirmed by DOM measurements, because the in-app browser crops screenshots of the emulated viewport. Screenshots back up the colour and visual rows.
- **Where the brief wins over a plugin:**
  - VectorLab `ux-audit` says to fix hard-rule fails at once and report in chat only. The brief says to change nothing and write this file, so the fails are listed below and not fixed.
  - Behaves `/audit` found no `ui-ux-audit.json`. The Carbon example was adapted to this app; that config lives in the scratchpad and is copied in Appendix A. No config or ratchet baseline was written to the repo.

## 1. Must fix

| # | Screen | What's wrong | Fix |
|---|---|---|---|
| F1 | Pelanggan → payment sheet | Any amount is accepted. RM50 against a RM10.90 balance would record the payment and seal a receipt with no warning, and entries can't be edited or deleted afterwards. | Warn under the field when the amount is more than the balance, and ask for a second tap. Keep "Bayar penuh" as the fast path. |
| F2 | Peringatan | A customer with no WhatsApp number (Siti, 阿明) can be picked and drafted for. Then no send button appears and nothing says why, so the owner is stuck. | Mark "tiada no. WhatsApp" in the customer list. After drafting, offer "Salin mesej" plus a link to add the number in Pelanggan. |
| F3 | Catat hutang → customer page | Items with no price are saved. The local reader puts the whole amount on the last item, so the customer is asked to confirm "2 × roti RM0.00" and "3 × telur RM0.00". That record can't be changed later. | Warn on the review card when an item is RM0.00. On the customer page, show "—" instead of RM0.00 when only a line total is known. |

## 2. Behaves `/audit` (pattern counts)

The config is the Carbon example adapted to native HTML and this app's own `.btn`, `.chip` and `.sheet` classes (Appendix A). It covers `app/**/*.tsx` and `lib/dictionaries/*.ts`, minus `app/api`. A clean count only means a pattern wasn't found; it says nothing about missing states.

| Check | Behave key | Hits / files | Hits opened: real or exception |
|---|---|---|---|
| spinner | page.loading | 1 / 1 | **Real:** the Akaun Suspense fallback is a bare "Memuat…" line, not a skeleton (N13). |
| rawDataTable | table.* | 0 | n/a. Lists are `<ul>`; their states were checked by hand. |
| toggleNextToSubmit | ui-ux-form: toggles | 6 / 2 | **Mixed.** Catat hutang filter chips and "Tandakan selesai" take effect at once, so they're exceptions. The "Penting" star in the review card waits for "Simpan", so it should be a checkbox. Peringatan's tone and language buttons wait for "Draf", so they should be a radio group (N6). |
| disabledSubmit | action.blocked / field.disabled | 4 / 4 | **Exceptions:** the stepper's − at quantity 1, delete-shop's typed confirmation (Behaves action.confirmTyped), and the shop switcher while busy. **Real:** rename-shop stays disabled until 2 characters with no hint (F23). |
| okButton | action.primary | 0 | — |
| areYouSure | dialog.confirm | 0 | — |
| hiddenLabel | visible label | 4 / 2 | **Real:** the item-row name and the import-row fields use a placeholder and aria-label only. The regex misses PriceInput and the inline customer edit; both are in F14. |
| rawQueryError | page.error | 9 / 5 | **Real (3 files):** Catat hutang's debt list `.catch(() => {})` shows a failed load as "no debts". Peringatan doesn't check `res.ok`, so a failed load shows the empty state. The helpers panel returns `null` on failure, so it just disappears (N17). **Exceptions:** the quota note (optional data) and Setup (a 401 means "no shops"). |
| browserDialog (extra) | dialog.confirm / status.error | 0 | Plan F3 is done: no `alert`, `prompt` or `confirm` is left. |
| rawButtonStyle (extra) | action.primary | 7 / 4 | **Real:** Log masuk, Setup, delete-shop and the helpers panel still use the raw `mod-button … disabled:opacity-40` string instead of `.btn` (plan F12 leftovers). rename-shop, shop-switcher and sign-out use `mod-outline` variants the regex missed. |
| silentError (extra) | status.error / field.invalid | 7 / 7 | **Real:** Log masuk, Setup, rename, switch, delete, helpers and the customer page's decide error have no `role="alert"` (F9). |

There's no baseline yet, so this run has no ratchet comparison. Next step: fix F9, F14 and the rawButtonStyle hits, then save Appendix A as `ui-ux-audit.json` and these counts as the first `ui-ux-baseline.json`.

## 3. Findings: behaviour, layout, accessibility

"all" means the problem is the same in every language. The plugin keys are Behaves (B) and VectorLab (V) rule names.

| # | Screen | Lang | Plugin rule | What's wrong | Suggested fix | Severity |
|---|---|---|---|---|---|---|
| F1 | Payment sheet | all | B field.warning, action.warn; V forms | No check against the balance (see §1). | Warn above the balance and ask for a second tap. | Must fix |
| F2 | Peringatan | all | B never a dead end (H9); V empty-states | Drafting for a customer without a phone leads nowhere (see §1). | "Salin mesej" plus a link to add the number. | Must fix |
| F3 | Catat hutang, customer page | all | B field.warning | RM0.00 item lines go into the customer's record (see §1). | Warn before saving; show "—" for unknown unit prices. | Must fix |
| F4 | Peringatan | all | B status.success (plan F4); V keyboard | After "Draf peringatan" the draft isn't brought into view. At 375 × 812 "Buka WhatsApp" sits under the bottom bar (744–792 px against the bar at 751–812), and focus falls to `<body>`. | Use `useReveal` on the draft card, as Catat hutang does. | Should fix |
| F5 | Peringatan | all | B status.warning | Without ILMU (or once the reminder quota runs out), the template ignores tone (Biasa and Tegas give the same text) and "Manglish" gives BM. The API sends `source` and `notice`, but the page shows neither. | Show "Templat asas (tanpa ILMU)" like Catat hutang's source badge, and show `notice`. | Should fix |
| F6 | Ukur | all | correctness | "Peringatan didraf" stayed 0 after four template drafts, because only ILMU drafts call `logUsage`. | Log template drafts too, or relabel the tile "Draf ILMU". | Should fix |
| F7 | `/c/<token>` | all | B action.undo / action.confirm | "Tak betul" (and "Ya, betul") is one tap and permanent. A mis-tap files a dispute with no way back, and the customer can't say what's wrong. | A ~10 s undo before sealing, or a second step for "Tak betul" with an optional reason. | Should fix |
| F8 | `/c/<token>`, payment sheet, Peringatan | all | V keyboard (focus); B form.submitting | Focus falls to `<body>` after confirming or disputing, after recording a payment in the sheet, and after drafting. `disabled={busy}` on the pressed button also drops focus. | Move focus to the result: the status card, or the sheet's success heading. Use `aria-disabled` while busy. | Should fix |
| F9 | Log masuk, Setup, Akaun parts, `/c/<token>` | all | B status.error, field.invalid | Error lines have no `role="alert"`, and fields have no `aria-invalid` or `aria-describedby`, so screen readers stay silent. Catat hutang and the sheet already do this right. | Copy the Catat hutang pattern. | Should fix |
| F10 | Log masuk, Setup | all | B stable frame / action.hidden | Signed-out visitors see the shop's bottom bar (phone) and ☰ menu (desktop), and every link loops back to login. | Hide shop navigation on these two pages. | Should fix |
| F11 | All | all | B page title (WCAG 2.4.2) | Every page's `<title>` is "Buku Saksi", so tabs, history and screen readers can't tell screens apart. Plan §4.3.9 asked for per-locale titles; only the description was done. | `generateMetadata` per page, e.g. "Catat hutang · Buku Saksi". | Should fix |
| F12 | Home, Log masuk | all | plan §4.2, §7.1 | No first-visit language chooser. With no `bs-lang` cookie, both pages simply open in BM. | Add the one-time "Pilih bahasa · Choose language · 选择语言" chooser. | Should fix |
| F13 | Header (every page) | all | V viewports; B 16 px inputs | The language `<select>` uses 14 px text, so iOS zooms in when it's tapped. All other inputs are 16 px. | `font-size: 16px` on `.lang-switch`. | Should fix |
| F14 | Item rows, Import rows, Pelanggan edit, Akaun rename | all | V labels; audit hiddenLabel | Item name, quantity and price, the import row fields and the inline customer edit have no visible label (placeholder or aria-label only). Rename uses an `sr-only` label. | One visible header row above the item rows ("Item · Kuantiti · Harga seunit"), and visible labels in the edit form. | Should fix |
| F15 | Pelanggan | all | V page-patterns (List); B table.filtered | No search and no sort, and the owner can't open a customer's history. KPI tiles sit above the list. At 1280 the list is 1040 px wide with full-width buttons in every row. | Search by name or phone; sort by balance; row → that customer's record; on wide screens, row actions inline. | Should fix |
| F16 | Pelanggan | all | B (H2: match the real world) | "Hari ini / Minggu ini / Bulan ini" show RM17.30 while "Jumlah belum bayar" shows RM12.30. The tiles count new debt but don't say so. | Label them "Hutang baharu hari ini" and so on, or drop them (V: no KPI strip on a list). | Should fix |
| F17 | Bil Kilat | all | B action.primary | After "Dah bayar" the card has two green primary buttons: the old "Hantar bil di WhatsApp" and "Hantar resit di WhatsApp". | Hide or demote the bill link once the receipt exists. | Should fix |
| F18 | Bil Kilat, Import, Ukur | all (English text) | V errors (no raw codes); B page.error | With ILMU off, owners read "ILMU_API_KEY not set — add it to .env.local…" in English on BM and 中文 screens. Import then has no manual path. Ukur says "set ILMU_API_KEY dalam .env.local". | A translated owner message ("Bacaan foto belum tersedia — taip item sendiri"), with the config hint in server logs only. Import: offer manual entry, or link to Catat hutang. | Should fix |
| F19 | Several | all | V errors (recovery) | Errors with no next step: "Ralat" (login send, customer decide), "Pautan tidak sah." (customer page), "Gagal memuat." (Ukur), "Tiada baris dikesan." (Import), "Gagal baca imej.". | Add the way out, e.g. "Minta pautan baharu daripada kedai", "Muat semula", "Cuba foto yang lebih terang". | Should fix |
| F20 | Payment sheet, Bil Kilat | all | B copy matches the control | The safety note "Dah bayar: hanya tekan selepas…" sits under "Rekod bayaran" in the sheet, where no "Dah bayar" button exists. | Name the sheet's own button, or drop the prefix (rewrite CC2). | Should fix |
| F21 | Catat hutang list, home, header | all | V viewports (44 px targets) | Star toggles are 40 × 44; the header "Buku Saksi" link is 180 × 38; the home "Tentang / 关于" link is 40 px wide. | `min-width` and `min-height` of 44 px. | Should fix |
| F22 | Catat hutang | all | V reduced-motion | The `details.debt-list > summary::after` transition (`module.css:110`) runs outside the `no-preference` query. | Move it inside the media query. | Should fix |
| F23 | Log masuk, Setup, Catat hutang, Akaun rename | all | V forms (errors clear on edit; submit stays clickable) | The email, shop-name and empty-line errors stay up while the user types the fix. Rename is disabled until 2 characters, with no hint. | Clear the error on change, as the payment sheet does. Keep Rename enabled and show the message. | Should fix |
| N1 | Global CSS | all | V motion | `.row-new` animates `background-color` for 1.8 s. `unfold` (260 ms) and `draw` (420 ms) aren't on the 100/150/200/300 scale. | Move to tokens, or keep as a deliberate choice. | Nice to have |
| N2 | Global CSS | all | V typography | Four weights (400/500/600/700, max allowed 600), and h1 line-height 1.03–1.06 (wants 1.1–1.25). This clashes with plan §1's bold Georgia identity. | Owner's call; the plan says to keep the identity. | Nice to have |
| N3 | Menu, toast, home cards | all | V colour-palette | Shadow alpha is 0.125 on the menu and 0.2 on the toast; the home card hover uses a hard 3 px shadow. | Alpha below 0.08 with a 1 px border first. | Nice to have |
| N4 | Pelanggan | all | V colour-palette 60-30-10 | At 375 px the dark-green balance card plus a green primary button per customer push the accent well past 10 % (screenshot estimate about 20–25 %). | Make the per-row "Dah bayar" secondary, so there's one primary per screen. | Nice to have |
| N5 | Icon buttons | all | V icon-buttons | The star, the sheet ×, the theme toggle and the photo × have no tooltip. | Tooltips on desktop hover and focus. | Nice to have |
| N6 | Peringatan, Catat hutang | all | B toggles; V keyboard (ARIA roles) | Pick-one groups (tone, reminder language) use `aria-pressed`; the review-card star waits for Save. | Radio group, and a checkbox for the star. | Nice to have |
| N7 | Peringatan | all | B consistency (H4) | "Bahasa mesej" is a 4-button group (BM · English · Manglish · 中文) here but a select (BM · EN · 中文) everywhere else. | Use one control and one set of names; keep Manglish as a reminder-only option. | Nice to have |
| N8 | Ukur | all | V empty-states; B date | A new shop shows the "Acara terkini" heading with nothing under it. Event times have no date ("10:57 PTG") and don't say who or how much. | An empty line; dates for events older than today; name and amount. | Nice to have |
| N9 | Bil Kilat, Import | all | V empty-states (first use) | A first visit shows only a photo button. | One sentence: photo → items → bill → WhatsApp. | Nice to have |
| N10 | Catat hutang | all | V empty-states (filtered zero) | "Tiada hutang dalam tapisan ini." has no way back. | A "Tunjuk semua" button. | Nice to have |
| N11 | `/c/<token>` | all | B stable frame | The header "Buku Saksi" links to the owner home, with "Log masuk", which is a dead end for a customer. | Plain text, or a link back to the record. | Nice to have |
| N12 | Item rows | all | V labels (a11y names) | "Kurangkan satu / Tambah satu" don't name the item; removing an empty row reads "Buang Nama item". | "Tambah satu roti"; "Buang baris". | Nice to have |
| N13 | Akaun | all | B page.loading; audit spinner | The Suspense fallback is plain "Memuat…" text. | A skeleton, as on the other pages. | Nice to have |
| N14 | All at 1280 | all | V spacing (container width) | Content width varies by page: 540, 620, 780, 860, 1040 and 1152 px. Tentang lines run about 100 characters (wants 65–75). | Two or three width tokens; prose at about 70ch. | Nice to have |
| N15 | Catat hutang, Bil Kilat | all | V defaults (draft persistence) | Leaving the page loses a parsed review card or picked photos. | Keep the draft in `sessionStorage`. | Nice to have |
| N16 | Akaun rename | all | V surfaces (no layout shift) | The edit box opens under the name and pushes the rest down. Code only: Supabase is off locally. | Edit in place. | Nice to have |
| N17 | Akaun helpers, Catat hutang, Peringatan | all | B page.error; audit rawQueryError | Failed loads look like empty data (see §2). | An error line with "Cuba lagi". | Nice to have |
| N18 | Pelanggan | all | B (H2) | "4 catatan" counts the confirm as an entry. | Count money entries only. | Nice to have |
| N19 | Payment sheet | all | V surfaces (<10 s → inline) | A modal for a single field. Recommend keeping it as a documented exception: plan F3 chose it, and the receipt can't be undone. | None; record the exception. | Nice to have |
| N20 | Tentang | all | plan F7 | SHA-256, canonical JSON, Web Crypto and model names are in the main text. | Move them under a "Butiran teknikal" disclosure. | Nice to have |

## 4. VectorLab `ux-audit`

Scope: all twelve screens. No `.ux-profile.md` exists, so the catalog defaults apply (Stripe aesthetic, default ban list, WCAG 2.1 AA, 44 px targets). The skills came from the plugin install, since there's no project skill folder.

### Hard gate

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Banned anti-aesthetics | Pass | No glassmorphism, gradients, neon or cartoon empty states. The status pills on Pelanggan carry real status (B status.tag), not decoration. Emoji used as icons in Akaun (🔐 👥 🇲🇾) and on login (📬) are noted, not banned. |
| 2 | Modal where inline was required | Fail (exception) | The payment sheet holds one field (N19). Recommend keeping it. |
| 3 | Single-field rename without shift | Fail (code) | Akaun rename pushes content down (N16). Not seen live. |
| 4 | Destructive actions confirmed | Pass | Delete shop needs the typed name; helper removal is confirmed in place. |
| 5 | Copy verb-first, no blame | Fail (minor) | No blame anywhere. "Dah bayar (rekod bayaran)", "Paid (record payment)" and "已付款（记录付款）" start with a state, not a verb (CB10, CE9). |
| 6 | Validation on blur, cleared on edit | Fail | Validation runs on submit, and errors don't clear while typing (F23). |
| 7 | Motion tokens and reduced motion | Fail | `background-color` animation and off-token durations (N1); one transition outside the media query (F22). |
| 8 | Named page pattern matched | Fail on Pelanggan | Patterns: home is Dashboard; Catat hutang, Bil Kilat, Peringatan, Import, Log masuk and Setup are Form; Pelanggan is List; Ukur is Dashboard; Akaun is Settings; Tentang is a content page; `/c/<token>` is Detail. Pelanggan breaks List: no search, KPI tiles above the list, no row → detail (F15). |
| 9 | No overflow at 375; chrome collapsed; hit targets | Fail (minor) | `scrollWidth` equals the viewport on every screen at 320, 375 and 1280, in all three languages, and the bottom bar replaces the menu on phones. Some targets are under 44 px (F21). |
| 10 | Visual finish | Fail on Pelanggan at 1280 | No search on a wide list, and full-width 1040 px buttons in each row. The other lists sit in bordered cards (L1). |

### Domain skills

| Skill | Result | Evidence |
|---|---|---|
| spacing | Fail | Inconsistent containers; prose wider than 75ch (N14). |
| typography | Fail | Four weights including 700 (N2). Computed sizes pass: body 16 px, nothing under 12 px (bottom bar labels are 12 px). |
| colour-palette | Fail | Accent over 10 % on Pelanggan (N4); shadows (N3). One accent hue: pass. |
| anti-slop | Pass | See gate 1. |
| viewports | Fail (minor) | Targets (F21); 14 px select (F13). Overflow: pass. |
| page-patterns | Fail | Pelanggan (F15). |
| surfaces | Fail | Rename shift (N16); sheet exception (N19). Focus restore after closing the sheet: pass (checked live). |
| forms | Fail | F23; F1 and F3 (no warnings). |
| keyboard | Fail | Focus lost after async actions (F8). `:focus-visible` outlines exist (`module.css:31`, `home.css:56`); the native `<dialog>` traps focus, closes on Esc and restores focus. |
| icon-buttons | Fail (low value on touch) | N5; star not square (F21). |
| defaults | Fail (heuristic) | Message language and tone are remembered (pass); form drafts are not kept (N15). |
| verbs | Fail (minor) | CB10, CE9. |
| errors | Fail | F18, F19. |
| labels | Fail | F14. |
| loaders | Pass, with one note | Skeletons on Pelanggan, Peringatan, Ukur and `/c/<token>`; busy verbs ("Membaca…"). The Akaun text fallback (N13) and the missing 100 ms delay are notes. |
| empty-states | Fail | N8, N9, N10. Pelanggan and Peringatan empty states pass. |
| motion | Fail | N1. |
| transitions | Pass | The sheet is a fixed overlay, so nothing reflows; Esc works while it opens. |
| reduced-motion | Fail (one leak) | F22. Everything else sits under `no-preference`. |

### Visual and unproven

- Screenshots taken: Pelanggan with the payment sheet at 375, and Pelanggan at 1280 (中文). Every other visual row was scored from DOM measurements plus those screenshots.
- Unproven:
  - The full Tab order on every screen wasn't walked; focus was checked after the key actions only.
  - The Supabase parts of Akaun (rename, helpers, switcher, delete) were reviewed from code only.
  - ILMU results (OCR rows, AI parse, AI reminders) couldn't be seen without a key.
  - The contrast probe compares text with its nearest solid background, so it can miss text over images. It found no failures in light or dark mode.

## 5. Copy and translation

Rows marked **Native** need a native speaker to judge; the suggestion is a draft. For 中文, the stutter rule counted two-character words, since the "four letters" rule doesn't map to Chinese.

### 5.1 `/copy-check` rewrites (before → after)

Each "after" was checked again with the same rule and has no word three times within four lines.

**CC1. Pelanggan, empty state**

| | BM | EN | 中文 (Native) |
|---|---|---|---|
| Before | Pelanggan / Belum ada pelanggan. / Pelanggan muncul di sini selepas hutang atau bil pertama mereka dicatat. Anda juga boleh import halaman buku 555 lama. | Customers / No customers yet. / Customers appear here after their first debt or bill is recorded. You can also import pages from an old 555 book. | 顾客 / 还没有顾客。/ 顾客的第一笔赊账或账单记下后，就会出现在这里。你也可以导入旧 555 账簿的页面。 |
| After | Pelanggan / Belum ada sesiapa lagi. / Nama muncul di sini selepas hutang atau bil pertama dicatat. Boleh juga import halaman buku 555 lama. | Customers / Nobody here yet. / Names appear after their first debt or bill. You can also import pages from an old 555 book. | 顾客 / 这里还是空的。/ 第一笔赊账或账单记下后，名字就会出现在这里。也可以导入旧账本的页面。 |

**CC2. Payment sheet** (also fixes F20)

| | BM | EN | 中文 (Native) |
|---|---|---|---|
| Before | Rekod bayaran · Ali / Bayaran diterima (RM) / Bayar penuh RM10.90 / Rekod bayaran / Dah bayar: hanya tekan selepas semak aplikasi bank/e-wallet sendiri. | Record payment · Siti / Payment received (RM) / Paid in full RM6.40 / Record payment / Paid: only tap after checking your own bank or e-wallet app. | 记录付款 · 阿明 / 收到的付款（RM）/ 全额付款 RM8.50 / 记录付款 / 已付款：请先查看你自己的银行或电子钱包应用再按。 |
| After | Rekod bayaran · Ali / Jumlah diterima (RM) / Penuh: RM10.90 / Simpan & keluarkan resit / Tekan selepas semak aplikasi bank atau e-wallet anda. | Record payment · Siti / Amount received (RM) / Full balance: RM6.40 / Save & issue receipt / Tap only after checking your bank or e-wallet app. | 记录付款 · 阿明 / 收到金额（RM）/ 全额：RM8.50 / 保存并开收据 / 请先在银行或电子钱包应用核对再按。 |

**CC3. Catat hutang saved, no phone number**

| | BM | EN | 中文 (Native) |
|---|---|---|---|
| Before | Salin pautan pengesahan / Tiada nombor WhatsApp — hantar pautan ini kepada pelanggan secara lain. / Pautan sah: http… / Pautan kekal pelanggan: http… | Copy confirmation link / No WhatsApp number — send this link to the customer another way. / Confirmation link: http… / Customer's permanent link: http… | 复制确认链接 / 没有 WhatsApp 号码，请用其他方式把链接发给顾客。/ 确认链接：http… / 顾客永久链接：http… |
| After | Salin pautan pengesahan / Tiada nombor WhatsApp — hantar sendiri melalui SMS atau aplikasi lain. / Untuk disahkan: http… / Rekod kekal pelanggan: http… | Copy confirmation link / No WhatsApp number — send it yourself by SMS or another app. / To confirm: http… / Customer's permanent record: http… | 复制确认链接 / 没有 WhatsApp 号码，请用短信或其他应用自己发送。/ 确认用：http… / 顾客永久记录：http… |

**CC4. Log masuk**

| | BM | EN | 中文 (Native) |
|---|---|---|---|
| Before | Log masuk pemilik / Pautan log masuk dihantar ke emel anda. / Emel / Hantar pautan log masuk / Tiada kata laluan. Pelanggan tidak perlu log masuk — pautan WhatsApp sahaja cukup. | Owner log in / We email you a sign-in link. / Email / Send sign-in link / No password. Customers never sign in — the WhatsApp link is all they need. | 店主登录 / 登录链接会发到你的电邮。/ 电邮 / 发送登录链接 / 不需要密码。顾客不必登录，有 WhatsApp 链接就够了。 |
| After | Log masuk pemilik / Tiada kata laluan: kami emelkan pautan kepada anda. / Emel / Hantar pautan / Pelanggan tak perlu akaun — WhatsApp sudah cukup. | Owner sign-in / No password: we email you a link. / Email / Send link / Customers don't need an account — WhatsApp is enough. | 店主登录 / 不需要密码：我们会把链接发到你的电邮。/ 电邮 / 发送链接 / 顾客不用账户，有 WhatsApp 就够了。 |

**CC5. Setup**

| | BM | EN | 中文 (Native) |
|---|---|---|---|
| Before | Sediakan kedai anda / Kedai baharu bermula kosong. Anda akan menjadi pemiliknya, … pemilik kedai tambah emel anda … / Nama kedai / Mula guna Buku Saksi / Anda boleh tukar nama kedai, tambah pembantu dan tukar antara kedai di Akaun. | Set up your shop / A new shop starts empty. You will be its owner, … ask the shop owner … / Shop name / Start using Buku Saksi / You can rename the shop, add helpers and switch shops in Account. | 设置你的店铺 / 新店铺从空白开始。你将成为店主，… / 店铺名称 / 开始使用 Buku Saksi / 你可以在「账户」修改店名、加入帮手和切换店铺。 |
| After | Sediakan kedai anda / Anda pemiliknya. Ia bermula kosong; hanya anda dan pembantu yang anda tambah boleh melihatnya. Dijemput sebagai pembantu? Minta pemilik tambah emel anda di Akaun. / Nama / Mula guna Buku Saksi / Nama, pembantu dan kedai lain boleh diubah kemudian di Akaun. | Set up your shop / You'll be the owner. It starts empty, and only you and the helpers you add can see it. Invited as a helper? Ask the owner to add your email in Account. / Name / Start using Buku Saksi / Change the name, helpers or other shops later in Account. | 设置你的店铺 / 你会是店主。它从空白开始，只有你和你加入的帮手看得到。是被邀请的帮手？请店主在「账户」加入你的电邮。/ 名称 / 开始使用 Buku Saksi / 名称、帮手和其他店之后都可以在「账户」修改。 |

**CC6. Bil Kilat, receipt sealed**

| | BM | EN | 中文 |
|---|---|---|---|
| Before | Resit dimeterai / Kod resit: B4D1F535 / Hantar resit di WhatsApp | Receipt sealed / Receipt code: … / Send receipt on WhatsApp | 收据已封存 / 收据编号：… / 用 WhatsApp 发送收据 |
| After | Resit dimeterai / Kod: B4D1F535 / Hantar di WhatsApp | Receipt sealed / Code: … / Send on WhatsApp | 收据已封存 / 编号：… / 用 WhatsApp 发送 |

**CC7. Customer page, the confirm question** (Native in all three; the glossary fixes "Sahkan / Tak betul")

| | BM | EN | 中文 |
|---|---|---|---|
| Before | Adakah jumlah ini betul? / Ya, betul / Tak betul | Is this amount correct? / Yes, correct / Not correct | 这个金额对吗？/ 对，没错 / 不对 |
| After | Adakah jumlah ini betul? / Ya, sahkan / Tak, ada silap | Is this amount correct? / Yes, confirm / No, something's wrong | 金额没错吗？/ 确认 / 有错 |

**Smaller stutters** (Nice to have):
- The customer page history repeats "Kod resit:" on every row ("resit" three times in five lines). Show the code alone in mono, with one legend.
- Peringatan's empty state uses berhutang / hutang baharu / Catat hutang.
- In 中文, the customer page after "核对记录" uses 记录 four times (heading, button, result).
- The 中文 button "已付款（记录付款）" repeats 付款 inside one button.

### 5.2 BM

| # | Screen | Problem | Suggestion | Severity | Native |
|---|---|---|---|---|---|
| CB1 | Pelanggan empty | Stutter (CC1). | CC1 | Should fix | |
| CB2 | Payment sheet | Stutter, and the note names a button that isn't there (CC2). | CC2 | Should fix | |
| CB3 | Catat hutang saved | "pautan" four times (CC3). | CC3 | Should fix | |
| CB4 | Log masuk | "log masuk" four times, "pautan" three times (CC4). | CC4 | Should fix | |
| CB5 | Setup | "kedai" five times (CC5). | CC5 | Nice to have | |
| CB6 | Bil Kilat | Stutter on the receipt (CC6); "bayar" three times on the bill card (two buttons plus the note). | CC6; the note fix from CC2. | Nice to have | |
| CB7 | `/c/<token>` | "betul" three times (CC7). | CC7 | Nice to have | Yes |
| CB8 | WhatsApp text | Customer-facing BM uses English: the balance nudge says "Boleh **settled** bila-bila masa" (also ungrammatical), and the fallback reminder says "Bila senggang boleh **settle** ye". | "Boleh jelaskan bila-bila masa" / "Bila senang, boleh jelaskan ya". | Should fix | Yes |
| CB9 | Peringatan | "Semak nada lulus — tiada ugutan, memalukan atau pelanggan lain." The list doesn't parse. | "…tiada ugutan, tiada kata yang memalukan, tiada nama pelanggan lain." | Should fix | Yes |
| CB10 | Pelanggan | "Dah bayar (rekod bayaran)" repeats the stem and starts with a state. | "Rekod bayaran", or keep the glossary's "Dah bayar" alone. | Nice to have | Yes |
| CB11 | Pelanggan, nav | "Import Buku" (nav and title) against "Import buku 555" (empty-state button). | Use one name. | Nice to have | |
| CB12 | Several | Loanwords: "Edit maklumat pelanggan", "app bank", "Screenshot", "detail bank", "Import". | Possibly "Ubah", "aplikasi bank", "Tangkapan skrin", "butiran bank"; check what shop owners actually say. | Nice to have | Yes |
| CB13 | Ukur | "Ukur" doesn't say what the screen is (EN says "Stats"). | "Statistik" or "Ringkasan". | Nice to have | Yes |
| CB14 | Bil Kilat, `/c/<token>` | "Resit dimeterai" and "dimeterai" may be jargon to owners and customers. | "Resit disimpan kekal". | Nice to have | Yes |
| CB15 | Tentang | "Pengesahan membuktikan seseorang dengan mesej WhatsApp menekan — bukan siapa mereka." is hard to read. | "Pengesahan hanya membuktikan pemegang mesej WhatsApp itu menekan butang — bukan siapa dia." | Nice to have | Yes |
| CB16 | `/c/<token>` (also EN) | "5 Disember 2026" on the pending card against "5 Dis 2026" in the history. | One format. | Nice to have | |
| CB17 | Akaun (all languages) | "🇲🇾 Pangkalan data di Singapura" puts a Malaysian flag on a Singapore fact, and Windows shows the flag as the letters "MY". | 🔒 or no emoji. | Nice to have | |

### 5.3 English

| # | Screen | Problem | Suggestion | Severity | Native |
|---|---|---|---|---|---|
| CE1 | Pelanggan | "1 entries": the plural is wrong. | "Entries: 1" (neutral wording, per plan §4.2). | Should fix | |
| CE2 | Peringatan | "Tone check passed — no threats, shaming or other customers." | "…no threats, no shaming, no other customers' names." | Should fix | |
| CE3 | Home, Log masuk | "Log in" (home), "Owner log in" (title) and "sign-in link" (body) all appear. | Pick one: "Sign in". | Should fix | |
| CE4 | Log masuk | Stutter: sign-in three times, link three times (CC4). | CC4 | Should fix | |
| CE5 | Payment sheet | "payment" three times; "Paid in full RM6.40" reads like a status, not an action (CC2). | CC2 | Should fix | |
| CE6 | Catat hutang saved | "link" four times (CC3). | CC3 | Should fix | |
| CE7 | Pelanggan empty | "Customers" three times (CC1). | CC1 | Should fix | |
| CE8 | Setup | "shop" four times (CC5). | CC5 | Nice to have | |
| CE9 | Pelanggan, Bil Kilat | "Paid (record payment)", "Paid (issue receipt)", "Pay later (becomes a debt)" are states with explanations in brackets. | "Record payment"; "Mark paid & issue receipt"; "Make it a debt". | Nice to have | |
| CE10 | Home, Tentang | Two versions of the tagline: "Every debt written down, every customer a witness." and "Debts recorded, customers as witnesses." | Use one. | Nice to have | |
| CE11 | Home at 375 | The EN headline adds a line: the page is 824 px tall in an 812 px viewport, so it scrolls 12 px (BM and 中文 fit). | Shorter headline, or a smaller clamp. | Nice to have | |
| CE12 | `/c/<token>` | "correct" three times (CC7). | CC7 | Nice to have | |

### 5.4 中文

| # | Screen | Problem | Suggestion | Severity | Native |
|---|---|---|---|---|---|
| CZ1 | Catat hutang | The placeholder example is in Malay: "例如：Ali 2 roti 1 milo 8.50". | "例如：阿明 2 面包 1 美禄 8.50" (the parser handles it since M5; checked live). | Should fix | Yes |
| CZ2 | Item rows, Bil Kilat | 项目名称 / 添加项目 / 核对项目: 项目 reads as "project" or "entry" more than goods. | 商品 or 物品. | Should fix | Yes |
| CZ3 | Pelanggan | The disputed tag reads just "不对"; the counter reads "1 笔重要". | "有争议" or "顾客说不对"; "1 笔标为重要". | Should fix | Yes |
| CZ4 | Glossary | 账簿 and 账本 are mixed: "导入 555 账簿" (empty-state button), "像 555 账簿一样写一行", nav "导入账本", Tentang "555 账本". The glossary says 账本. | Use 账本 everywhere. | Should fix | |
| CZ5 | Payment sheet | 付款 five times, including "已付款（记录付款）" (CC2). | CC2 | Should fix | Yes |
| CZ6 | Log masuk | 登录 four times, 链接 three times (CC4). | CC4 | Should fix | |
| CZ7 | Catat hutang saved | 链接 four times (CC3). | CC3 | Should fix | |
| CZ8 | Several | Spacing around names is inconsistent: "已记下 阿明 的赊账 RM8.50" and "阿明 的记录" have spaces; the reminder template writes "Ali你好" with none, the balance nudge "Ali 你好" with one. | A space only between Latin and CJK text, never around a Chinese name. | Nice to have | Yes |
| CZ9 | Catat hutang list, `/c/<token>`, Peringatan | ASCII punctuation in Chinese text: "面包 x2, 美禄 x1" and "阿明: RM8.50". | "面包 ×2、美禄 ×1"; "阿明：RM8.50". | Nice to have | |
| CZ10 | Pelanggan empty, Setup, `/c/<token>` | Stutters: 顾客 ×3 (CC1), 店铺 ×4 (CC5), 记录 after the check. | CC1, CC5 | Nice to have | |
| CZ11 | `/c/<token>` | 对 three times in the confirm question (CC7). | CC7 | Nice to have | Yes |
| CZ12 | Tentang | "我们不声称的事" reads stiff. | "我们不保证的事" or "本应用不做的事". | Nice to have | Yes |
| CZ13 | Payment sheet | "请输入多于 RM0 的金额。" | "请输入大于 RM0 的金额。" | Nice to have | Yes |
| CZ14 | Reminder template | "不急，方便时再来就好" assumes the customer pays in person. | "不急，方便时再还就好。" | Nice to have | Yes |

Left as they are, on purpose (not findings): developer-only API validation errors in English (e.g. "line required"), ILMU's own error text, the English placeholder "owner@myshop.com" in 中文, and "Manglish" as a reminder language.

## 6. What passed

- No page-level horizontal overflow at 320, 375 or 1280 px in any language, and the bottom bar labels fit at 320 px in BM.
- 中文:
  - Headings switch to PingFang SC with `letter-spacing: 0`, and body line-height is 1.7.
  - `<html lang="zh-Hans">` is set.
  - The Chinese debt line parsed correctly (阿明 · 面包 ×2 · 美禄 ×1).
- Customer links keep the message language: `/zh/c/<token>` opened a Chinese page, and reloading a spent confirm link still shows the record.
- The payment sheet:
  - Puts focus in the amount field when it opens.
  - Shows an inline error when the amount is empty or zero.
  - Closes on Esc and returns focus to "Dah bayar".
- Every pressed button shows a busy verb, and success toasts are announced in a live region. Catat hutang and Bil Kilat scroll the result into view and focus it.
- Skeletons replace "Memuat…" on Pelanggan, Peringatan, Ukur and the customer page.
- Empty states on Pelanggan and Peringatan say what's happening and offer a next step.
- No `window.alert`, `prompt` or `confirm` is left.
- No contrast failures found in light or dark mode, and no text under 12 px.

## Appendix A: Behaves audit config used

Adapted from the plugin's `audit-config.carbon-react.json`. It was not written to the repo; save it as `ui-ux-audit.json` to run the ratchet.

```json
{
  "include": ["app/**/*.tsx", "lib/dictionaries/*.ts"],
  "exclude": ["app/api/**"],
  "checks": {
    "spinner": { "behave": "page.loading / table.loading", "pattern": ">\\{t\\.common\\.loading\\}<|animate-spin|\\bspinner\\b", "fix": "Skeleton shaped like the area inside aria-busy" },
    "rawDataTable": { "behave": "table.*", "pattern": "<table\\b", "fix": "Check empty / noResults / loadError by hand" },
    "toggleNextToSubmit": { "behave": "ui-ux-form: toggles", "pattern": "aria-pressed=\\{", "with": "btn btn-primary", "fix": "A choice committed later by a primary button is a checkbox or radio group" },
    "disabledSubmit": { "behave": "action.blocked / field.disabled", "pattern": "<button\\b(?=(?:[^<>]|=>)*?\\bdisabled=\\{(?!busy\\}|checking\\}|paying\\.busy\\}))", "fix": "Disabled only while sending; otherwise say what is missing" },
    "okButton": { "behave": "action.primary", "pattern": ">\\s*OK\\s*</button>|\"(?:OK|Ok)\"", "fix": "Verb + noun" },
    "areYouSure": { "behave": "dialog.confirm", "pattern": "(?i)are you sure|adakah anda pasti|anda pasti\\?|你确定|确定要", "fix": "Question with the object, consequence in the text" },
    "hiddenLabel": { "behave": "ui-ux-form: visible label", "pattern": "<(?:input|textarea)\\b(?=(?:[^<>]|=>)*?\\baria-label=)(?=(?:[^<>]|=>)*?\\bplaceholder=)|<PriceInput\\b(?=(?:[^<>]|=>)*?\\blabel=)(?!(?:[^<>]|=>)*?\\bid=)", "fix": "Show the label; a placeholder is not a label" },
    "rawQueryError": { "behave": "page.error / page.noAccess", "pattern": "\\.catch\\(\\(\\)\\s*=>\\s*\\{\\s*\\}\\)|r\\.ok \\? r\\.json\\(\\) : null|if \\(!res\\.ok\\) return;|\\.then\\(\\(r(?:es)?\\) => r(?:es)?\\.json\\(\\)\\)", "fix": "Keep a load error apart from empty data; offer Try again" },
    "browserDialog": { "behave": "dialog.confirm / status.error", "pattern": "\\b(?:window\\.)?(?:alert|confirm|prompt)\\(", "fix": "Use Sheet, toast or an inline error" },
    "rawButtonStyle": { "behave": "action.primary / action.pending", "pattern": "mod-button py-3 font-semibold disabled:opacity-40|mod-danger-button[^\"]*disabled:opacity-40|mod-button px-4 font-medium disabled:opacity-40", "fix": "Use .btn classes (plan F12)" },
    "silentError": { "behave": "status.error / field.invalid", "pattern": "<p className=\"mod-error-text[^\"]*\">\\{(?:error|json\\.error)", "fix": "role=\"alert\" or aria-describedby on the field" }
  }
}
```

Search with ripgrep in PCRE2 multiline mode (`rg -U --pcre2 -c`). For a check with `with`, count a file only when it also contains that text.
