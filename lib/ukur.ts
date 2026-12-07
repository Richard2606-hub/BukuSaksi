// M9 Ukur: the measures behind the proof of use, in plain code so they can be tested.

// ---------- reading accuracy (M1) ----------
// Share of fields the vision model had right before the owner's review, counted on the rows
// the owner kept. The date is not compared: the review table doesn't let the owner change it.

export const ACCURACY_FIELDS = ["customer", "item", "amount"] as const;
export type AccuracyField = (typeof ACCURACY_FIELDS)[number];
export type FieldTally = Record<AccuracyField, { correct: number; total: number }>;

export interface ReadRow { customer?: unknown; item?: unknown; amount_sen?: unknown }

const sameText = (a: unknown, b: unknown) =>
  String(a ?? "").trim().replace(/\s+/g, " ").toLowerCase() === String(b ?? "").trim().replace(/\s+/g, " ").toLowerCase();

export function emptyTally(): FieldTally {
  return { customer: { correct: 0, total: 0 }, item: { correct: 0, total: 0 }, amount: { correct: 0, total: 0 } };
}

// aiRows: what the model read. kept: what the owner saved, each with the index of the row it came from.
export function fieldAccuracy(aiRows: ReadRow[], kept: (ReadRow & { ai_index: number })[]): FieldTally {
  const tally = emptyTally();
  for (const row of kept) {
    const ai = aiRows[row.ai_index];
    if (!ai) continue;
    const checks: [AccuracyField, boolean][] = [
      ["customer", sameText(ai.customer, row.customer)],
      ["item", sameText(ai.item, row.item)],
      ["amount", Math.round(Number(ai.amount_sen)) === Math.round(Number(row.amount_sen))],
    ];
    for (const [field, ok] of checks) {
      tally[field].total++;
      if (ok) tally[field].correct++;
    }
  }
  return tally;
}

// Stored in usage_events.detail as "customer=4/5;item=3/5;amount=5/5".
export function tallyToDetail(t: FieldTally): string {
  return ACCURACY_FIELDS.map((f) => `${f}=${t[f].correct}/${t[f].total}`).join(";");
}

export function addTallies(details: string[]): FieldTally & { pages: number } {
  const sum = { ...emptyTally(), pages: 0 };
  for (const detail of details) {
    let counted = false;
    for (const part of detail.split(";")) {
      const m = part.match(/^(customer|item|amount)=(\d+)\/(\d+)$/);
      if (!m) continue;
      const f = m[1] as AccuracyField;
      sum[f] = { correct: sum[f].correct + Number(m[2]), total: sum[f].total + Number(m[3]) };
      counted = true;
    }
    if (counted) sum.pages++;
  }
  return sum;
}

export function overall(t: FieldTally): { correct: number; total: number; rate: number | null } {
  const correct = ACCURACY_FIELDS.reduce((s, f) => s + t[f].correct, 0);
  const total = ACCURACY_FIELDS.reduce((s, f) => s + t[f].total, 0);
  return { correct, total, rate: total ? correct / total : null };
}

// ---------- payments after reminders (M4) ----------
// A reminder counts once per customer per day (redrafting in another tone is the same reminder),
// and is "followed by a payment" if that customer paid within the window after it.

export const PAYMENT_WINDOW_DAYS = 7;

export interface LogEvent { kind: string; detail: string | null; created_at: string }

// Entry and reminder events carry the customer id first: "customerId:…".
export function customerOf(detail: string | null): string | null {
  const id = (detail ?? "").split(":")[0];
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null;
}

const dayOf = (iso: string) => iso.slice(0, 10);

export function paymentsAfterReminders(events: LogEvent[], now = new Date()) {
  const windowMs = PAYMENT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const payments = new Map<string, number[]>();
  for (const ev of events) {
    if (ev.kind !== "entry_payment" && ev.kind !== "entry_receipt") continue;
    const c = customerOf(ev.detail);
    if (c) payments.set(c, [...(payments.get(c) ?? []), Date.parse(ev.created_at)]);
  }
  const reminders = new Map<string, number>(); // "customer|day" -> first draft that day
  for (const ev of events) {
    if (ev.kind !== "reminder_drafted") continue;
    const c = customerOf(ev.detail);
    if (!c) continue;
    const key = `${c}|${dayOf(ev.created_at)}`;
    const t = Date.parse(ev.created_at);
    if (!reminders.has(key) || t < reminders.get(key)!) reminders.set(key, t);
  }
  let paid = 0;
  let waiting = 0;
  for (const [key, t] of reminders) {
    const c = key.split("|")[0];
    if ((payments.get(c) ?? []).some((p) => p > t && p <= t + windowMs)) paid++;
    else if (now.getTime() - t < windowMs) waiting++;
  }
  return { reminders: reminders.size, paid, waiting, window_days: PAYMENT_WINDOW_DAYS };
}
