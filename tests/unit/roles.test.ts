import { describe, it, expect } from "vitest";
import { canDo, normaliseEmail, belongsToShop, cleanShopName, SHOP_NAME_MAX } from "@/lib/roles";

describe("canDo (who may do what in a shop)", () => {
  it("lets the owner do everything", () => {
    for (const a of ["debt.create", "payment.record", "correction.create", "shop.rename", "helper.add", "helper.remove"]) {
      expect(canDo("owner", a)).toBe(true);
    }
  });

  it("lets a helper record debts, bills, reminders, imports and read", () => {
    for (const a of ["debt.create", "bill.create", "bill.send_for_confirmation", "reminder.draft", "ocr.read", "parse.line", "ukur.view", "debt.list", "entry.set_flags"]) {
      expect(canDo("helper", a)).toBe(true);
    }
  });

  it("keeps money-in, corrections and shop admin with the owner", () => {
    for (const a of ["payment.record", "correction.create", "shop.rename", "helper.add", "helper.remove"]) {
      expect(canDo("helper", a)).toBe(false);
    }
  });
});

describe("belongsToShop (no cross-shop access)", () => {
  it("accepts a record from the same shop", () => {
    expect(belongsToShop({ shop_id: "a" }, "a")).toBe(true);
  });
  it("rejects another shop's record, and missing records", () => {
    expect(belongsToShop({ shop_id: "b" }, "a")).toBe(false);
    expect(belongsToShop(null, "a")).toBe(false);
    expect(belongsToShop(undefined, "a")).toBe(false);
  });
});

describe("normaliseEmail", () => {
  it("trims and lowercases so one person maps to one membership", () => {
    expect(normaliseEmail("  Pak.Mat@Gmail.COM ")).toBe("pak.mat@gmail.com");
  });
});

describe("cleanShopName", () => {
  it("trims and collapses spaces", () => {
    expect(cleanShopName("  Kedai   Runcit  Pak Mat ")).toBe("Kedai Runcit Pak Mat");
  });
  it("rejects too short, too long and non-strings", () => {
    expect(cleanShopName("K")).toBeNull();
    expect(cleanShopName("   ")).toBeNull();
    expect(cleanShopName("x".repeat(SHOP_NAME_MAX + 1))).toBeNull();
    expect(cleanShopName(42)).toBeNull();
    expect(cleanShopName(undefined)).toBeNull();
  });
  it("accepts the limits", () => {
    expect(cleanShopName("Ah")).toBe("Ah");
    expect(cleanShopName("x".repeat(SHOP_NAME_MAX))).toHaveLength(SHOP_NAME_MAX);
  });
});
