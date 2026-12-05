import { describe, it, expect } from "vitest";
import { parseBillLocally, parseLocally } from "@/lib/parse-local";

const total = (r: ReturnType<typeof parseLocally>) => r!.items.reduce((t, i) => t + i.qty * i.price_sen, 0);

describe("parseLocally (Catat hutang without ILMU)", () => {
  it("reads the example shown on the page, with a bare amount", () => {
    const r = parseLocally("Ali 2 roti 1 milo 8.50");
    expect(r?.customer).toBe("Ali");
    expect(r?.items.map((i) => i.name)).toEqual(["roti", "milo"]);
    expect(total(r)).toBe(850);
  });

  it("accepts RM in any case, with or without a space", () => {
    for (const line of ["Ali 1 milo RM8.50", "Ali 1 milo rm8.50", "Ali 1 milo RM 8.50"]) {
      expect(total(parseLocally(line))).toBe(850);
    }
  });

  it("keeps multi-word names", () => {
    expect(parseLocally("Mak Long 1 gula 3")?.customer).toBe("Mak Long");
  });

  it("always adds up to the exact total, even when it doesn't split evenly", () => {
    const r = parseLocally("Ali 3 roti 10");
    expect(total(r)).toBe(1000);
    expect(r?.items[0]).toEqual({ name: "3 roti", qty: 1, price_sen: 1000 });
  });

  it("keeps the quantity when the total splits evenly", () => {
    expect(parseLocally("Ali 4 roti 6")?.items[0]).toEqual({ name: "roti", qty: 4, price_sen: 150 });
  });

  it("reads Chinese names and items", () => {
    const r = parseLocally("阿明 2 面包 1 美禄 8.50");
    expect(r?.customer).toBe("阿明");
    expect(r?.items.map((i) => i.name)).toEqual(["面包", "美禄"]);
    expect(total(r)).toBe(850);
  });

  it("returns null for free text it can't read safely", () => {
    expect(parseLocally("ali ambil roti semalam")).toBeNull();
    expect(parseLocally("Ali 2 roti")).toBeNull();
    expect(parseLocally("Ali 2 roti 0")).toBeNull();
  });
});

describe("parseBillLocally (Bil Kilat line fallback)", () => {
  it("parses items without a leading customer name", () => {
    const r = parseBillLocally("2 roti 1 milo 8.50");
    expect(r?.items).toEqual([
      { name: "roti", qty: 2, price_sen: 0 },
      { name: "milo", qty: 1, price_sen: 850 },
    ]);
  });

  it("still accepts a leading customer name when included", () => {
    const r = parseBillLocally("Ali 2 roti 6.00");
    expect(r?.items).toEqual([{ name: "roti", qty: 2, price_sen: 300 }]);
  });
});
