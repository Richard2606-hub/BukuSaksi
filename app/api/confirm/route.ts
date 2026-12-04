import { NextRequest, NextResponse } from "next/server";
import {
  consumeToken, pendingConfirmEntry, getCustomerByToken,
  getShop, appendEntry, entriesForCustomer,
} from "@/lib/store";
import { verifyChain, balanceSen, receiptCode } from "@/lib/chain";


// GET: customer page data (M6). The token is the key — no sign-in.
export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });

  const customer = await getCustomerByToken(token);
  if (!customer) return NextResponse.json({ error: "invalid link" }, { status: 404 });

  const shop = await getShop();
  const entries = await entriesForCustomer(customer.id);
  const pending = await pendingConfirmEntry(token);

  return NextResponse.json({
    shop_name: shop.name,
    customer: { id: customer.id, nickname: customer.nickname },
    balance_sen: balanceSen(entries),
    entries,
    pending: pending
      ? { id: pending.id, type: pending.type, amount_sen: pending.amount_sen, items: pending.items, code: receiptCode(pending.hash) }
      : null,
  });
}

// POST: confirm or dispute (M6 -> M7). One-time token; the customer's tap is the only path.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token: string = body?.token ?? "";
  const decision: string = body?.decision ?? "";

  if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });
  if (!["confirm", "dispute"].includes(decision)) {
    return NextResponse.json({ error: "decision must be confirm or dispute" }, { status: 400 });
  }

  const pending = await pendingConfirmEntry(token);
  if (!pending) return NextResponse.json({ error: "link already used or invalid" }, { status: 410 });
  const customer = await getCustomerByToken(token);
  const shop = await getShop();
  if (!customer) return NextResponse.json({ error: "invalid link" }, { status: 404 });

  const consumed = await consumeToken(token);
  if (!consumed) return NextResponse.json({ error: "link already used or invalid" }, { status: 410 });
  const result = await appendEntry({
    shop_id: shop.id,
    customer_id: customer.id,
    type: decision === "confirm" ? "confirm" : "dispute",
    amount_sen: pending.amount_sen,
    ref_entry_id: pending.id,
    note: decision === "confirm" ? "Ya, betul" : "Tak betul",
  });

  return NextResponse.json({
    ok: true,
    type: result.type,
    code: receiptCode(result.hash),
  });
}

// PUT: Semak data for the browser to re-verify with Web Crypto (the browser never trusts our server).
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token: string = body?.token ?? "";
  const customer = await getCustomerByToken(token);
  if (!customer) return NextResponse.json({ error: "invalid link" }, { status: 404 });

  const entries = await entriesForCustomer(customer.id);
  const issues = await verifyChain(entries); // server-side check too
  return NextResponse.json({ entries, issues, server_ok: issues.length === 0 });
}
