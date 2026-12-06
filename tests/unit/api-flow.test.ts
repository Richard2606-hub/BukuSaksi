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

    const okConfirm = await confirmPOST(
      jsonReq("http://localhost:3000/api/confirm", "POST", { token: confirmToken, decision: "confirm" })
    );
    expect(okConfirm.status).toBe(200);

    // One-time token cannot be reused.
    const replay = await confirmPOST(
      jsonReq("http://localhost:3000/api/confirm", "POST", { token: confirmToken, decision: "dispute" })
    );
    expect(replay.status).toBe(410);

    const semakRes = await confirmPUT(
      jsonReq("http://localhost:3000/api/confirm", "PUT", { token: getJson.view_token })
    );
    expect(semakRes.status).toBe(200);
    const semak = await semakRes.json();
    expect(semak.server_ok).toBe(true);
    expect(semak.issues).toEqual([]);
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
});
