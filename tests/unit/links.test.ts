import { describe, expect, it } from "vitest";
import { CONFIRM_LINK_DAYS, confirmLinkCutoff, confirmLinkExpired } from "@/lib/links";

const now = new Date("2026-12-08T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000).toISOString();

describe("confirm links", () => {
  it("work for 30 days, then run out", () => {
    expect(CONFIRM_LINK_DAYS).toBe(30);
    expect(confirmLinkExpired(daysAgo(0), now)).toBe(false);
    expect(confirmLinkExpired(daysAgo(29.9), now)).toBe(false);
    expect(confirmLinkExpired(daysAgo(30.1), now)).toBe(true);
  });

  it("don't lock anyone out over a missing or odd date", () => {
    expect(confirmLinkExpired(undefined, now)).toBe(false);
    expect(confirmLinkExpired("not a date", now)).toBe(false);
  });

  it("cut off at the same moment the check uses", () => {
    expect(confirmLinkCutoff(now)).toBe(daysAgo(30));
  });
});
