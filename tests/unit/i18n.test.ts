import { describe, it, expect } from "vitest";
import { fmt, formatDate, itemsLine, pickLocale, routeLocale } from "@/lib/i18n";

describe("routeLocale (what the proxy does with a path)", () => {
  it("serves plain paths from the cookie's language, English by default", () => {
    expect(routeLocale("/", undefined)).toEqual({ rewrite: "/en", locale: "en" });
    expect(routeLocale("/about", undefined)).toEqual({ rewrite: "/en/about", locale: "en" });
    expect(routeLocale("/c/abc123", "zh")).toEqual({ rewrite: "/zh/c/abc123", locale: "zh" });
    expect(routeLocale("/customers", "ms")).toEqual({ rewrite: "/ms/customers", locale: "ms" });
  });
  it("turns a language in the URL into the cookie and a plain URL", () => {
    expect(routeLocale("/en/about", "ms")).toEqual({ redirect: "/about", locale: "en" });
    expect(routeLocale("/zh", undefined)).toEqual({ redirect: "/", locale: "zh" });
    expect(routeLocale("/ms/", "en")).toEqual({ redirect: "/", locale: "ms" });
  });
  it("does not mistake look-alike paths for a language", () => {
    expect(routeLocale("/english", undefined)).toEqual({ rewrite: "/en/english", locale: "en" });
    expect(routeLocale("/msg", "zh")).toEqual({ rewrite: "/zh/msg", locale: "zh" });
  });
});

describe("pickLocale", () => {
  it("trusts only a supported cookie value", () => {
    expect(pickLocale("zh")).toBe("zh");
    expect(pickLocale("fr")).toBe("en");
    expect(pickLocale(undefined)).toBe("en");
    expect(pickLocale("ms")).toBe("ms");
  });
});

describe("fmt", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(fmt("Hai {name}, baki {amount}", { name: "Ali", amount: "RM8.50" })).toBe("Hai Ali, baki RM8.50");
    expect(fmt("{n} foto", { n: 3 })).toBe("3 foto");
    expect(fmt("Hai {name}", {})).toBe("Hai {name}");
  });

  it("spaces Chinese from Latin text only", () => {
    expect(fmt("{name}你好", { name: "阿明" })).toBe("阿明你好");
    expect(fmt("{name}你好", { name: "Ali" })).toBe("Ali 你好");
    expect(fmt("已记下{name}的赊账{amount}", { name: "Mei Ling", amount: "RM8.50" })).toBe("已记下 Mei Ling 的赊账 RM8.50");
    expect(fmt("余额还有 {amount}，谢谢", { amount: "RM8.50" })).toBe("余额还有 RM8.50，谢谢");
    expect(fmt("Rekod {name}", { name: "阿明" })).toBe("Rekod 阿明");
  });

  it("joins item lines per language", () => {
    const items = [{ name: "roti", qty: 2 }, { name: "milo", qty: 1 }];
    expect(itemsLine(items, "en")).toBe("roti x2, milo x1");
    expect(itemsLine([{ name: "面包", qty: 2 }, { name: "美禄", qty: 1 }], "zh")).toBe("面包 ×2、美禄 ×1");
  });
});

describe("formatDate", () => {
  it("formats the same date in each language", () => {
    const d = "2026-12-05T08:00:00Z";
    expect(formatDate(d, "en")).toMatch(/2026/);
    expect(formatDate(d, "ms")).toMatch(/2026/);
    expect(formatDate(d, "zh")).toMatch(/2026/);
  });
});
