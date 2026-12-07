import { NextRequest, NextResponse } from "next/server";
import {
  consumeToken, pendingConfirmEntry, getCustomerByToken, getCustomerByViewToken,
  getShopById, appendEntry, entriesForCustomer,
} from "@/lib/store";
import { verifyChain, balanceSen, receiptCode } from "@/lib/chain";
import { routeT } from "@/lib/i18n-route";


// Resolve a link token to its customer. Two kinds (BUG 4, lib/links.ts):
//  - confirm token: one-time, from a WhatsApp confirm message; also carries a pending entry.
//    Runs out CONFIRM_LINK_DAYS after it was sent.
//  - view token: per-customer record link for balance/history/Semak; the owner can replace it.
async function resolveCustomer(token: string) {
  const byView = await getCustomerByViewToken(token);
  if (byView) return { customer: byView, isConfirmToken: false, expired: false };
  const byConfirm = await getCustomerByToken(token);
  if (byConfirm === "expired") return { customer: undefined, isConfirmToken: true, expired: true };
  if (byConfirm) return { customer: byConfirm, isConfirmToken: true, expired: false };
  return { customer: undefined, isConfirmToken: false, expired: false };
}

// GET: customer page data (M6). The token is the key — no sign-in.
export async function GET(req: NextRequest) {
  const token = new URL(req.url).searchParams.get("token");
  if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });

  const { customer, isConfirmToken, expired } = await resolveCustomer(token);
  if (expired) return NextResponse.json({ error: "link expired", expired: true }, { status: 410 });
  if (!customer) return NextResponse.json({ error: "invalid link" }, { status: 404 });

  // The customer's own shop, found through the link (option B: many shops).
  const shop = await getShopById(customer.shop_id);
  const entries = await entriesForCustomer(customer.id);
  const pending = isConfirmToken ? await pendingConfirmEntry(token) : null;

  return NextResponse.json({
    shop_name: shop?.name ?? "Kedai",
    duitnow_qr_path: shop?.duitnow_qr_path ?? null,
    customer: { id: customer.id, nickname: customer.nickname },
    // The record link only to someone who already holds it. A confirm link must not hand
    // it out: when the owner replaces a record link that reached the wrong person, an old
    // confirm message would otherwise give away the new one. After a yes/no, POST returns it.
    view_token: isConfirmToken ? null : customer.view_token,
    is_confirm_token: isConfirmToken,
    balance_sen: balanceSen(entries),
    entries,
    pending: pending
      ? { id: pending.id, type: pending.type, amount_sen: pending.amount_sen, items: pending.items, code: receiptCode(pending.hash) }
      : null,
  });
}

// POST: confirm or dispute (M6 -> M7). Only an UNUSED one-time confirm token works.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token: string = body?.token ?? "";
  const decision: string = body?.decision ?? "";

  if (!token) return NextResponse.json({ error: "token required" }, { status: 400 });
  if (!["confirm", "dispute"].includes(decision)) {
    return NextResponse.json({ error: "decision must be confirm or dispute" }, { status: 400 });
  }

  // The customer sees these, in the language of their page.
  const { t } = await routeT();
  const customer = await getCustomerByToken(token);
  if (customer === "expired") return NextResponse.json({ error: t.errors.linkExpired }, { status: 410 });
  const pending = await pendingConfirmEntry(token);
  if (!pending) return NextResponse.json({ error: t.errors.linkUsed }, { status: 410 });
  if (!customer || customer.id !== pending.customer_id) {
    return NextResponse.json({ error: t.errors.linkInvalid }, { status: 404 });
  }

  const consumed = await consumeToken(token);
  if (!consumed) return NextResponse.json({ error: t.errors.linkUsed }, { status: 410 });
  const result = await appendEntry({
    shop_id: customer.shop_id,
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
    // The page can switch to the permanent view link afterwards.
    view_url: `/c/${customer.view_token}`,
  });
}

// PUT: Semak data for the browser to re-verify with Web Crypto (the browser never trusts our server).
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token: string = body?.token ?? "";
  const { customer } = await resolveCustomer(token);
  if (!customer) return NextResponse.json({ error: "invalid link" }, { status: 404 });

  const entries = await entriesForCustomer(customer.id);
  const issues = await verifyChain(entries); // server-side check too
  return NextResponse.json({ entries, issues, server_ok: issues.length === 0 });
}
