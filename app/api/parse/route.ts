import { NextRequest, NextResponse } from "next/server";
import { ilmuAvailable, ilmuJson, MODEL_MINI } from "@/lib/ilmu";
import { parseResultSchema, billItemsSchema } from "@/lib/schemas";
import { ringgitToSen } from "@/lib/totals";
import { requireShop } from "@/lib/auth";


// M2 step 2: ilmu-mini-v3.3 turns one casual line into JSON. Amounts are never computed by the model.
const PARSE_SYSTEM = `You parse casual Malaysian shop entries (BM, English or Manglish) into strict JSON.
Input is one line like "Ali 2 roti 1 milo 8.50".
Return JSON: {"customer":string,"items":[{"name":string,"qty":integer,"price_sen":integer}],"note":string}.
price_sen is the UNIT price in sen. If the line gives one total instead of unit prices,
put the whole amount on the last item's unit price so items sum correctly when quantity is 1.
Never invent items or customers.`;

export async function POST(req: NextRequest) {
  const guard = await requireShop("parse.line");
  if (!guard.ok) return guard.res;
  const body = await req.json().catch(() => null);
  const line: string = typeof body?.line === "string" ? body.line.trim() : "";
  const mode: "debt" | "bill" = body?.mode === "bill" ? "bill" : "debt";

  if (!line) return NextResponse.json({ error: "line required" }, { status: 400 });

  // Deterministic fallback: "Name 2 roti 1 milo 8.50" style.
  const fallback = parseLocally(line);
  if (!ilmuAvailable()) {
    if (!fallback) {
      return NextResponse.json(
        { error: "ILMU_API_KEY not set and line not parseable locally" },
        { status: 503 }
      );
    }
    return NextResponse.json({ ...fallback, source: "local" });
  }

  try {
    const result = await ilmuJson({
      model: MODEL_MINI,
      system: PARSE_SYSTEM,
      user: line,
      validate: (raw) => {
        const parsed = JSON.parse(raw);
        return mode === "bill" ? billItemsSchema.parse(parsed) : parseResultSchema.parse(parsed);
      },
    });
    return NextResponse.json({ ...result, source: "ilmu" });
  } catch (e) {
    if (fallback) return NextResponse.json({ ...fallback, source: "local" });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "parse failed" },
      { status: 502 }
    );
  }
}

// Plain code parses the common shape: leading name, trailing total.
function parseLocally(line: string) {
  const m = line.match(/^(.{1,30}?)\s+((?:\d+\s+\S+\s*)+)(RM?\s?[\d.,]+)$/i);
  if (!m) return null;
  const customer = m[1].trim();
  const totalSen = ringgitToSen(m[3]);
  if (!Number.isFinite(totalSen) || totalSen <= 0) return null;

  const items: { name: string; qty: number; price_sen: number }[] = [];
  const itemRe = /(\d+)\s+([a-zA-Z\u00C0-\u024F][\w\u00C0-\u024F'-]*)/g;
  let im: RegExpExecArray | null;
  while ((im = itemRe.exec(m[2])) !== null) {
    items.push({ name: im[2], qty: parseInt(im[1], 10), price_sen: 0 });
  }
  if (items.length === 0) return null;
  // Total goes on the last item; code, not the model, owns the amount.
  items[items.length - 1].price_sen = Math.round(totalSen / items[items.length - 1].qty);
  const sum = items.reduce((t, i) => t + i.qty * i.price_sen, 0);
  if (sum !== totalSen) items[items.length - 1].price_sen += totalSen - sum;
  return { customer, items, note: "" };
}
