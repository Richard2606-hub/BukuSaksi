import { describe, expect, it } from "vitest";
import { waLink } from "@/lib/wa";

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
