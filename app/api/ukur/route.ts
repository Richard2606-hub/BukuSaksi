import { NextResponse } from "next/server";
import { usageLog, listCustomers } from "@/lib/store";
import { ilmuAvailable } from "@/lib/ilmu";
import { requireShop } from "@/lib/auth";
import { getAllQuotas } from "@/lib/quota";
import { addTallies, customerOf, overall, paymentsAfterReminders } from "@/lib/ukur";


// M9 Ukur: counts of real use — the proof-of-use evidence.
export async function GET() {
  const guard = await requireShop("ukur.view");
  if (!guard.ok) return guard.res;
  const { shop } = guard.ctx;
  const log = await usageLog(shop.id);
  const counts: Record<string, number> = {};
  for (const ev of log) counts[ev.kind] = (counts[ev.kind] ?? 0) + 1;

  const confirmations = counts["entry_confirm"] ?? 0;
  const disputes = counts["entry_dispute"] ?? 0;
  const customers = await listCustomers(shop.id);
  const names = new Map(customers.map((c) => [c.id, c.nickname]));
  const reading = addTallies(log.filter((ev) => ev.kind === "import_accuracy").map((ev) => ev.detail ?? ""));

  return NextResponse.json({
    counts,
    dispute_rate: confirmations + disputes > 0 ? disputes / (confirmations + disputes) : null,
    customer_count: customers.length,
    ilmu_configured: ilmuAvailable(),
    quotas: await getAllQuotas(shop.id),
    // M9: share of fields the vision model had right before the owner's review (M1 import).
    reading: { ...reading, ...overall(reading) },
    // M4: reminders (one per customer per day) followed by a payment within 7 days.
    after_reminders: paymentsAfterReminders(log),
    // Entry events carry "customerId:sen" (older ones carry nothing): send the name and amount instead.
    recent: log.slice(0, 50).map(({ kind, detail, created_at }) => {
      if (kind === "reminder_drafted") return { kind, detail: "", created_at, name: names.get(customerOf(detail) ?? "") };
      if (kind === "import_accuracy") {
        const o = overall(addTallies([detail ?? ""]));
        return { kind, detail: o.total ? `${o.correct}/${o.total}` : "", created_at };
      }
      if (!kind.startsWith("entry_")) return { kind, detail, created_at };
      const [customerId, sen] = (detail ?? "").split(":");
      return { kind, detail: "", created_at, name: names.get(customerId), amount_sen: Number(sen) || undefined };
    }),
  });
}
