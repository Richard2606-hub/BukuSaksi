# Evaluation sets

What the proposal (Section 14, test plan) promised, and where it lives:

| Set | Size | Labels | Runs |
|---|---|---|---|
| Reminder tone set — `data/tone.json` | 31 drafts: BM, English, Manglish, Chinese | pass, or the problem the tone check must catch | every push (`offline.test.ts`) |
| Parsing set — `data/lines.json` | 33 one-line entries: BM, English, Manglish | customer, item names, hand-worked total | written total read by code: every push; ILMU: `npm run eval` |
| Billing set — `photos/order-NN.jpg` + `orders.json` | 22 order photos (half unit prices, half line totals) | items and hand-worked total | `npm run eval` |
| 555 page set — `photos/page-NN.jpg` + `pages.json` | 6 pages, 42 rows | customer, item, amount, date, paid | `npm run eval` |
| Reminder drafts by ILMU | 3 tones × 4 languages | must pass the tone check and give the amount | `npm run eval` |

`npm run eval` calls the real models through the app's own code (`lib/ilmu-read.ts`), so it measures what an owner gets. It needs `ILMU_API_KEY` (from the environment or `.env.local`), costs a few sen a run, and never fails on a score: results are reported as measured, in `results/latest.md`.

**All of this is synthetic.** Lines and drafts were written by the team; photos are made by `make_photos.py` (handwriting-style fonts on lined paper, tilted, blurred and noisy), with made-up names and prices. Computer fonts are easier to read than real handwriting, so these scores are a floor check of the pipeline, not the accuracy a shop will see. The real measure is Stats → Reading accuracy on the pilot shop's own pages, and real photos dropped into `photos/` with labels.

## What the first run found (2026-12-08)

- **Record debt totals were wrong on 12 of 33 lines.** Given "Siti 1 minyak masak 2 gula 15.60", `ilmu-mini-v3.3` copied 15.60 onto every item, so the bill came to RM46.80. Fixed in code: the model now copies amounts without doing sums, code reads the written total from the line (`lib/items.ts writtenTotalSen`) and makes the items add up to it. Now 33 of 33.
- **2 of 22 order photos had wrong totals.** On lines written "telur x2 = 1.00", `ilmu-vision-v1.3` took the line total as the unit price. Fixed: the model reports a line total separately and code divides it. Now 22 of 22.
- **The tone check missed "Don't come to my shop again until you settle."** (it caught the BM "jangan datang lagi"). Fixed in `lib/pengawal.ts`.

The fixes were written after seeing this set, so the set now flatters them. New lines and photos the fixes have never seen are the fair check.
