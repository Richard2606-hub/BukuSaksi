// Daily ILMU limits per shop. Pure functions so they can be unit-tested.
//
// Every ILMU call costs money, so each shop gets a daily allowance per kind of call.
// The day follows Malaysian time (UTC+8, no daylight saving) and resets at midnight.
// Owner and helpers share their shop's allowance.

export type QuotaBucket = "photo" | "line" | "reminder";

export const QUOTA_BUCKETS: QuotaBucket[] = ["photo", "line", "reminder"];

// usage_events.kind logged for each ILMU call
export const QUOTA_EVENT: Record<QuotaBucket, string> = {
  photo: "ilmu_photo",
  line: "ilmu_line",
  reminder: "ilmu_reminder",
};

export const DEFAULT_DAILY_LIMITS: Record<QuotaBucket, number> = {
  photo: 100,   // Import Buku and Bil Kilat photo reads
  line: 500,    // Catat hutang one-line parses
  reminder: 100, // Peringatan drafts
};

const ENV_NAME: Record<QuotaBucket, string> = {
  photo: "ILMU_DAILY_PHOTO",
  line: "ILMU_DAILY_LINE",
  reminder: "ILMU_DAILY_REMINDER",
};

// Optional override per bucket from the environment, for the pilot.
export function dailyLimit(bucket: QuotaBucket, env: Record<string, string | undefined> = process.env): number {
  const raw = env[ENV_NAME[bucket]];
  const n = raw == null || raw === "" ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_DAILY_LIMITS[bucket];
}

const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

// Start of the current Malaysian day, as a UTC instant.
export function startOfMalaysianDay(now: Date = new Date()): Date {
  const local = new Date(now.getTime() + MYT_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - MYT_OFFSET_MS);
}

export function nextMalaysianMidnight(now: Date = new Date()): Date {
  return new Date(startOfMalaysianDay(now).getTime() + 24 * 60 * 60 * 1000);
}

export interface Quota {
  bucket: QuotaBucket;
  used: number;
  limit: number;
  remaining: number;
  low: boolean;      // 20% or less left: show a heads-up
  exhausted: boolean;
  resets_at: string;
}

export function quotaFrom(bucket: QuotaBucket, used: number, limit: number, now: Date = new Date()): Quota {
  const remaining = Math.max(0, limit - used);
  return {
    bucket,
    used,
    limit,
    remaining,
    low: remaining > 0 && remaining <= Math.ceil(limit * 0.2),
    exhausted: remaining === 0,
    resets_at: nextMalaysianMidnight(now).toISOString(),
  };
}
