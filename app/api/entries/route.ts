import { NextRequest, NextResponse } from "next/server";
import {
  getCustomer, findCustomerByNickname, createCustomer,
  appendEntry, createBill, moveBillStatus, entriesForCustomer,
  issueConfirmToken, getEntry, getBill, customerViewToken,
  updateCustomerContact, EntryRefused, resetCustomerViewToken,
  listCustomers, getEntryFlagsMap, setEntryFlags, entriesForShop,
  getBookImport, markImportSaved, logUsage,
} from "@/lib/store";
import type { Bill } from "@/lib/store";
import { fieldAccuracy, tallyToDetail, type ReadRow } from "@/lib/ukur";
import type { ChainEntry } from "@/lib/chain";
import { receiptCode, balanceSen } from "@/lib/chain";
import { billTotalSen, senToDisplay } from "@/lib/totals";
import { billMessage, confirmMessage, receiptMessage, waLinkOrNull } from "@/lib/wa";
import { scrubForPrivacy } from "@/lib/pengawal";
import { requireShop } from "@/lib/auth";
import { belongsToShop } from "@/lib/roles";
import { routeT } from "@/lib/i18n-route";
import { fmt, formatDate, isLocale, itemsLine } from "@/lib/i18n";
import { LIMITS, amountOk, itemNamesTooLong, itemsTooLarge, phoneOk } from "@/lib/input-limits";

interface ItemInput {
  name: string;
  qty: number;
  price_sen: number;
}

// entries API: the owner appends debts and payments; marks bills paid.
// The shop always comes from the signed-in member (requireShop), never from the
// request; every customer, bill and entry id in a request is checked against it.

// Items from the request body, coerced to whole numbers (totals are recomputed in code).
function cleanItems(raw: unknown): ItemInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((i) => ({
    name: String(i?.name ?? "").trim(),
    qty: Math.max(1, Math.round(Number(i?.qty) || 1)),
    price_sen: Math.max(0, Math.round(Number(i?.price_sen) || 0)),
  }));
}

// Find the customer by nickname or create them; save a number on one who had none
// (customers is not append-only; entries is).
async function customerFor(shopId: string, nickname: string, phone: string) {
  const customer = await findCustomerByNickname(shopId, nickname);
  if (!customer) return createCustomer(shopId, nickname, phone);
  if (!customer.phone_e164 && phone) {
    return (await updateCustomerContact(customer.id, { phone_e164: phone })) ?? customer;
  }
  return customer;
}

// Same amount, same customer, not tied to a bill, within this long: likely a second tap.
const REPEAT_PAYMENT_MS = 2 * 60 * 1000;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const action: string = body?.action ?? "";
  const guard = await requireShop(action);
  if (!guard.ok) return guard.res;
  const { shop } = guard.ctx;
  const { t: tr, locale } = await routeT();
  const NOT_FOUND = () => NextResponse.json({ error: tr.errors.recordNotFound }, { status: 404 });
  const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
  const TOO_LARGE = () =>
    bad(fmt(tr.errors.tooLarge, { max: senToDisplay(LIMITS.entrySen), items: LIMITS.items, qty: LIMITS.qty }));
  const TOO_LONG = () =>
    bad(fmt(tr.errors.tooLong, { name: LIMITS.nickname, item: LIMITS.itemName }));
  const BAD_PHONE = () => bad(fmt(tr.errors.phoneInvalid, { max: LIMITS.phone }));
  // Shared by debt.create and bill.create: who it's for and what's on it, within LIMITS.
  const recordProblem = (nickname: string, phone: string, items: ItemInput[]) => {
    if (nickname.length > LIMITS.nickname || itemNamesTooLong(items)) return TOO_LONG();
    if (!phoneOk(phone)) return BAD_PHONE();
    if (itemsTooLarge(items)) return TOO_LARGE();
    return null;
  };
  // Message language: picked by the owner next to the send button (screen language by default).
  // Customer links carry it, so the customer's page opens in the language of the WhatsApp message.
  const lang = isLocale(body?.msg_lang) ? body.msg_lang : locale;
  const base = new URL(req.url).origin;
  const customerLink = (token: string | null | undefined) => `${base}/${lang}/c/${token ?? ""}`;

  switch (action) {
    case "customer.update": {
      // Fix a wrong contact: only the owner, only within this shop, and the
      // nickname must stay unique if it is being changed.
      const customer = await getCustomer(String(body.customer_id ?? ""));
      if (!customer || !belongsToShop(customer, shop.id)) return NOT_FOUND();
      const patch: { nickname?: string; phone_e164?: string } = {};
      if (body.nickname != null) {
        const nickname = String(body.nickname).trim();
        if (!nickname) return NextResponse.json({ error: "nickname required" }, { status: 400 });
        if (nickname.length > LIMITS.nickname) return TOO_LONG();
        const clash = await findCustomerByNickname(shop.id, nickname);
        if (clash && clash.id !== customer.id) {
          return NextResponse.json({ error: tr.errors.customerExists }, { status: 409 });
        }
        patch.nickname = nickname;
      }
      if (body.phone != null) {
        const phone = String(body.phone).trim();
        if (!phoneOk(phone)) return BAD_PHONE();
        patch.phone_e164 = phone;
      }
      const updated = await updateCustomerContact(customer.id, patch);
      return NextResponse.json({ customer: updated });
    }

    case "customer.reset_link": {
      // A record link that reached the wrong person: replace it (owner only, lib/roles.ts).
      const customer = await getCustomer(String(body.customer_id ?? ""));
      if (!customer || !belongsToShop(customer, shop.id)) return NOT_FOUND();
      const viewToken = await resetCustomerViewToken(customer.id);
      return NextResponse.json({ view_token: viewToken });
    }

    case "debt.create": {
      // Typed-fields path (M2) or a parsed one-liner. Total recomputed in code.
      const items = cleanItems(body.items);
      const nickname = String(body.customer_nickname ?? "").trim();
      const phone = String(body.customer_phone ?? "").trim();
      // The note comes from the line reader, not a field the owner types: shorten it, don't refuse.
      const note = typeof body.note === "string" ? body.note.trim().slice(0, LIMITS.note) : "";
      const total = billTotalSen(items);
      if (!nickname || items.length === 0 || !Number.isFinite(total) || total <= 0) {
        return NextResponse.json({ error: "customer_nickname and items required" }, { status: 400 });
      }
      const problem = recordProblem(nickname, phone, items);
      if (problem) return problem;
      const customer = await customerFor(shop.id, nickname, phone);
      const cleanNote = note ? scrubForPrivacy(note) : null;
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
      const link = customerLink(token);
      const viewToken = await customerViewToken(customer.id);
      // wa_link is null when there is no recipient: the UI shows a copy-link fallback.
      const wa = waLinkOrNull(
        customer.phone_e164,
        confirmMessage({
          shopName: shop.name,
          customerNickname: customer.nickname,
          amountDisplay: senToDisplay(total),
          date: formatDate(new Date(), lang),
          itemsLine: itemsLine(items, lang),
          url: link,
          code: receiptCode(entry.hash),
        }, lang)
      );
      return NextResponse.json({
        entry,
        customer,
        flags,
        confirm_url: link,
        wa_link: wa,
        view_url: customerLink(viewToken),
        code: receiptCode(entry.hash),
      });
    }

    case "payment.record": {
      const amount = Math.round(Number(body.amount_sen));
      if (!body.customer_id || !Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json({ error: "customer_id and amount_sen required" }, { status: 400 });
      }
      if (!amountOk(amount)) return TOO_LARGE();
      const customer = await getCustomer(body.customer_id);
      if (!belongsToShop(customer, shop.id)) return NOT_FOUND();
      let billBefore: Bill["status"] | null = null;
      if (body.bill_id) {
        const paidBill = await getBill(body.bill_id);
        if (!belongsToShop(paidBill, shop.id) || paidBill.customer_id !== customer.id) return NOT_FOUND();
        // A second tap must not seal a second receipt for the same bill: mark it paid first,
        // atomically, so of two taps at once only one gets past here.
        if (!(await moveBillStatus(paidBill.id, ["sent", "on_credit"], "paid"))) {
          return NextResponse.json({ error: tr.errors.billPaid }, { status: 409 });
        }
        billBefore = paidBill.status;
      }
      // A payment not tied to a bill has no status to claim, so the same amount for the same
      // customer within a couple of minutes is taken as a second tap (often on another
      // phone) and refused, unless the owner has said it really is another payment.
      const sinceRepeat = Date.now() - REPEAT_PAYMENT_MS;
      const repeatGuard = (prior: ChainEntry[]) =>
        prior.some((e) => e.type === "payment" && e.amount_sen === amount && Date.parse(e.created_at) >= sinceRepeat)
          ? "repeat_payment"
          : null;
      let entry;
      try {
        entry = await appendEntry({
          shop_id: shop.id,
          customer_id: customer.id,
          type: body.bill_id ? "receipt" : "payment",
          amount_sen: amount,
          bill_id: body.bill_id ?? null,
          guard: body.bill_id || body.allow_repeat === true ? undefined : repeatGuard,
        });
      } catch (e) {
        // No receipt was sealed: give the bill back its old status so it can be paid again.
        if (billBefore) await moveBillStatus(body.bill_id, ["paid"], billBefore);
        if (e instanceof EntryRefused) {
          return NextResponse.json(
            { error: fmt(tr.errors.paymentRepeat, { amount: senToDisplay(amount), name: customer.nickname }), code: "repeat_payment" },
            { status: 409 }
          );
        }
        throw e;
      }
      const wa = waLinkOrNull(
        customer.phone_e164,
        receiptMessage({
          shopName: shop.name,
          customerNickname: customer.nickname,
          amountDisplay: senToDisplay(amount),
          code: receiptCode(entry.hash),
          url: customerLink(customer.view_token),
        }, lang)
      );
      const updatedEntries = await entriesForCustomer(body.customer_id);
      if (balanceSen(updatedEntries) <= 0) {
        for (const e of updatedEntries) {
          if (e.type === "debt") await setEntryFlags(e.id, { finished: true });
        }
      }
      return NextResponse.json({ entry, wa_link: wa, code: receiptCode(entry.hash) });
    }

    case "correction.create": {
      const ref = await getEntry(String(body.ref_entry_id ?? ""));
      if (!belongsToShop(ref, shop.id)) return NOT_FOUND();
      // Only money entries can be corrected; a confirm/dispute/correction carries no balance of its own.
      const addsToBalance = ref.type === "debt" || ref.type === "opening";
      if (!addsToBalance && ref.type !== "payment" && ref.type !== "receipt") {
        return NextResponse.json({ error: tr.errors.cannotCorrect }, { status: 400 });
      }
      const existing = await entriesForCustomer(ref.customer_id);
      if (existing.some((e) => e.type === "correction" && e.ref_entry_id === ref.id)) {
        return NextResponse.json({ error: tr.errors.alreadyCorrected }, { status: 409 });
      }
      // amount_sen: the right amount, or 0 to cancel the entry.
      const amount = Math.round(Number(body.amount_sen));
      if (!Number.isFinite(amount) || amount < 0 || amount === ref.amount_sen) {
        return NextResponse.json({ error: "amount_sen must be 0 or a new amount" }, { status: 400 });
      }
      if (amount > 0 && !amountOk(amount)) return TOO_LARGE();
      // Reversal of the old entry, then the corrected one of the same kind; customer confirms both.
      // The guard checks again as the reversal is added, so two taps at once (even on two
      // phones) can't both correct the same entry.
      let reversal;
      try {
        reversal = await appendEntry({
          shop_id: shop.id,
          customer_id: ref.customer_id,
          type: "correction",
          amount_sen: addsToBalance ? -ref.amount_sen : ref.amount_sen,
          ref_entry_id: ref.id,
          note: `pembetulan untuk ${receiptCode(ref.hash)}`,
          guard: (prior) =>
            prior.some((e) => e.type === "correction" && e.ref_entry_id === ref.id) ? "already_corrected" : null,
        });
      } catch (e) {
        if (e instanceof EntryRefused) {
          return NextResponse.json({ error: tr.errors.alreadyCorrected }, { status: 409 });
        }
        throw e;
      }
      let corrected = null;
      if (amount > 0) {
        corrected = await appendEntry({
          shop_id: shop.id,
          customer_id: ref.customer_id,
          type: addsToBalance ? "debt" : ref.type,
          amount_sen: amount,
          items: ref.items,
          ref_entry_id: ref.id,
          bill_id: ref.bill_id,
          note: "jumlah betul",
        });
      }
      const targetEntry = corrected ?? reversal;
      const token = await issueConfirmToken(ref.customer_id, targetEntry.id);
      const link = customerLink(token);
      const customer = await getCustomer(ref.customer_id);
      const itemSummary = ref.items.length > 0 ? itemsLine(ref.items, lang) : tr.customer.types.correction;
      const wa = customer
        ? waLinkOrNull(
            customer.phone_e164,
            confirmMessage({
              shopName: shop.name,
              customerNickname: customer.nickname,
              amountDisplay: senToDisplay(amount),
              date: formatDate(new Date(), lang),
              itemsLine: itemSummary,
              url: link,
              code: receiptCode(targetEntry.hash),
            }, lang)
          )
        : null;
      const after = await entriesForCustomer(ref.customer_id);
      if (balanceSen(after) <= 0) {
        for (const e of after) {
          if (e.type === "debt") await setEntryFlags(e.id, { finished: true });
        }
      }
      return NextResponse.json({
        reversal,
        corrected,
        confirm_url: link,
        wa_link: wa,
        code: receiptCode(targetEntry.hash),
      });
    }

    case "bill.create": {
      const items = cleanItems(body.items);
      const nickname = String(body.customer_nickname ?? "").trim();
      const total = billTotalSen(items); // code, never the model
      if (!nickname || items.length === 0 || total <= 0) {
        return NextResponse.json({ error: "customer_nickname and priced items required" }, { status: 400 });
      }
      const phone = String(body.customer_phone ?? "").trim();
      const problem = recordProblem(nickname, phone, items);
      if (problem) return problem;
      const customer = await customerFor(shop.id, nickname, phone);
      // Photos aren't kept (see /privacy); a storage path is the only thing accepted here.
      const photoPath =
        typeof body.photo_path === "string" && /^[\w./-]{1,200}$/.test(body.photo_path) && !body.photo_path.includes("..")
          ? body.photo_path
          : null;
      const bill = await createBill({
        shop_id: shop.id,
        customer_id: customer.id,
        items,
        total_sen: total,
        photo_path: photoPath,
      });
      const viewToken = await customerViewToken(customer.id);
      return NextResponse.json({
        bill,
        customer,
        // The viewer's role: helpers don't see the Dah bayar button.
        my_role: guard.ctx.role,
        shop_name: shop.name,
        duitnow_qr_path: shop.duitnow_qr_path ?? null,
        bill_url: customerLink(viewToken),
        wa_link: waLinkOrNull(
          customer.phone_e164,
          billMessage({ shopName: shop.name, items, totalDisplay: senToDisplay(total), url: customerLink(viewToken) }, lang)
        ),
      });
    }

    case "bill.send_for_confirmation": {
      // Unpaid bill becomes a witnessed debt (M10 -> M3), once: not after it was paid or already sent.
      const bill = await getBill(String(body.bill_id ?? ""));
      if (!belongsToShop(bill, shop.id)) return NOT_FOUND();
      // Claim the bill first, atomically: of two taps at once only one turns it into a debt.
      if (bill.status !== "sent" || !(await moveBillStatus(bill.id, ["sent"], "on_credit"))) {
        const now = bill.status === "sent" ? (await getBill(bill.id))?.status : bill.status;
        return NextResponse.json(
          { error: now === "paid" ? tr.errors.billPaid : tr.errors.billIsDebt },
          { status: 409 }
        );
      }
      let entry;
      try {
        entry = await appendEntry({
          shop_id: shop.id,
          customer_id: bill.customer_id,
          type: "debt",
          amount_sen: bill.total_sen,
          items: bill.items_json,
          bill_id: bill.id,
        });
      } catch (e) {
        await moveBillStatus(bill.id, ["on_credit"], "sent");
        throw e;
      }
      const customer = await getCustomer(bill.customer_id);
      const token = await issueConfirmToken(bill.customer_id, entry.id);
      const link = customerLink(token);
      const wa = customer
        ? waLinkOrNull(
            customer.phone_e164,
            confirmMessage({
              shopName: shop.name,
              customerNickname: customer.nickname,
              amountDisplay: senToDisplay(bill.total_sen),
              date: formatDate(bill.created_at, lang),
              itemsLine: itemsLine(bill.items_json, lang),
              url: link,
              code: receiptCode(entry.hash),
            }, lang)
          )
        : null;
      return NextResponse.json({ entry, confirm_url: link, wa_link: wa });
    }

    case "opening.import": {
      // M1: approved rows become opening balances, labelled "from book, not yet confirmed".
      // Check every row first so a bad row can't leave half a page imported.
      const rows = Array.isArray(body.rows)
        ? (body.rows as { customer?: unknown; amount_sen?: unknown; item?: unknown }[]).map((r) => ({
            customer: String(r?.customer ?? "").trim(),
            amount_sen: Math.round(Number(r?.amount_sen)),
            item: scrubForPrivacy(String(r?.item ?? "").trim()),
          }))
        : [];
      if (rows.length === 0) {
        return NextResponse.json({ error: "rows required" }, { status: 400 });
      }
      if (rows.length > LIMITS.importRows) return bad(fmt(tr.errors.importTooMany, { max: LIMITS.importRows }));
      const badRow = rows.findIndex((r) => !r.customer || !Number.isFinite(r.amount_sen) || r.amount_sen <= 0);
      if (badRow !== -1) {
        return NextResponse.json({ error: fmt(tr.errors.importRow, { row: badRow + 1 }) }, { status: 400 });
      }
      if (rows.some((r) => r.customer.length > LIMITS.nickname || r.item.length > LIMITS.itemName)) return TOO_LONG();
      if (rows.some((r) => !amountOk(r.amount_sen))) return TOO_LARGE();
      const saved = [];
      for (const row of rows) {
        const customer = await customerFor(shop.id, row.customer, "");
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
      // M9: how many fields the model had right before the owner's review, on the rows kept.
      // Counted once per photo, and only against what the server itself kept from the read.
      const importId = typeof body.import_id === "string" ? body.import_id : "";
      const read = importId ? await getBookImport(shop.id, importId) : undefined;
      const aiRows = (read?.ocr_json as { rows?: ReadRow[] } | null)?.rows;
      if (read && read.kind === "page" && Array.isArray(aiRows)) {
        const kept = (body.rows as { ai_index?: unknown; customer?: unknown; item?: unknown; amount_sen?: unknown }[])
          .filter((r) => Number.isInteger(r?.ai_index))
          .map((r) => ({ ...r, ai_index: Number(r.ai_index) }));
        const tally = fieldAccuracy(aiRows, kept);
        if (await markImportSaved(shop.id, read.id, tally)) {
          await logUsage(shop.id, "import_accuracy", tallyToDetail(tally));
        }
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

        const correctedIds = new Set(
          entries.filter((e) => e.type === "correction" && e.ref_entry_id).map((e) => e.ref_entry_id!)
        );
        const disputedTargetIds = new Set(
          entries.filter((e) => e.type === "dispute" && e.ref_entry_id).map((e) => e.ref_entry_id!)
        );
        const correctable_entries = entries
          .filter((e) => (e.type === "debt" || e.type === "opening" || e.type === "payment" || e.type === "receipt") && !correctedIds.has(e.id))
          .map((e) => ({
            id: e.id,
            type: e.type,
            amount_sen: e.amount_sen,
            created_at: e.created_at,
            code: receiptCode(e.hash),
            disputed: disputedTargetIds.has(e.id),
          }))
          .sort((a, b) => Number(b.disputed) - Number(a.disputed) || b.created_at.localeCompare(a.created_at));

        return {
          ...c,
          balance_sen,
          // Money entries only: a confirm or dispute isn't a new "catatan" (audit N18).
          entry_count: entries.filter((e) => e.type !== "confirm" && e.type !== "dispute").length,
          unconfirmed: entries.filter(
            (e) => (e.type === "debt" || e.type === "opening") &&
              !entries.some((x) => x.ref_entry_id === e.id && x.type === "confirm")
          ).length,
          disputed: entries.some((e) => e.type === "dispute" && (!e.ref_entry_id || !correctedIds.has(e.ref_entry_id))),
          correctable_entries,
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
