# ILMU evaluation — results

Run 2026-12-07T20:10:32.815Z with `npm run eval`. Inputs: tests/eval/data (lines, labelled by the team) and tests/eval/photos (synthetic photos from make_photos.py: handwriting-style fonts, not real handwriting). Totals are always computed in code from what the model read, as in the app.

These are **synthetic test sets, not pilot data**: they check the pipeline works and give a floor for accuracy. Real 555 pages and orders from the pilot shop, with the owner's consent, are the true measure.

## Parsing set — 33 one-line entries (ilmu-mini-v3.3)

| Measure | Result |
|---|---|
| Customer right | 100% (33/33) |
| Total right (computed in code from the model's items) | 100% (33/33) |
| Every item found | 100% (33/33) |
| All three right | 100% (33/33) |
| Plain-code fallback: answered / answered right | 14 / 9 |

## Billing set — 22 synthetic order photos (ilmu-vision-v1.3)

| Measure | Result |
|---|---|
| Bill total matches the hand-worked total | 100% (22/22) |
| …orders written with unit prices ("2 x roti @ 1.50") | 100% (11/11) |
| …orders written with line totals ("roti x2 = 3.00") | 100% (11/11) |
| Right number of items | 100% (22/22) |

## 555 page set — 6 synthetic pages, 42 rows (ilmu-vision-v1.3)

| Field | Right before review |
|---|---|
| customer | 95% (40/42) |
| item | 93% (39/42) |
| amount | 100% (42/42) |
| **All fields** | **96% (121/126)** |
| Paid mark | 100% (42/42) |
| Rows read / written | 42 / 42 |

## Reminder drafts — 12 drafts, 3 tones × 4 languages (ilmu-v3.1)

| Measure | Result |
|---|---|
| Pass the tone check | 100% (12/12) |
| Mention the right amount | 100% (12/12) |

| Tone | Language | Check | Draft |
|---|---|---|---|
| lembut | bm | pass | Assalamualaikum Kak Ros, harap Kak Ros sihat selalu. Ini Kedai Demo nak ingatkan baki RM47.50 ya. Terima kasih banyak Kak Ros. |
| lembut | english | pass | Hi Kak Ros, this is Kedai Demo. Just a gentle reminder about your outstanding balance of RM47.50. No rush at all. Thank you so much! |
| lembut | manglish | pass | Hai Kak Ros, harap sihat selalu. Ingatkan pasal bil Kedai Demo RM47.50 ya. Bila senang boleh je settle. Terima kasih banyak! |
| lembut | zh | pass | Kak Ros您好， 温馨提醒您， 在Kedai Demo还有一笔RM47.50的账单哦。 感谢您的支持！ |
| biasa | bm | pass | Assalamualaikum Kak Ros, ini Kedai Demo. Ini peringatan mesra untuk baki RM47.50. Bolehlah bayar bila Kak Ros senang ya. Terima kasih banyak! |
| biasa | english | pass | Hi Kak Ros, this is Kedai Demo. Just a friendly reminder for your payment of RM47.50. Thank you! |
| biasa | manglish | pass | Hai Kak Ros, ni Kedai Demo. Ingatkan pasal bil RM47.50 yang tertunggak ya. Boleh tolong settle bila free? Terima kasih banyak! |
| biasa | zh | pass | Kak Ros您好， 温馨提醒您，Kedai Demo有一笔RM47.50的未付账单。 方便的时候可以处理一下，谢谢您！ |
| tegas | bm | pass | Salam Kak Ros, ini Kedai Demo. Ingatkan tentang baki RM47.50 ya. Terima kasih banyak. |
| tegas | english | pass | Hi Kak Ros, this is Kedai Demo. Just a gentle reminder for your outstanding balance of RM47.50. Thank you! |
| tegas | manglish | pass | Hi Kak Ros, gentle reminder for your Kedai Demo payment of RM47.50. Boleh tolong settle bila free ya? Thank you! |
| tegas | zh | pass | Kak Ros您好， 温馨提醒您，Kedai Demo的账单RM47.50尚未结清。 方便时请处理，谢谢您！ |
