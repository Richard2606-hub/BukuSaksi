import { NextRequest, NextResponse } from "next/server";
import { ilmuAvailable, ilmuJson, MODEL_MINI } from "@/lib/ilmu";
import { parseResultSchema, billItemsSchema } from "@/lib/schemas";
import { parseBillLocally, parseLocally } from "@/lib/parse-local";
import { requireShop } from "@/lib/auth";
import { getQuota, spendQuota } from "@/lib/quota";
import { routeT } from "@/lib/i18n-route";
import { fmt } from "@/lib/i18n";
import { LIMITS } from "@/lib/input-limits";


// M2 step 2: ilmu-mini-v3.3 turns one casual line into JSON. Amounts are never computed by the model.
const PARSE_SYSTEM = `You parse casual Malaysian shop entries (BM, English or Manglish) into strict JSON.
Input is one line like "Ali 2 roti 1 milo 8.50".
Return JSON: {"customer":string,"items":[{"name":string,"qty":integer,"price_sen":integer}],"note":string}.
price_sen is the UNIT price in sen. If the line gives one total instead of unit prices,
put the whole amount on the last item's unit price so items sum correctly when quantity is 1.
Never invent items or customers.`;

const BILL_PARSE_SYSTEM = `You parse casual Malaysian shop order lines (BM, English or Manglish) into strict JSON.
Input is a short order like "2 roti 1 milo 8.50".
Return JSON: {"items":[{"name":string,"qty":integer,"price_sen":integer}]}.
price_sen is the UNIT price in sen. If the line gives one total instead of unit prices,
put the whole amount on the last item's unit price so items sum correctly when quantity is 1.
Never invent items.`;

export async function POST(req: NextRequest) {
  const guard = await requireShop("parse.line");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const line: string = typeof body?.line === "string" ? body.line.trim() : "";
  const mode: "debt" | "bill" = body?.mode === "bill" ? "bill" : "debt";

  if (!line) return NextResponse.json({ error: "line required" }, { status: 400 });
  // One shop line is short; a long one would only cost ILMU tokens (and time in the local parser).
  if (line.length > LIMITS.parseLine) {
    return NextResponse.json({ error: fmt((await routeT()).t.errors.lineTooLong, { max: LIMITS.parseLine }) }, { status: 400 });
  }

  // Deterministic fallback: "Name 2 roti 1 milo 8.50" (or "2 roti 1 milo 8.50" in bill mode).
  const fallback = mode === "bill" ? parseBillLocally(line) : parseLocally(line);
  if (!ilmuAvailable()) {
    if (!fallback) {
      console.warn("ILMU_API_KEY not set and line not parseable locally");
      return NextResponse.json({ error: (await routeT()).t.errors.lineUnreadable }, { status: 503 });
    }
    return NextResponse.json({ ...fallback, source: "local" });
  }

  // Daily limit per shop: when it runs out, the plain-code parser still works.
  const before = await getQuota(guard.ctx.shop.id, "line");
  if (before.exhausted) {
    if (fallback) return NextResponse.json({ ...fallback, source: "local", quota: before, notice: (await routeT()).t.quota.line });
    return NextResponse.json({ error: (await routeT()).t.quota.line, code: "quota", quota: before }, { status: 429 });
  }
  const quota = await spendQuota(guard.ctx.shop.id, before, mode);

  try {
    const result = await ilmuJson({
      model: MODEL_MINI,
      system: mode === "bill" ? BILL_PARSE_SYSTEM : PARSE_SYSTEM,
      user: line,
      validate: (raw) => {
        const parsed = JSON.parse(raw);
        return mode === "bill" ? billItemsSchema.parse(parsed) : parseResultSchema.parse(parsed);
      },
    });
    return NextResponse.json({ ...result, source: "ilmu", quota });
  } catch (e) {
    if (fallback) return NextResponse.json({ ...fallback, source: "local", quota });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "parse failed", quota },
      { status: 502 }
    );
  }
}
