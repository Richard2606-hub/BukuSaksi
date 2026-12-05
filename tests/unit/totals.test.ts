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
      expect.objectContaining({ ok: false, problems: [expect.stringContaining("Muthu")] })
    );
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
