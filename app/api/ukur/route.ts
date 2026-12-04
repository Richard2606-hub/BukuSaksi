import { NextResponse } from "next/server";
import { usageLog, listCustomers, getShop } from "@/lib/store";
import { ilmuAvailable } from "@/lib/ilmu";
import { requireOwner } from "@/lib/auth";


// M9 Ukur: counts of real use — the proof-of-use evidence.
export async function GET() {
  const denied = await requireOwner();
  if (denied) return denied;
  const log = await usageLog();
  const counts: Record<string, number> = {};
  for (const ev of log) counts[ev.kind] = (counts[ev.kind] ?? 0) + 1;

  const confirmations = counts["entry_confirm"] ?? 0;
  const disputes = counts["entry_dispute"] ?? 0;

  return NextResponse.json({
    counts,
    dispute_rate: confirmations + disputes > 0 ? disputes / (confirmations + disputes) : null,
    customer_count: await customerCount(),
    ilmu_configured: ilmuAvailable(),
    recent: log.slice(0, 50),
  });
}

async function customerCount(): Promise<number> {
  const shop = await getShop();
  return (await listCustomers(shop.id)).length;
}
