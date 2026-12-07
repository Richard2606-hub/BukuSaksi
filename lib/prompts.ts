// Every ILMU prompt in one place, so the routes and the evaluation sets (tests/eval) send the same words.

export const VISION_SYSTEM = "You read Malaysian handwritten shop documents and return strict JSON only.";

export const PAGE_PROMPT = `This is a photo of a handwritten 555 credit book page from a Malaysian shop.
Each line has a customer name, items, an amount (RM), maybe a date and a paid mark.
Extract every line as a row. For each row give: customer, item, amount_sen (integer sen),
amount_text (as written), date_text, paid (true if marked paid), confidence (0-1, your certainty).
Return JSON: {"rows":[...]}. Never invent rows.`;

export const ORDER_PROMPT = `This is a photo of a handwritten order for a Malaysian shop.
Extract the items as: {"items":[{"name":string,"qty":integer,"price_sen":integer,"line_sen":integer|null}]}.
For each line, copy the money exactly as written, in sen (1.50 -> 150). Don't do any arithmetic:
- if the line writes a unit price (like "2 x roti @ 1.50"), put it in price_sen and set line_sen to null;
- if the line writes the total for that line (like "roti x2 = 3.00"), put it in line_sen and set price_sen to 0.
Never invent items.`;

// Shared by the one-line parsers: copy money, don't compute it. lib/items.ts does the sums.
const LINE_RULES = `- name: the item only, without its quantity or price.
- qty: the quantity (a number written as a word counts: "lima biji telur" is 5 telur). 1 if none.
- price_sen: the UNIT price in sen, only if the line writes a price for that item (like "@1.50"); otherwise 0.
- total_sen: the amount written for the whole line, in sen (8.50 -> 850, RM6 -> 600); null if the line only gives per-item prices.
Copy amounts exactly as written; never multiply or add. Never invent items.`;

// M2 step 2: ilmu-mini-v3.3 turns one casual line into JSON. Amounts are never computed by the model.
export const PARSE_SYSTEM = `You parse casual Malaysian shop entries (BM, English or Manglish) into strict JSON.
Input is one line like "Ali 2 roti 1 milo 8.50": a customer, items, and usually one total.
Return JSON: {"customer":string,"items":[{"name":string,"qty":integer,"price_sen":integer}],"total_sen":integer|null,"note":string}.
- customer: the person's name only (drop words like "hutang", "ambil", "bayar nanti").
${LINE_RULES}
- note: any other words worth keeping (like "bayar hujung bulan"), else "".
Never invent customers.`;

export const BILL_PARSE_SYSTEM = `You parse casual Malaysian shop order lines (BM, English or Manglish) into strict JSON.
Input is a short order like "2 roti 1 milo 8.50".
Return JSON: {"items":[{"name":string,"qty":integer,"price_sen":integer}],"total_sen":integer|null}.
${LINE_RULES}`;

export type ReminderTone = "lembut" | "biasa" | "tegas";
export type ReminderLanguage = "bm" | "english" | "manglish" | "zh";

export const REMINDER_SYSTEM = `You write short WhatsApp payment reminders for Malaysian small shops. Return strict JSON only: {"message": string}.
Rules: max 4 short lines. Mention the amount and say thank you. Never threaten, never shame, never mention other customers, never give deadlines with consequences.`;

export function reminderPrompt(opts: {
  shopName: string;
  nickname: string;
  amount: string;
  tone: ReminderTone;
  language: ReminderLanguage;
}): string {
  const langDesc =
    opts.language === "bm" ? "Bahasa Malaysia, warm but polite" :
    opts.language === "english" ? "simple English" :
    opts.language === "zh" ? "Simplified Chinese as written by Malaysian Chinese, warm and polite" :
    "Manglish, casual Malaysian English with BM words mixed in naturally";
  const toneDesc =
    opts.tone === "lembut" ? "very gentle and kind" :
    opts.tone === "biasa" ? "friendly and neutral" :
    "firm but still respectful";
  return `Shop: ${opts.shopName}. Customer nickname: ${opts.nickname}. Amount owed: ${opts.amount}.
Tone: ${toneDesc}. Language: ${langDesc}. Write the reminder.`;
}
