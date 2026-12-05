import { describe, expect, it } from "vitest";
import { billMessage, confirmMessage, receiptMessage, waLink, waLinkOrNull } from "@/lib/wa";
import { LOCALES } from "@/lib/i18n";

const confirm = {
  shopName: "Kedai Ali", customerNickname: "Mei", amountDisplay: "RM8.50",
  date: "5 Dec 2026", itemsLine: "roti x2", url: "https://x.my/en/c/tok", code: "AB12CD34",
};

describe("WhatsApp messages per language", () => {
  it("writes the confirm message in the chosen language", () => {
    expect(confirmMessage(confirm, "ms")).toContain("Hai Mei");
    expect(confirmMessage(confirm, "ms")).toContain("Sila sahkan di sini: https://x.my/en/c/tok");
    expect(confirmMessage(confirm, "en")).toContain("Hi Mei");
    expect(confirmMessage(confirm, "en")).toContain("Total: RM8.50 (5 Dec 2026)");
    expect(confirmMessage(confirm, "zh")).toContain("Mei 你好");
    expect(confirmMessage(confirm, "zh")).toContain("收据编号：AB12CD34");
  });

  it("fills every placeholder in every language", () => {
    for (const lang of LOCALES) {
      const all = [
        confirmMessage(confirm, lang),
        billMessage({ shopName: "Kedai Ali", items: [{ name: "roti", qty: 2, price_sen: 150 }], totalDisplay: "RM3.00", url: "u" }, lang),
        receiptMessage({ shopName: "Kedai Ali", customerNickname: "Mei", amountDisplay: "RM3.00", code: "C", url: "u" }, lang),
      ].join("\n");
      expect(all, lang).not.toMatch(/\{\w+\}/);
      expect(all, lang).toContain("Kedai Ali");
    }
  });
});

describe("billMessage", () => {
  it("shows no RM0.00 for an item without a price (audit F3)", () => {
    const text = billMessage({
      shopName: "Kedai Ali",
      items: [{ name: "roti", qty: 2, price_sen: 0 }, { name: "milo", qty: 1, price_sen: 850 }],
      totalDisplay: "RM8.50", url: "u",
    }, "ms");
    expect(text).toContain("• roti x2\n");
    expect(text).toContain("• milo x1 — RM8.50");
    expect(text).not.toContain("RM0.00");
  });
});

describe("waLink", () => {
  it("turns a local MY mobile number into 60xxxxxxxxxx", () => {
    expect(waLink("019-5671796", "hi")).toBe(
      `https://wa.me/60195671796?text=${encodeURIComponent("hi")}`
    );
    expect(waLink("0123456789", "")).toContain("60123456789");
  });

  it("keeps a number already written with the 60 prefix", () => {
    expect(waLink("60195671796", "")).toContain("60195671796");
    expect(waLink("+60 19-567 1796", "")).toContain("60195671796");
  });

  it("strips spaces, dashes and other punctuation", () => {
    expect(waLink("019 567-1796", "")).toContain("60195671796");
  });
});

describe("waLinkOrNull", () => {
  it("returns null when phone is missing or has no digits", () => {
    expect(waLinkOrNull("", "hi")).toBeNull();
    expect(waLinkOrNull("   ", "hi")).toBeNull();
    expect(waLinkOrNull(null, "hi")).toBeNull();
    expect(waLinkOrNull("---", "hi")).toBeNull();
  });

  it("builds a wa.me link when digits are present", () => {
    expect(waLinkOrNull("019-5671796", "hi")).toBe(
      `https://wa.me/60195671796?text=${encodeURIComponent("hi")}`
    );
  });
});
