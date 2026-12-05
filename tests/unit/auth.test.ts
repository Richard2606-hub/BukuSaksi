import { describe, it, expect } from "vitest";
import { safeNextPath } from "@/lib/auth";

const origin = "https://bukusaksi.example";

describe("safeNextPath (no open redirect after sign-in)", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/customers", origin)).toBe("/customers");
    expect(safeNextPath("/c/abc?x=1#y", origin)).toBe("/c/abc?x=1#y");
  });
  it("sends anything off-site or malformed home", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/.//evil.com", "https://evil.com", "evil.com", "", null, 42]) {
      expect(safeNextPath(bad, origin)).toBe("/");
    }
  });
});
