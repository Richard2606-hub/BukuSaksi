import { NextRequest, NextResponse } from "next/server";
import {
  getCustomer, findCustomerByNickname, createCustomer,
  appendEntry, createBill, markBillPaid, entriesForCustomer,
  issueConfirmToken, getEntry, getBill, customerViewToken, saveCustomerPhone,
  updateCustomerContact,
  listCustomers, getEntryFlagsMap, setEntryFlags, entriesForShop,
} from "@/lib/store";
import { receiptCode, balanceSen } from "@/lib/chain";
import { billTotalSen, senToDisplay } from "@/lib/totals";
import { billMessage, confirmMessage, receiptMessage, waLinkOrNull } from "@/lib/wa";
import { scrubForPrivacy } from "@/lib/pengawal";
import { requireShop } from "@/lib/auth";
import { belongsToShop } from "@/lib/roles";


interface ItemInput {
  name: string;
  qty: number;
  price_sen: number;
}

// entries API: the owner appends debts, payments, corrections; marks bills paid.
// The shop always comes from the signed-in member (requireShop), never from the
// request; every customer, bill and entry id in a request is checked against it.
const NOT_FOUND = () => NextResponse.json({ error: "Rekod tidak dijumpai." }, { status: 404 });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const action: string = body?.action ?? "";
  const guard = await requireShop(action);
  if (!guard.ok) return guard.res;
  const { shop } = guard.ctx;

  switch (action) {
    case "customer.create": {
      const nickname = String(body.nickname ?? "").trim();
      const phone = String(body.phone ?? "").trim();
      if (!nickname || !phone) {
        return NextResponse.json({ error: "nickname and phone required" }, { status: 400 });
      }
      const existing = await findCustomerByNickname(shop.id, nickname);
      if (existing) return NextResponse.json({ customer: existing, existing: true });
      const customer = await createCustomer(shop.id, nickname, phone);
      return NextResponse.json({ customer });
    }

    case "customer.update": {
      // Fix a wrong contact: only the owner, only within this shop, and the
      // nickname must stay unique if it is being changed.
      const customer = await getCustomer(String(body.customer_id ?? ""));
      if (!customer || !belongsToShop(customer, shop.id)) return NOT_FOUND();
      const patch: { nickname?: string; phone_e164?: string } = {};
      if (body.nickname != null) {
        const nickname = String(body.nickname).trim();
        if (!nickname) return NextResponse.json({ error: "nickname required" }, { status: 400 });
        const clash = await findCustomerByNickname(shop.id, nickname);
        if (clash && clash.id !== customer.id) {
          return NextResponse.json({ error: "Nama pelanggan itu sudah ada." }, { status: 409 });
        }
        patch.nickname = nickname;
      }
      if (body.phone != null) patch.phone_e164 = String(body.phone).trim();
      const updated = await updateCustomerContact(customer.id, patch);
      return NextResponse.json({ customer: updated });
    }

    case "debt.create": {
      // Typed-fields path (M2) or a parsed one-liner. Total recomputed in code.
      const items: ItemInput[] = (body.items ?? []).map((i: ItemInput) => ({
        name: String(i.name),
        qty: Math.max(1, Math.round(Number(i.qty) || 1)),
        price_sen: Math.max(0, Math.round(Number(i.price_sen) || 0)),
      }));
      const total = billTotalSen(items);
      if (!body.customer_nickname || items.length === 0 || !Number.isFinite(total) || total <= 0) {
        return NextResponse.json({ error: "customer_nickname and items required" }, { status: 400 });
      }
      let customer = await findCustomerByNickname(shop.id, body.customer_nickname);
      if (!customer) {
        customer = await createCustomer(shop.id, body.customer_nickname, body.customer_phone ?? "");
      } else if (!customer.phone_e164 && body.customer_phone) {
        // Existing customer with no number: save the one just entered
        // (customers is not append-only; entries is).
        customer = (await saveCustomerPhone(customer.id, body.customer_phone)) ?? customer;
      }
      const cleanNote = typeof body.note === "string" && body.note.trim() ? scrubForPrivacy(body.note.trim()) : null;
      const entry = await appendEntry({
        shop_id: shop.id,
        customer_id: customer.id,
        type: "debt",
        amount_sen: total,
        items,
        note: cleanNote,
      });
      const flags = await setEntryFlags(entry.id, {
        important: Boolean(body.important),
        finished: Boolean(body.finished),
      });
      const token = await issueConfirmToken(customer.id, entry.id);
      const base = new URL(req.url).origin;
      const link = `${base}/c/${token}`;
      const viewToken = await customerViewToken(customer.id);
      // wa_link is null when there is no recipient: the UI shows a copy-link fallback.
      const wa = waLinkOrNull(
        customer.phone_e164,
        confirmMessage({
          shopName: shop.name,
          customerNickname: customer.nickname,
          amountDisplay: senToDisplay(total),
          date: new Date().toLocaleDateString("en-MY"),
          itemsLine: items.map((i) => `${i.name} x${i.qty}`).join(", "),
          url: link,
          code: receiptCode(entry.hash),
        })
      );
      return NextResponse.json({
        entry,
        customer,
        flags,
        confirm_url: link,
        wa_link: wa,
        view_url: `${base}/c/${viewToken ?? ""}`,
        code: receiptCode(entry.hash),
      });
    }

    case "payment.record": {
      const amount = Math.round(Number(body.amount_sen));
      if (!body.customer_id || !Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "customer_id and amount_sen required" }, { status: 400 });
      }
      const payer = await getCustomer(body.customer_id);
      if (!belongsToShop(payer, shop.id)) return NOT_FOUND();
      if (body.bill_id) {
        const paidBill = await getBill(body.bill_id);
        if (!belongsToShop(paidBill, shop.id) || paidBill.customer_id !== payer.id) return NOT_FOUND();
      }
      const entry = await appendEntry({
        shop_id: shop.id,
        customer_id: body.customer_id,
        type: body.bill_id ? "receipt" : "payment",
        amount_sen: amount,
        bill_id: body.bill_id ?? null,
      });
      const customer = await getCustomer(body.customer_id);
      const base = new URL(req.url).origin;
      const viewToken = customer?.phone_e164 ? await customerViewToken(customer.id) : null;
      const wa = customer
        ? waLinkOrNull(
            customer.phone_e164,
            receiptMessage({
              shopName: shop.name,
              customerNickname: customer.nickname,
              amountDisplay: senToDisplay(amount),
              code: receiptCode(entry.hash),
              url: `${base}/c/${viewToken ?? ""}`,
            })
          )
        : null;
      if (body.bill_id) await markBillPaid(body.bill_id);
      const updatedEntries = await entriesForCustomer(body.customer_id);
      if (balanceSen(updatedEntries) <= 0) {
        for (const e of updatedEntries) {
          if (e.type === "debt") await setEntryFlags(e.id, { finished: true });
        }
      }
      return NextResponse.json({ entry, wa_link: wa, code: receiptCode(entry.hash) });
    }

    case "correction.create": {
      const ref = await getEntry(body.ref_entry_id);
      if (!belongsToShop(ref, shop.id)) return NOT_FOUND();
      const amount = Math.round(Number(body.amount_sen));
      if (!Number.isFinite(amount)) {
        return NextResponse.json({ error: "amount_sen required" }, { status: 400 });
      }
      // Reversal of the old entry, then the corrected one; customer confirms both.
      const reversal = await appendEntry({
        shop_id: shop.id,
        customer_id: ref.customer_id,
        type: "correction",
        amount_sen: ref.type === "debt" || ref.type === "opening" ? -ref.amount_sen : ref.amount_sen,
        ref_entry_id: ref.id,
        // Same bill as the entry it corrects, so correcting a cash-sale receipt stays balance-neutral.
        bill_id: ref.bill_id ?? null,
        note: `pembetulan untuk ${receiptCode(ref.hash)}`,
      });
      let corrected = null;
      if (amount > 0 && amount !== ref.amount_sen) {
        const replacementType = ref.type === "payment" || ref.type === "receipt" ? ref.type : "debt";
        corrected = await appendEntry({
          shop_id: shop.id,
          customer_id: ref.customer_id,
          type: replacementType,
          amount_sen: amount,
          items: ref.items,
          ref_entry_id: ref.id,
          bill_id: ref.bill_id ?? null,
          note: "jumlah betul",
        });
      }
      const target = corrected ?? reversal;
      const token = await issueConfirmToken(ref.customer_id, target.id);
      const base = new URL(req.url).origin;
      const link = `${base}/c/${token}`;
      const customer = await getCustomer(ref.customer_id);
      const wa = customer
        ? waLinkOrNull(
            customer.phone_e164,
            confirmMessage({
              shopName: shop.name,
              customerNickname: customer.nickname,
              amountDisplay: senToDisplay(Math.abs(target.amount_sen)),
              date: new Date(target.created_at).toLocaleDateString("en-MY"),
              itemsLine: target.items.length
                ? target.items.map((i) => `${i.name} x${i.qty}`).join(", ")
                : target.note ?? "Pembetulan",
              url: link,
              code: receiptCode(target.hash),
            })
          )
        : null;
      return NextResponse.json({
        reversal,
        corrected,
        confirm_url: link,
        wa_link: wa,
      });
    }

    case "bill.create": {
      const items: ItemInput[] = (body.items ?? []).map((i: ItemInput) => ({
        name: String(i.name),
        qty: Math.max(1, Math.round(Number(i.qty) || 1)),
        price_sen: Math.max(0, Math.round(Number(i.price_sen) || 0)),
      }));
      if (!body.customer_nickname || items.length === 0) {
        return NextResponse.json({ error: "customer_nickname and items required" }, { status: 400 });
      }
      const total = billTotalSen(items); // code, never the model
      let customer = await findCustomerByNickname(shop.id, body.customer_nickname);
      if (!customer) {
        customer = await createCustomer(shop.id, body.customer_nickname, body.customer_phone ?? "");
      }
      const bill = await createBill({
        shop_id: shop.id,
        customer_id: customer.id,
        items,
        total_sen: total,
        photo_path: body.photo_path ?? null,
      });
      const base = new URL(req.url).origin;
      const viewToken = await customerViewToken(customer.id);
      return NextResponse.json({
        bill,
        customer,
        // The viewer's role: helpers don't see the Dah bayar button.
        my_role: guard.ctx.role,
        bill_url: `${base}/c/${viewToken ?? ""}`,
        wa_link: waLinkOrNull(
          customer.phone_e164,
          billMessage({ shopName: shop.name, items, totalDisplay: senToDisplay(total), url: `${base}/c/${viewToken ?? ""}` })
        ),
      });
    }

    case "bill.send_for_confirmation": {
      // Unpaid bill becomes a witnessed debt (M10 -> M3).
      const bill = await getBill(body.bill_id);
      if (!belongsToShop(bill, shop.id)) return NOT_FOUND();
      const entry = await appendEntry({
        shop_id: shop.id,
        customer_id: bill.customer_id,
        type: "debt",
        amount_sen: bill.total_sen,
        items: bill.items_json,
        bill_id: bill.id,
      });
      const customer = await getCustomer(bill.customer_id);
      const token = await issueConfirmToken(bill.customer_id, entry.id);
      const base = new URL(req.url).origin;
      const link = `${base}/c/${token}`;
      const wa = customer
        ? waLinkOrNull(
            customer.phone_e164,
            confirmMessage({
              shopName: shop.name,
              customerNickname: customer.nickname,
              amountDisplay: senToDisplay(bill.total_sen),
              date: new Date(bill.created_at).toLocaleDateString("en-MY"),
              itemsLine: bill.items_json.map((i) => `${i.name} x${i.qty}`).join(", "),
              url: link,
              code: receiptCode(entry.hash),
            })
          )
        : null;
      return NextResponse.json({ entry, confirm_url: link, wa_link: wa });
    }

    case "opening.import": {
      // M1: approved rows become opening balances, labelled "from book, not yet confirmed".
      const rawRows = body.rows as { customer?: unknown; amount_sen?: unknown; item?: unknown }[];
      if (!Array.isArray(rawRows) || rawRows.length === 0) {
        return NextResponse.json({ error: "rows required" }, { status: 400 });
      }
      const rows = rawRows.map((r) => ({
        customer: typeof r?.customer === "string" ? r.customer.trim() : "",
        amount_sen: Math.round(Number(r?.amount_sen)),
        item: typeof r?.item === "string" ? scrubForPrivacy(r.item.trim()) : "",
      }));
      if (rows.some((r) => !r.customer || !Number.isFinite(r.amount_sen) || r.amount_sen <= 0)) {
        return NextResponse.json({ error: "Setiap baris perlu nama pelanggan dan jumlah sah (> 0)." }, { status: 400 });
      }
      const saved = [];
      for (const row of rows) {
        let customer = await findCustomerByNickname(shop.id, row.customer);
        if (!customer) {
          customer = await createCustomer(shop.id, row.customer, "");
        }
        const entry = await appendEntry({
          shop_id: shop.id,
          customer_id: customer.id,
          type: "opening",
          amount_sen: row.amount_sen,
          items: row.item ? [{ name: row.item, qty: 1, price_sen: row.amount_sen }] : [],
          note: "from book, not yet confirmed",
        });
        saved.push({ customer_id: customer.id, entry_id: entry.id, code: receiptCode(entry.hash) });
      }
      return NextResponse.json({ saved });
    }

    case "debt.list": {
      const [debts, allCustomers] = await Promise.all([
        entriesForShop(shop.id, "debt"),
        listCustomers(shop.id),
      ]);
      const customerNames = new Map(allCustomers.map((c) => [c.id, c.nickname]));
      const flagsMap = await getEntryFlagsMap(debts.map((d) => d.id));
      return NextResponse.json({
        debts: debts.map((d) => {
          const flags = flagsMap[d.id] ?? { important: false, finished: false };
          return {
            id: d.id,
            customer_id: d.customer_id,
            customer_nickname: customerNames.get(d.customer_id) ?? "Pelanggan",
            amount_sen: d.amount_sen,
            items: d.items,
            created_at: d.created_at,
            code: receiptCode(d.hash),
            important: flags.important,
            finished: flags.finished,
          };
        }),
      });
    }

    case "entry.set_flags": {
      const entryId = String(body.entry_id ?? "").trim();
      if (!entryId) {
        return NextResponse.json({ error: "entry_id required" }, { status: 400 });
      }
      const entry = await getEntry(entryId);
      if (!entry || entry.shop_id !== shop.id) {
        return NextResponse.json({ error: "entry not found" }, { status: 404 });
      }
      const patch: { important?: boolean; finished?: boolean } = {};
      if (typeof body.important === "boolean") patch.important = body.important;
      if (typeof body.finished === "boolean") patch.finished = body.finished;
      const flags = await setEntryFlags(entryId, patch);
      return NextResponse.json({ entry_id: entryId, flags });
    }

    case "summary": {
      // M5 data: customers with balances computed from entries, never stored.
      const allCustomers = await listCustomers(shop.id);
      const customerEntries = await Promise.all(allCustomers.map((c) => entriesForCustomer(c.id)));
      const allDebtIds = customerEntries.flatMap((entries) =>
        entries.filter((e) => e.type === "debt").map((e) => e.id)
      );
      const flagsMap = await getEntryFlagsMap(allDebtIds);
      const now = Date.now();
      const dayMs = 86400000;
      const totals = { today: 0, week: 0, month: 0, outstanding: 0 };

      const customers = allCustomers.map((c, idx) => {
        const entries = customerEntries[idx];
        const debtIds = entries.filter((e) => e.type === "debt").map((e) => e.id);
        const important_count = debtIds.filter((id) => flagsMap[id]?.important && !flagsMap[id]?.finished).length;
        const unfinished_count = debtIds.filter((id) => !flagsMap[id]?.finished).length;
        const balance_sen = balanceSen(entries);

        totals.outstanding += Math.max(0, balance_sen);
        for (const e of entries) {
          if (e.type !== "debt") continue;
          const age = now - new Date(e.created_at).getTime();
          if (age < dayMs) totals.today += e.amount_sen;
          if (age < 7 * dayMs) totals.week += e.amount_sen;
          if (age < 30 * dayMs) totals.month += e.amount_sen;
        }

        return {
          ...c,
          balance_sen,
          entry_count: entries.length,
          unconfirmed: entries.filter(
            (e) => (e.type === "debt" || e.type === "opening") &&
              !entries.some((x) => x.ref_entry_id === e.id && x.type === "confirm")
          ).length,
          disputed: entries.some((e) => e.type === "dispute"),
          important_count,
          unfinished_count,
        };
      });
      return NextResponse.json({
        shop,
        // The viewer's role so pages can hide owner-only actions up front
        // (Dah bayar, edit maklumat) instead of failing on tap.
        my_role: guard.ctx.role,
        customers: customers.sort((a, b) => b.balance_sen - a.balance_sen),
        totals,
      });
    }

    default:
      return NextResponse.json({ error: `unknown action: ${action}` }, { status: 400 });
  }
}
