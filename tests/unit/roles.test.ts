import { describe, it, expect } from "vitest";
import { canDo, normaliseEmail, belongsToShop, cleanShopName, SHOP_NAME_MAX, pickCurrentShop, MAX_HELPERS, MAX_OWNED_SHOPS, sameShopName } from "@/lib/roles";

describe("canDo (who may do what in a shop)", () => {
  it("lets the owner do everything", () => {
    for (const a of ["debt.create", "payment.record", "correction.create", "shop.rename", "shop.qr", "helper.add", "helper.remove"]) {
      expect(canDo("owner", a)).toBe(true);
    }
  });

  it("lets a helper record debts, bills, reminders, imports and read", () => {
    for (const a of ["debt.create", "bill.create", "bill.send_for_confirmation", "reminder.draft", "ocr.read", "parse.line", "ukur.view", "debt.list", "entry.set_flags"]) {
      expect(canDo("helper", a)).toBe(true);
    }
  });

  it("keeps money-in, corrections and shop admin with the owner", () => {
    for (const a of ["payment.record", "correction.create", "customer.update", "customer.reset_link", "shop.rename", "shop.qr", "helper.add", "helper.remove"]) {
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

describe("pickCurrentShop (several shops per person)", () => {
  const owned = { shop_id: "own", role: "owner" as const };
  const owned2 = { shop_id: "own2", role: "owner" as const };
  const helping = { shop_id: "help", role: "helper" as const };

  it("uses the shop the person picked, owned or helping", () => {
    expect(pickCurrentShop([owned, helping], "help")).toBe(helping);
    expect(pickCurrentShop([owned, owned2], "own2")).toBe(owned2);
  });

  it("ignores a pick for a shop they no longer belong to", () => {
    expect(pickCurrentShop([helping, owned], "removed-shop")).toBe(owned);
  });

  it("defaults to their first owned shop, then a shop they help in", () => {
    expect(pickCurrentShop([helping, owned], undefined)).toBe(owned);
    expect(pickCurrentShop([helping], undefined)).toBe(helping);
  });

  it("returns nothing for someone in no shop", () => {
    expect(pickCurrentShop([], "x")).toBeUndefined();
  });
});

describe("shop limits", () => {
  it("allows 2 helpers per shop and 5 owned shops per person", () => {
    expect(MAX_HELPERS).toBe(2);
    expect(MAX_OWNED_SHOPS).toBe(5);
  });
});

describe("sameShopName (no duplicate shops for one owner)", () => {
  it("ignores case and extra spaces", () => {
    expect(sameShopName("Kedai Runcit Sang Kancil", "kedai  runcit sang kancil ")).toBe(true);
  });
  it("tells different names apart", () => {
    expect(sameShopName("Kedai Runcit Sang Kancil", "Kedai Runcit Sang Kancil 2")).toBe(false);
  });
});
