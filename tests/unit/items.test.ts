import { describe, expect, it } from "vitest";
import { fitItemsToTotal, fromLineTotals } from "@/lib/items";
import { billTotalSen } from "@/lib/totals";

describe("fitItemsToTotal", () => {
  it("keeps items that already add up to the written total", () => {
    const items = [{ name: "roti", qty: 2, price_sen: 150 }, { name: "milo", qty: 1, price_sen: 350 }];
    expect(fitItemsToTotal(items, 650)).toEqual(items);
  });
  it("fixes a model that copied the line total onto every item", () => {
    const got = fitItemsToTotal([{ name: "minyak masak", qty: 1, price_sen: 1560 }, { name: "gula", qty: 2, price_sen: 1560 }], 1560);
    expect(billTotalSen(got)).toBe(1560);
    expect(got).toEqual([{ name: "minyak masak", qty: 1, price_sen: 0 }, { name: "gula", qty: 2, price_sen: 780 }]);
  });
  it("bills a total that doesn't split by quantity as one line", () => {
    expect(fitItemsToTotal([{ name: "roti", qty: 3, price_sen: 1000 }], 1000)).toEqual([{ name: "3 roti", qty: 1, price_sen: 1000 }]);
  });
  it("drops a number read as an item", () => {
    const got = fitItemsToTotal([{ name: "air kotak", qty: 3, price_sen: 270 }, { name: "2.70", qty: 1, price_sen: 270 }], 270);
    expect(got).toEqual([{ name: "air kotak", qty: 3, price_sen: 90 }]);
  });
  it("keeps per-item prices when no total is written", () => {
    const items = [{ name: "roti", qty: 2, price_sen: 150 }];
    expect(fitItemsToTotal(items, null)).toEqual(items);
  });
});

describe("fromLineTotals", () => {
  it("turns a line total into a unit price in code", () => {
    expect(fromLineTotals([
      { name: "telur", qty: 2, price_sen: 0, line_sen: 100 },
      { name: "roti", qty: 2, price_sen: 150, line_sen: null },
      { name: "kuih", qty: 3, price_sen: 0, line_sen: 100 },
    ])).toEqual([
      { name: "telur", qty: 2, price_sen: 50 },
      { name: "roti", qty: 2, price_sen: 150 },
      { name: "3 kuih", qty: 1, price_sen: 100 },
    ]);
  });
});
