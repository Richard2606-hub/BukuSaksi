import { describe, it, expect } from "vitest";
import {
  dailyLimit, quotaFrom, startOfMalaysianDay, nextMalaysianMidnight, DEFAULT_DAILY_LIMITS,
} from "@/lib/limits";

describe("daily limits", () => {
  it("defaults to 100 photos, 500 lines and 100 reminders per shop", () => {
    expect(DEFAULT_DAILY_LIMITS).toEqual({ photo: 100, line: 500, reminder: 100 });
    expect(dailyLimit("photo", {})).toBe(100);
  });

  it("takes a whole-number override from the environment, and ignores junk", () => {
    expect(dailyLimit("photo", { ILMU_DAILY_PHOTO: "250" })).toBe(250);
    expect(dailyLimit("photo", { ILMU_DAILY_PHOTO: "0" })).toBe(0);
    expect(dailyLimit("photo", { ILMU_DAILY_PHOTO: "abc" })).toBe(100);
    expect(dailyLimit("photo", { ILMU_DAILY_PHOTO: "-5" })).toBe(100);
    expect(dailyLimit("photo", { ILMU_DAILY_PHOTO: "2.5" })).toBe(100);
  });
});

describe("Malaysian day (UTC+8)", () => {
  it("starts at 00:00 MYT, which is 16:00 UTC the day before", () => {
    // 5 Dec 10:30 MYT = 5 Dec 02:30 UTC
    expect(startOfMalaysianDay(new Date("2026-12-05T02:30:00Z")).toISOString()).toBe("2026-12-04T16:00:00.000Z");
  });

  it("rolls over at midnight MYT, not midnight UTC", () => {
    // 5 Dec 23:59 MYT is still 5 Dec; 6 Dec 00:00 MYT is a new day
    expect(startOfMalaysianDay(new Date("2026-12-05T15:59:00Z")).toISOString()).toBe("2026-12-04T16:00:00.000Z");
    expect(startOfMalaysianDay(new Date("2026-12-05T16:00:00Z")).toISOString()).toBe("2026-12-05T16:00:00.000Z");
  });

  it("resets at the next MYT midnight", () => {
    expect(nextMalaysianMidnight(new Date("2026-12-05T02:30:00Z")).toISOString()).toBe("2026-12-05T16:00:00.000Z");
  });
});

describe("quotaFrom", () => {
  it("is quiet while plenty is left", () => {
    const q = quotaFrom("photo", 10, 100);
    expect(q).toMatchObject({ used: 10, remaining: 90, low: false, exhausted: false });
  });

  it("warns at 20% or less left", () => {
    expect(quotaFrom("photo", 79, 100).low).toBe(false);
    expect(quotaFrom("photo", 80, 100).low).toBe(true);
    expect(quotaFrom("photo", 99, 100)).toMatchObject({ remaining: 1, low: true, exhausted: false });
  });

  it("is exhausted at the limit and never goes negative", () => {
    expect(quotaFrom("photo", 100, 100)).toMatchObject({ remaining: 0, low: false, exhausted: true });
    expect(quotaFrom("photo", 130, 100).remaining).toBe(0);
  });

  it("treats a limit of 0 as switched off", () => {
    expect(quotaFrom("line", 0, 0).exhausted).toBe(true);
  });
});
