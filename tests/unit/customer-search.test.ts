import { describe, expect, it } from "vitest";
import { customerMatches } from "@/lib/customer-search";

const ali = { nickname: "Ali Kopi", phone_e164: "60195671796" };
const amin = { nickname: "阿明", phone_e164: "" };

describe("customerMatches (Pelanggan search)", () => {
  it("matches part of a name, any case and any script", () => {
    expect(customerMatches("ali", ali)).toBe(true);
    expect(customerMatches(" KOPI ", ali)).toBe(true);
    expect(customerMatches("明", amin)).toBe(true);
    expect(customerMatches("siti", ali)).toBe(false);
  });

  it("matches a number typed locally, with 60, or in part", () => {
    expect(customerMatches("019-567", ali)).toBe(true);
    expect(customerMatches("+60 19 567 1796", ali)).toBe(true);
    expect(customerMatches("1796", ali)).toBe(true);
    expect(customerMatches("0123", ali)).toBe(false);
    expect(customerMatches("019", amin)).toBe(false);
  });

  it("shows everyone for an empty search", () => {
    expect(customerMatches("", amin)).toBe(true);
  });
});
