// Server side of the daily ILMU limits: counts today's calls and records new ones.
import { countUsageSince, logUsage } from "./store";
import {
  dailyLimit, quotaFrom, startOfMalaysianDay, QUOTA_BUCKETS, QUOTA_EVENT,
  type Quota, type QuotaBucket,
} from "./limits";

export async function getQuota(shopId: string, bucket: QuotaBucket): Promise<Quota> {
  const now = new Date();
  const used = await countUsageSince(shopId, QUOTA_EVENT[bucket], startOfMalaysianDay(now));
  return quotaFrom(bucket, used, dailyLimit(bucket), now);
}

export async function getAllQuotas(shopId: string): Promise<Record<QuotaBucket, Quota>> {
  const list = await Promise.all(QUOTA_BUCKETS.map((b) => getQuota(shopId, b)));
  return Object.fromEntries(list.map((q) => [q.bucket, q])) as Record<QuotaBucket, Quota>;
}

// Records one ILMU call and returns the quota after it. Call this just before calling ILMU:
// a call that fails still cost the request.
export async function spendQuota(shopId: string, before: Quota, detail = ""): Promise<Quota> {
  await logUsage(shopId, QUOTA_EVENT[before.bucket], detail);
  return quotaFrom(before.bucket, before.used + 1, before.limit);
}

export const QUOTA_MESSAGES: Record<QuotaBucket, string> = {
  photo: "Had bacaan foto ILMU hari ini sudah habis. Taip item secara manual, atau cuba lagi esok.",
  line: "Had ILMU untuk Catat hutang hari ini sudah habis. Guna format asas: Nama 2 roti 8.50",
  reminder: "Had draf ILMU hari ini sudah habis. Draf ini guna templat asas.",
};
