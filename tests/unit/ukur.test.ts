import { describe, expect, it } from "vitest";
import { addTallies, customerOf, fieldAccuracy, overall, paymentsAfterReminders, tallyToDetail } from "@/lib/ukur";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("fieldAccuracy", () => {
  const ai = [
    { customer: "Ali", item: "roti  canai", amount_sen: 850 },
    { customer: "Abu", item: "milo", amount_sen: 300 },
  ];
  it("counts name, item and amount on each kept row, ignoring case and spacing", () => {
    const t = fieldAccuracy(ai, [
      { customer: "ali", item: "Roti canai", amount_sen: 850, ai_index: 0 },
      { customer: "Abu Bakar", item: "milo", amount_sen: 350, ai_index: 1 },
    ]);
    expect(t).toEqual({ customer: { correct: 1, total: 2 }, item: { correct: 2, total: 2 }, amount: { correct: 1, total: 2 } });
    expect(overall(t)).toEqual({ correct: 4, total: 6, rate: 4 / 6 });
  });
  it("skips rows that point at no read row", () => {
    expect(overall(fieldAccuracy(ai, [{ customer: "X", item: "", amount_sen: 1, ai_index: 9 }])).total).toBe(0);
  });
  it("round-trips through the usage log detail and adds pages up", () => {
    const t = fieldAccuracy(ai, [{ ...ai[0], ai_index: 0 }]);
    expect(tallyToDetail(t)).toBe("customer=1/1;item=1/1;amount=1/1");
    const sum = addTallies([tallyToDetail(t), "customer=0/2;item=1/2;amount=2/2", "junk"]);
    expect(sum.pages).toBe(2);
    expect(overall(sum)).toMatchObject({ correct: 6, total: 9 });
  });
});

describe("paymentsAfterReminders", () => {
  const now = new Date("2026-12-20T00:00:00Z");
  const ev = (kind: string, detail: string, at: string) => ({ kind, detail, created_at: at });
  it("counts one reminder per customer per day, paid within 7 days", () => {
    const r = paymentsAfterReminders([
      ev("reminder_drafted", `${A}:lembut/bm/ok=true`, "2026-12-01T03:00:00Z"),
      ev("reminder_drafted", `${A}:tegas/bm/ok=true`, "2026-12-01T03:05:00Z"), // same day: same reminder
      ev("entry_payment", `${A}:500`, "2026-12-04T03:00:00Z"),
      ev("reminder_drafted", `${B}:biasa/english/ok=true`, "2026-12-01T03:00:00Z"),
      ev("entry_payment", `${B}:500`, "2026-12-10T03:00:00Z"), // too late
      ev("reminder_drafted", `${B}:biasa/english/ok=true`, "2026-12-18T03:00:00Z"), // still waiting
      ev("reminder_drafted", "lembut/bm/ok=true", "2026-12-01T03:00:00Z"), // old format: no customer
    ], now);
    expect(r).toEqual({ reminders: 3, paid: 1, waiting: 1, window_days: 7 });
  });
  it("doesn't count a payment made before the reminder", () => {
    const r = paymentsAfterReminders([
      ev("entry_receipt", `${A}:500`, "2026-12-01T02:00:00Z"),
      ev("reminder_drafted", `${A}:lembut/bm/ok=true`, "2026-12-01T03:00:00Z"),
    ], now);
    expect(r.paid).toBe(0);
  });
  it("reads the customer id only from the front of the detail", () => {
    expect(customerOf(`${A}:850`)).toBe(A);
    expect(customerOf("lembut/bm/local")).toBeNull();
    expect(customerOf(null)).toBeNull();
  });
});
