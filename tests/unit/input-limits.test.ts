import { describe, expect, it } from "vitest";
import { LIMITS, amountOk, itemNamesTooLong, itemsTooLarge, phoneOk } from "@/lib/input-limits";
import { parseResultSchema, ocrResultSchema } from "@/lib/schemas";

describe("input limits", () => {
  it("keeps every entry far below the 32-bit amount column", () => {
    expect(LIMITS.entrySen).toBeLessThan(2 ** 31 - 1);
    expect(amountOk(LIMITS.entrySen)).toBe(true);
    expect(amountOk(LIMITS.entrySen + 1)).toBe(false);
    expect(amountOk(3_000_000_000)).toBe(false);
    expect(amountOk(0)).toBe(false);
    expect(amountOk(1.5)).toBe(false);
    expect(amountOk(Infinity)).toBe(false);
  });

  it("refuses too many items, too many of one, or a total past one entry", () => {
    const one = { name: "Milo", qty: 2, price_sen: 350 };
    expect(itemsTooLarge([one])).toBe(false);
    expect(itemsTooLarge(Array.from({ length: LIMITS.items + 1 }, () => one))).toBe(true);
    expect(itemsTooLarge([{ ...one, qty: LIMITS.qty + 1 }])).toBe(true);
    expect(itemsTooLarge([{ ...one, qty: 1e6, price_sen: 1e300 }])).toBe(true);
    expect(itemsTooLarge([{ ...one, qty: 1, price_sen: LIMITS.entrySen }])).toBe(false);
    expect(itemsTooLarge([{ ...one, qty: 2, price_sen: LIMITS.entrySen }])).toBe(true);
  });

  it("checks item names and phone numbers", () => {
    expect(itemNamesTooLong([{ name: "x".repeat(LIMITS.itemName), qty: 1, price_sen: 1 }])).toBe(false);
    expect(itemNamesTooLong([{ name: "x".repeat(LIMITS.itemName + 1), qty: 1, price_sen: 1 }])).toBe(true);
    expect(phoneOk("")).toBe(true);
    expect(phoneOk("+60 12-345 6789")).toBe(true);
    expect(phoneOk("(012) 3456789")).toBe(true);
    expect(phoneOk("abc<script>")).toBe(false);
    expect(phoneOk("1".repeat(LIMITS.phone + 1))).toBe(false);
  });

  it("clips names the model reads so a long read can still be saved", () => {
    const parsed = parseResultSchema.parse({
      customer: "C".repeat(100),
      items: [{ name: "I".repeat(200), qty: 1, price_sen: 100 }],
    });
    expect(parsed.customer).toHaveLength(LIMITS.nickname);
    expect(parsed.items[0].name).toHaveLength(LIMITS.itemName);
    const ocr = ocrResultSchema.parse({
      rows: [{ customer: "C".repeat(100), item: "I".repeat(200), amount_text: "5", amount_sen: 500, confidence: 1 }],
    });
    expect(ocr.rows[0].customer).toHaveLength(LIMITS.nickname);
    expect(ocr.rows[0].item).toHaveLength(LIMITS.itemName);
  });
});
