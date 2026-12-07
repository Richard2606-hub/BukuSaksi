import { describe, it, expect } from "vitest";
import { ringgitToSen, senToRinggit, senToDisplay, billTotalSen } from "@/lib/totals";
import { toneCheck, scrubForPrivacy } from "@/lib/pengawal";

describe("ringgitToSen (never floats)", () => {
  it("converts common inputs", () => {
    expect(ringgitToSen("8.50")).toBe(850);
    expect(ringgitToSen("85")).toBe(8500);
    expect(ringgitToSen("0.1")).toBe(10);
    expect(ringgitToSen("RM7.30")).toBe(730);
    expect(ringgitToSen("1,234.56")).toBe(123456);
    expect(ringgitToSen("1,234,567.00")).toBe(123456700); // every comma, not just the first
    expect(ringgitToSen("rm5")).toBe(500);
    expect(ringgitToSen(12.345)).toBe(1235); // rounded, never truncated
  });
  it("rejects invalid input", () => {
    expect(Number.isNaN(ringgitToSen("abc"))).toBe(true);
    expect(Number.isNaN(ringgitToSen("-5"))).toBe(true);
  });
});

describe("senToRinggit / senToDisplay", () => {
  it("formats", () => {
    expect(senToRinggit(850)).toBe("8.50");
    expect(senToDisplay(850)).toBe("RM8.50");
    expect(senToDisplay(-200)).toBe("-RM2.00");
  });
  it("groups thousands for people to read", () => {
    expect(senToDisplay(0)).toBe("RM0.00");
    expect(senToDisplay(99999)).toBe("RM999.99");
    expect(senToDisplay(100000)).toBe("RM1,000.00");
    expect(senToDisplay(123456789)).toBe("RM1,234,567.89");
    expect(senToDisplay(-1500000)).toBe("-RM15,000.00");
    expect(senToRinggit(123456789)).toBe("1234567.89"); // machine form stays plain
    // What the owner reads back can be typed in again.
    expect(ringgitToSen(senToDisplay(123456789))).toBe(123456789);
  });
});

describe("billTotalSen (computed in code, never the model)", () => {
  it("multiplies qty by unit price", () => {
    expect(
      billTotalSen([
        { qty: 2, price_sen: 150 },
        { qty: 1, price_sen: 550 },
      ])
    ).toBe(850);
  });
  it("empty bill is zero", () => {
    expect(billTotalSen([])).toBe(0);
  });
});

describe("toneCheck (Pengawal)", () => {
  it("passes a polite reminder", () => {
    expect(toneCheck("Hai Ali! Baki anda RM8.50. Terima kasih! 🙏", ["Muthu"])).toEqual({ ok: true, problems: [] });
  });
  it("rejects threats", () => {
    expect(toneCheck("Bayar dalam 7 hari atau kami saman anda.", [])).toEqual(
      expect.objectContaining({ ok: false })
    );
  });
  it("rejects shaming", () => {
    expect(toneCheck("Kenapa awak malu sangat nak bayar?", [])).toEqual(
      expect.objectContaining({ ok: false })
    );
  });
  it("rejects mentioning other customers", () => {
    expect(toneCheck("Macam Muthu, sila bayar hari ini.", ["Muthu", "Ali"])).toEqual(
      { ok: false, problems: [{ code: "otherCustomer", name: "Muthu" }] }
    );
  });
  it("returns codes, not sentences", () => {
    expect(toneCheck("Bayar atau kami saman anda.", []).problems).toEqual([{ code: "legal" }]);
  });
  it("passes a polite English reminder and rejects an English threat", () => {
    expect(toneCheck("Hi Ali! Your balance is RM8.50. Thank you!", []).ok).toBe(true);
    expect(toneCheck("If you don't pay by Friday we will call the police.", []).problems).toEqual(
      [{ code: "police" }, { code: "conditional" }]
    );
  });
});

// \b never matches between Han characters, so these only pass with patterns written for Chinese.
describe("toneCheck in Chinese", () => {
  it("passes a polite reminder", () => {
    expect(toneCheck("阿明你好！你的余额是 RM8.50，方便时再来付就好。谢谢！", [])).toEqual({ ok: true, problems: [] });
  });
  it.each([
    ["不还钱我们就告你", "legal"],
    ["我们会起诉你", "legal"],
    ["再不付我就报警", "police"],
    ["你会被列入黑名单", "blacklist"],
    ["我会叫人来追债", "collector"],
    ["大耳窿会找你", "collector"],
    ["真丢脸", "shaming"],
    ["以后不要再来了", "shaming"],
    ["如果你这个星期不还，我们就采取行动", "conditional"],
    ["報警", "police"],
  ])("flags %s", (draft, code) => {
    expect(toneCheck(draft, []).problems.map((p) => p.code)).toContain(code);
  });
  it("catches a two-character Chinese name of another customer", () => {
    expect(toneCheck("你好！像阿明一样，请今天付款。", ["阿明"]).problems).toEqual([{ code: "otherCustomer", name: "阿明" }]);
  });
});

describe("scrubForPrivacy", () => {
  it("removes IC numbers", () => {
    expect(scrubForPrivacy("IC: 890123-45-6789")).not.toContain("890123");
  });
  it("removes long digit runs", () => {
    expect(scrubForPrivacy("acc 123456789012")).not.toContain("123456789012");
  });
});
