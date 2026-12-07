import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { POST as entriesPOST } from "@/app/api/entries/route";
import { GET as confirmGET, POST as confirmPOST, PUT as confirmPUT } from "@/app/api/confirm/route";
import { POST as reminderPOST } from "@/app/api/reminder/route";
import { POST as parsePOST } from "@/app/api/parse/route";
import { PATCH as shopPATCH } from "@/app/api/shop/route";
import { GET as ukurGET } from "@/app/api/ukur/route";
import { deleteShopEverything, keepPhotoRead, localDevShop } from "@/lib/store";

// Route handlers read the language cookie; called directly there is no request, so no cookie.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

function jsonReq(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("API flow (local store)", () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;
  let prevSupabase: string | undefined;
  let prevIlmu: string | undefined;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bukusaksi-api-test-"));
    prevDataDir = process.env.BUKUSAKSI_DATA_DIR;
    prevSupabase = process.env.SUPABASE_URL;
    prevIlmu = process.env.ILMU_API_KEY;
    process.env.BUKUSAKSI_DATA_DIR = tmpDir;
    delete process.env.SUPABASE_URL;
    delete process.env.ILMU_API_KEY;
  });

  afterAll(() => {
    if (prevDataDir === undefined) delete process.env.BUKUSAKSI_DATA_DIR;
    else process.env.BUKUSAKSI_DATA_DIR = prevDataDir;
    if (prevSupabase !== undefined) process.env.SUPABASE_URL = prevSupabase;
    if (prevIlmu !== undefined) process.env.ILMU_API_KEY = prevIlmu;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates debt with code-computed total, scrubs IC, confirms once, and verifies chain", async () => {
    const createRes = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", {
        action: "debt.create",
        customer_nickname: "Ah Chong",
        customer_phone: "",
        items: [{ name: "Milo", qty: 2, price_sen: 350 }],
        total_sen: 100, // tampered total must be ignored
        note: "IC 890123-45-6789",
      })
    );
    expect(createRes.status).toBe(200);
    const created = await createRes.json();
    expect(created.entry.amount_sen).toBe(700);
    expect(created.entry.note).toBe("IC [•••]");
    expect(created.wa_link).toBeNull();

    const confirmToken = created.confirm_url.split("/c/")[1];
    const getRes = await confirmGET(new NextRequest(`http://localhost:3000/api/confirm?token=${confirmToken}`));
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.is_confirm_token).toBe(true);
    expect(getJson.balance_sen).toBe(700);
    // A confirm link doesn't give away the record link; the answer does (below).
    expect(getJson.view_token).toBeNull();

    const okConfirm = await confirmPOST(
      jsonReq("http://localhost:3000/api/confirm", "POST", { token: confirmToken, decision: "confirm" })
    );
    expect(okConfirm.status).toBe(200);
    const viewToken = (await okConfirm.json()).view_url.split("/c/")[1];

    // One-time token cannot be reused.
    const replay = await confirmPOST(
      jsonReq("http://localhost:3000/api/confirm", "POST", { token: confirmToken, decision: "dispute" })
    );
    expect(replay.status).toBe(410);

    const semakRes = await confirmPUT(
      jsonReq("http://localhost:3000/api/confirm", "PUT", { token: viewToken })
    );
    expect(semakRes.status).toBe(200);
    const semak = await semakRes.json();
    expect(semak.server_ok).toBe(true);
    expect(semak.issues).toEqual([]);
  });

  it("runs out confirm links after 30 days, and replaces a record link that reached the wrong person", async () => {
    const post = (body: unknown) => entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", body));
    const get = (token: string) => confirmGET(new NextRequest(`http://localhost:3000/api/confirm?token=${token}`));
    const answer = (token: string) =>
      confirmPOST(jsonReq("http://localhost:3000/api/confirm", "POST", { token, decision: "confirm" }));

    const first = await (await post({ action: "debt.create", customer_nickname: "Leaky", items: [{ name: "Gula", qty: 1, price_sen: 300 }] })).json();
    const second = await (await post({ action: "debt.create", customer_nickname: "Leaky", items: [{ name: "Teh", qty: 1, price_sen: 200 }] })).json();
    const answered = first.confirm_url.split("/c/")[1];
    const waiting = second.confirm_url.split("/c/")[1];
    const oldView = first.view_url.split("/c/")[1];
    expect((await answer(answered)).status).toBe(200);

    // 31 days on: an old confirm message neither shows the record nor takes an answer.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000);
    try {
      const late = await get(waiting);
      expect(late.status).toBe(410);
      expect((await late.json()).expired).toBe(true);
      expect((await answer(waiting)).status).toBe(410);
      // The record link itself doesn't run out.
      expect((await get(oldView)).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }

    // The owner replaces the record link: the old one and answered confirm links stop at once;
    // a confirm link still waiting for an answer keeps working.
    const customerId = first.entry.customer_id;
    const reset = await post({ action: "customer.reset_link", customer_id: customerId });
    expect(reset.status).toBe(200);
    const newView = (await reset.json()).view_token;
    expect(newView).not.toBe(oldView);
    expect((await get(oldView)).status).toBe(404);
    expect((await get(answered)).status).toBe(404);
    expect((await get(newView)).status).toBe(200);
    const stillWaiting = await get(waiting);
    expect(stillWaiting.status).toBe(200);
    expect((await stillWaiting.json()).view_token).toBeNull();
    expect((await answer(waiting)).status).toBe(200);
  });

  it("drafts Manglish fallback reminders and omits wa_link without phone", async () => {
    const summaryRes = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", { action: "summary" })
    );
    const summary = await summaryRes.json();
    const customer = summary.customers.find((c: { nickname: string }) => c.nickname === "Ah Chong");
    expect(customer).toBeDefined();

    const remRes = await reminderPOST(
      jsonReq("http://localhost:3000/api/reminder", "POST", {
        customer_id: customer.id,
        tone: "lembut",
        language: "manglish",
      })
    );
    expect(remRes.status).toBe(200);
    const rem = await remRes.json();
    expect(rem.draft).toContain("RM7.00");
    expect(rem.draft).not.toContain("RMRM");
    expect(rem.draft).toContain("free ya");
    expect(rem.wa_link).toBeNull();
    expect(rem.tone_check.ok).toBe(true);
  });

  it("validates opening.import rows and parses bill mode locally", async () => {
    const badImport = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", {
        action: "opening.import",
        rows: [{ customer: "", amount_sen: 0 }],
      })
    );
    expect(badImport.status).toBe(400);

    const billParse = await parsePOST(
      jsonReq("http://localhost:3000/api/parse", "POST", {
        line: "2 roti 1 milo 8.50",
        mode: "bill",
      })
    );
    expect(billParse.status).toBe(200);
    const parsed = await billParse.json();
    expect(parsed.items).toHaveLength(2);
    expect(parsed.source).toBe("local");
  });

  it("refuses amounts, names and lines past the limits", async () => {
    const post = (body: unknown) => entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", body));
    const debt = (over: Record<string, unknown>) =>
      post({ action: "debt.create", customer_nickname: "Limit", items: [{ name: "Milo", qty: 1, price_sen: 100 }], ...over });

    // Past the 32-bit amount column and absurd numbers: a clear 400, never a failed insert.
    expect((await debt({ items: [{ name: "x", qty: 1, price_sen: 3_000_000_000 }] })).status).toBe(400);
    expect((await debt({ items: [{ name: "x", qty: 1e6, price_sen: 1e300 }] })).status).toBe(400);
    expect((await debt({ items: Array.from({ length: 51 }, () => ({ name: "y", qty: 1, price_sen: 1 })) })).status).toBe(400);
    expect((await debt({ customer_nickname: "N".repeat(41) })).status).toBe(400);
    expect((await debt({ items: [{ name: "z".repeat(81), qty: 1, price_sen: 100 }] })).status).toBe(400);
    expect((await debt({ customer_phone: "abc<script>" })).status).toBe(400);
    // A long note from the line reader is shortened, not refused.
    const noted = await debt({ note: "n".repeat(1000) });
    expect(noted.status).toBe(200);
    expect((await noted.json()).entry.note).toHaveLength(300);

    const created = await (await debt({})).json();
    const pay = await post({ action: "payment.record", customer_id: created.customer.id, amount_sen: 3_000_000_000 });
    expect(pay.status).toBe(400);

    const rows = Array.from({ length: 201 }, (_, i) => ({ customer: `Row ${i}`, amount_sen: 100 }));
    expect((await post({ action: "opening.import", rows })).status).toBe(400);

    const longLine = await parsePOST(
      jsonReq("http://localhost:3000/api/parse", "POST", { line: "Ali " + "2 roti ".repeat(100) + "8.50" })
    );
    expect(longLine.status).toBe(400);

    const bogusPhoto = await post({
      action: "bill.create",
      customer_nickname: "Photo",
      items: [{ name: "a", qty: 1, price_sen: 100 }],
      photo_path: "javascript:alert(1)",
    });
    expect((await bogusPhoto.json()).bill.photo_path).toBeNull();
  });

  it("turns a bill into a debt, or seals its receipt, only once when tapped twice at the same time", async () => {
    const post = (body: unknown) => entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", body));
    const makeBill = async (nickname: string) =>
      (await (await post({ action: "bill.create", customer_nickname: nickname, items: [{ name: "Nasi", qty: 1, price_sen: 2000 }] })).json()).bill;

    const later = await makeBill("Twice Later");
    const sends = await Promise.all(
      Array.from({ length: 6 }, () => post({ action: "bill.send_for_confirmation", bill_id: later.id }))
    );
    expect(sends.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409]);

    const paid = await makeBill("Twice Paid");
    const pays = await Promise.all(
      Array.from({ length: 6 }, () =>
        post({ action: "payment.record", customer_id: paid.customer_id, bill_id: paid.id, amount_sen: 2000 })
      )
    );
    expect(pays.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409]);

    // The debt from "Bayar nanti" can still be paid once, and only once.
    const payLater = await Promise.all(
      Array.from({ length: 3 }, () =>
        post({ action: "payment.record", customer_id: later.customer_id, bill_id: later.id, amount_sen: 2000 })
      )
    );
    expect(payLater.map((r) => r.status).sort()).toEqual([200, 409, 409]);

    const summary = await (await post({ action: "summary" })).json();
    const balanceOf = (name: string) =>
      summary.customers.find((c: { nickname: string }) => c.nickname === name).balance_sen;
    expect(balanceOf("Twice Later")).toBe(0);
    expect(balanceOf("Twice Paid")).toBe(0);
  });

  it("saves one correction, and one payment not tied to a bill, when tapped twice at the same time", async () => {
    const post = (body: unknown) => entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", body));
    const debt = await (
      await post({ action: "debt.create", customer_nickname: "Two Phones", items: [{ name: "Beras", qty: 1, price_sen: 5000 }] })
    ).json();
    const customerId = debt.entry.customer_id;

    // Two phones correct the same entry at once: one correction, one "already corrected".
    const fixes = await Promise.all(
      Array.from({ length: 4 }, () => post({ action: "correction.create", ref_entry_id: debt.entry.id, amount_sen: 4000 }))
    );
    expect(fixes.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);

    // Two phones save the same cash payment at once: one saved, the rest asked to check.
    const pays = await Promise.all(
      Array.from({ length: 4 }, () => post({ action: "payment.record", customer_id: customerId, amount_sen: 1000 }))
    );
    expect(pays.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    const refused = await pays.find((r) => r.status === 409)!.json();
    expect(refused.code).toBe("repeat_payment");
    expect(refused.error).toContain("RM10.00");

    // A different amount isn't a repeat; the same amount goes through once the owner says so.
    expect((await post({ action: "payment.record", customer_id: customerId, amount_sen: 500 })).status).toBe(200);
    expect(
      (await post({ action: "payment.record", customer_id: customerId, amount_sen: 1000, allow_repeat: true })).status
    ).toBe(200);

    const summary = await (await post({ action: "summary" })).json();
    const balance = summary.customers.find((c: { nickname: string }) => c.nickname === "Two Phones").balance_sen;
    expect(balance).toBe(4000 - 1000 - 500 - 1000);
  });

  it("handles dispute -> correction.create -> customer confirm and DuitNow QR upload", async () => {
    const qrData =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const qrSet = await shopPATCH(
      jsonReq("http://localhost:3000/api/shop", "PATCH", { duitnow_qr_path: qrData })
    );
    expect(qrSet.status).toBe(200);
    expect((await qrSet.json()).shop.duitnow_qr_path).toBe(qrData);

    const billRes = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", {
        action: "bill.create",
        customer_nickname: "Mutu",
        customer_phone: "0123456789",
        items: [{ name: "Kopi", qty: 1, price_sen: 250 }],
      })
    );
    expect(billRes.status).toBe(200);
    expect((await billRes.json()).duitnow_qr_path).toBe(qrData);

    const debtRes = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", {
        action: "debt.create",
        customer_nickname: "Mutu",
        customer_phone: "0123456789",
        items: [{ name: "Roti", qty: 1, price_sen: 5000 }],
      })
    );
    const debt = await debtRes.json();
    const firstToken = debt.confirm_url.split("/c/")[1];
    await confirmPOST(
      jsonReq("http://localhost:3000/api/confirm", "POST", { token: firstToken, decision: "dispute" })
    );

    const fixRes = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", {
        action: "correction.create",
        ref_entry_id: debt.entry.id,
        amount_sen: 500,
      })
    );
    expect(fixRes.status).toBe(200);
    const fix = await fixRes.json();
    expect(fix.reversal.amount_sen).toBe(-5000);
    expect(fix.corrected.amount_sen).toBe(500);
    expect(fix.wa_link).toContain("https://wa.me/60123456789?text=");

    // Cannot correct the same entry twice.
    const dupFix = await entriesPOST(
      jsonReq("http://localhost:3000/api/entries", "POST", {
        action: "correction.create",
        ref_entry_id: debt.entry.id,
        amount_sen: 600,
      })
    );
    expect(dupFix.status).toBe(409);

    // Customer confirms the corrected entry and sees DuitNow QR + RM5.00 balance.
    const fixToken = fix.confirm_url.split("/c/")[1];
    const custView = await confirmGET(new NextRequest(`http://localhost:3000/api/confirm?token=${fixToken}`));
    const custJson = await custView.json();
    expect(custJson.balance_sen).toBe(500);
    expect(custJson.duitnow_qr_path).toBe(qrData);

    const okFix = await confirmPOST(
      jsonReq("http://localhost:3000/api/confirm", "POST", { token: fixToken, decision: "confirm" })
    );
    expect(okFix.status).toBe(200);

    const qrClear = await shopPATCH(
      jsonReq("http://localhost:3000/api/shop", "PATCH", { duitnow_qr_path: null })
    );
    expect(qrClear.status).toBe(200);
    expect((await qrClear.json()).shop.duitnow_qr_path).toBeNull();
  });

  it("keeps a page photo, measures reading accuracy once, and counts a payment after a reminder", async () => {
    const shop = await localDevShop();
    const ai = { rows: [
      { customer: "Mak Limah", item: "beras", amount_sen: 1250, date_text: "", paid: false, confidence: 0.9 },
      { customer: "Raju", item: "gula", amount_sen: 800, date_text: "", paid: false, confidence: 0.5 },
      { customer: "Siti", item: "minyak", amount_sen: 999, date_text: "", paid: true, confidence: 0.8 },
    ] };
    const importId = await keepPhotoRead(shop.id, "page", Buffer.from("fake jpeg").toString("base64"), ai);
    expect(importId).toBeTruthy();
    const photoDir = path.join(tmpDir, "photos", shop.id);
    expect(fs.readdirSync(photoDir, { recursive: true }).some((f) => String(f).endsWith(".jpg"))).toBe(true);

    // The owner fixes Raju's amount and skips Siti: 6 fields checked, 5 right.
    const rows = [
      { ...ai.rows[0], ai_index: 0 },
      { ...ai.rows[1], amount_sen: 850, ai_index: 1 },
    ];
    const save = () => entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", { action: "opening.import", rows, import_id: importId }));
    expect((await save()).status).toBe(200);
    // Saving the same read again records the rows but doesn't count the accuracy twice.
    expect((await save()).status).toBe(200);

    let ukur = await (await ukurGET()).json();
    expect(ukur.reading).toMatchObject({ correct: 5, total: 6, pages: 1 });
    expect(ukur.reading.amount).toEqual({ correct: 1, total: 2 });

    // A reminder, then a payment: one more reminder, and it was followed by a payment.
    const customerId = (await (await entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", {
      action: "debt.create", customer_nickname: "Kak Ros", customer_phone: "", items: [{ name: "telur", qty: 1, price_sen: 1500 }],
    }))).json()).entry.customer_id;
    const before = (await (await ukurGET()).json()).after_reminders;
    expect((await reminderPOST(jsonReq("http://localhost:3000/api/reminder", "POST", { customer_id: customerId, tone: "lembut", language: "bm" }))).status).toBe(200);
    ukur = await (await ukurGET()).json();
    expect(ukur.after_reminders).toMatchObject({ reminders: before.reminders + 1, paid: before.paid, waiting: before.waiting + 1 });
    expect(ukur.recent.find((e: { kind: string }) => e.kind === "reminder_drafted").name).toBe("Kak Ros");
    expect((await entriesPOST(jsonReq("http://localhost:3000/api/entries", "POST", {
      action: "payment.record", customer_id: customerId, amount_sen: 1500,
    }))).status).toBe(200);
    ukur = await (await ukurGET()).json();
    expect(ukur.after_reminders).toMatchObject({ reminders: before.reminders + 1, paid: before.paid + 1, waiting: before.waiting });
  });

  it("deletes a shop with every record and photo in it", async () => {
    const shop = await localDevShop();
    await keepPhotoRead(shop.id, "order", Buffer.from("fake").toString("base64"), { items: [] });
    expect(await deleteShopEverything(shop.id)).toBe("deleted");
    const db = JSON.parse(fs.readFileSync(path.join(tmpDir, "db.json"), "utf8"));
    for (const table of ["customers", "bills", "entries", "usage", "book_imports"]) {
      expect(db[table].filter((r: { shop_id: string }) => r.shop_id === shop.id)).toEqual([]);
    }
    expect(db.shops.some((s: { id: string }) => s.id === shop.id)).toBe(false);
    expect(Object.keys(db.confirm_tokens)).toEqual([]);
    expect(fs.existsSync(path.join(tmpDir, "photos", shop.id))).toBe(false);
    expect(await deleteShopEverything(shop.id)).toBe("not_found");
  });
});
