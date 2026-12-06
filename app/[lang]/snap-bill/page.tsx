"use client";

import { senToDisplay } from "@/lib/totals";
import { fmt, formatDate, formatTime } from "@/lib/i18n";
import { ModuleShell, PhotoPicker } from "@/app/module-shell";
import { useT } from "@/app/i18n-provider";
import { ItemRows, itemsProblem, type Item } from "@/app/item-rows";
import { MessageLanguage, useMessageLang } from "@/app/message-language";
import { Tick, toast, useReveal } from "@/app/feedback";
import { useMemo, useState } from "react";
import { downscaleImage } from "@/lib/image";
import { QuotaNote, useQuota } from "@/app/quota-note";
import { useSessionDraft } from "@/app/draft";
import { LIMITS } from "@/lib/input-limits";

const postEntries = (body: object) =>
  fetch("/api/entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export default function SnapBillPage() {
  const { t, locale } = useT();
  const msgLang = useMessageLang();
  const [previews, setPreviews] = useState<string[]>([]);
  const [quota, setQuota] = useQuota("photo");
  const [items, setItems] = useState<Item[] | null>(null);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  // link: the bill view link, then the confirm link once the bill becomes a debt (asDebt).
  const [done, setDone] = useState<{ bill_id: string; customer_id: string; wa_link: string | null; link: string; total: number; asDebt: boolean } | null>(null);
  // What the printed bill shows: kept alongside `done` so print has the line items,
  // customer contact and shop name, which the success panel itself doesn't repeat.
  const [billDoc, setBillDoc] = useState<{
    shopName: string; customer: string; phone: string;
    items: Item[]; total: number; created: string; code: string | null; qr: string | null;
  } | null>(null);
  const [myRole, setMyRole] = useState<"owner" | "helper" | null>(null);
  const [receipt, setReceipt] = useState<{ code: string; wa_link: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const doneRef = useReveal<HTMLDivElement>(done?.bill_id);
  const receiptRef = useReveal<HTMLDivElement>(receipt?.code);

  // Photos and the review card survive leaving the page (audit N15). Once the bill exists
  // the draft goes, so coming back can't make the same bill twice.
  const draft = useMemo(
    () => (!done && (previews.length || items) ? { previews, items, customer, phone } : null),
    [done, previews, items, customer, phone]
  );
  useSessionDraft("bs-draft-bill", draft, (d) => {
    setPreviews(Array.isArray(d.previews) ? d.previews : []);
    setItems(Array.isArray(d.items) ? d.items : null);
    setCustomer(d.customer ?? "");
    setPhone(d.phone ?? "");
  });

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-picking the same file(s)
    if (!files.length) return;
    setError("");
    try {
      // Downscale before preview/send: phone photos can exceed Vercel's 4.5 MB body limit.
      const added: string[] = [];
      for (const file of files) added.push(await downscaleImage(file));
      setPreviews((prev) => [...prev, ...added]);
      setItems(null);
      setDone(null);
      setReceipt(null);
    } catch {
      // lib/image.ts errors are BM-only; the translated line covers both cases.
      setError(t.bill.imageFailed);
    }
  }

  function removePreview(idx: number) {
    setPreviews((prev) => prev.filter((_, i) => i !== idx));
    setItems(null);
    setDone(null);
    setReceipt(null);
  }

  async function readOnePhoto(dataUrl: string) {
    const base64 = dataUrl.split(",")[1];
    const res = await fetch("/api/ocr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: base64, kind: "order" }),
    });
    // The host's 413 page is not JSON, so check it before parsing.
    if (res.status === 413) throw new Error(t.bill.tooBig);
    const json = await res.json().catch(() => ({}));
    setQuota(json.quota);
    if (!res.ok) throw new Error(json.error ?? t.bill.noneOnPhoto);
    if (!json.items?.length) return [];
    return json.items as Item[];
  }

  async function readPhoto() {
    if (!previews.length) return;
    // Each photo is one ILMU read: don't start a batch that the daily limit can't finish.
    if (quota && previews.length > quota.remaining) {
      setError(quota.remaining === 0
        ? t.bill.quotaOut
        : fmt(t.bill.tooMany, { count: previews.length, left: quota.remaining, extra: previews.length - quota.remaining }));
      return;
    }
    setBusy(true); setError(""); setItems(null);
    // Items from photos read before a failure are kept, not thrown away.
    const merged: Item[] = [];
    try {
      for (const p of previews) merged.push(...await readOnePhoto(p));
      setItems(merged);
      if (!merged.length) setError(t.bill.noneFound);
    } catch (err) {
      setItems(merged);
      setError(err instanceof Error ? err.message : t.bill.readFailed);
    } finally {
      setBusy(false);
    }
  }

  async function makeBill() {
    const named = (items ?? []).filter((i) => i.name.trim());
    const problem = itemsProblem(named, t);
    if (problem) return setHint(problem);
    if (!customer.trim()) {
      setHint(t.common.needCustomer);
      document.getElementById("bill-customer")?.focus();
      return;
    }
    setBusy(true); setError(""); setHint("");
    const res = await postEntries({ action: "bill.create", customer_nickname: customer, customer_phone: phone, items: named, msg_lang: msgLang.value });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setHint(json.error ?? t.bill.prepareFailed);
    setReceipt(null);
    setCopied(false);
    if (json.my_role) setMyRole(json.my_role);
    setDone({ bill_id: json.bill.id, customer_id: json.customer.id, wa_link: json.wa_link ?? null, link: json.bill_url, total: json.bill.total_sen, asDebt: false });
    setBillDoc({
      shopName: json.shop_name ?? "",
      customer: json.customer.nickname,
      phone: json.customer.phone_e164 ?? "",
      items: json.bill.items_json,
      total: json.bill.total_sen,
      created: json.bill.created_at,
      code: null,
      qr: json.duitnow_qr_path ?? null,
    });
  }

  async function markPaid() {
    if (!done) return;
    setBusy(true); setError("");
    const res = await postEntries({ action: "payment.record", customer_id: done.customer_id, amount_sen: done.total, bill_id: done.bill_id, msg_lang: msgLang.value });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? t.bill.payFailed);
    setReceipt({ code: json.code, wa_link: json.wa_link ?? null });
    setBillDoc((doc) => (doc ? { ...doc, code: json.code } : doc));
    toast(fmt(t.bill.paidToast, { amount: senToDisplay(done.total) }));
  }

  async function sendForConfirm() {
    if (!done) return;
    setBusy(true); setError("");
    const res = await postEntries({ action: "bill.send_for_confirmation", bill_id: done.bill_id, msg_lang: msgLang.value });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? t.bill.laterFailed);
    setCopied(false);
    setDone({ ...done, wa_link: json.wa_link ?? null, link: json.confirm_url, asDebt: true });
    toast(t.bill.becameDebt);
  }

  async function copyLink() {
    if (!done) return;
    try {
      await navigator.clipboard.writeText(done.link);
      setCopied(true);
    } catch {
      // Clipboard unavailable (e.g. HTTP): the link is shown below to select by hand.
    }
  }

  // Print, then continue straight to WhatsApp when a number is on file. window.print()
  // blocks until the print dialog closes, so opening the link after it fires only when
  // the user finished (or cancelled) printing. Without a number the print still works.
  function printBill() {
    window.print();
    const wa = receipt?.wa_link ?? done?.wa_link;
    if (wa) window.open(wa, "_blank", "noopener");
  }

  const total = items?.reduce((sum, i) => sum + i.qty * i.price_sen, 0) ?? 0;

  return (
    <ModuleShell title={t.nav.snapBill} path="/snap-bill">

      <div className="photo-review">
        <div className="photo-source">
          {/* First visit: say what the photo turns into (audit N9). */}
          {!previews.length && !done && <p className="text-sm text-muted mb-3">{t.bill.intro}</p>}
          <PhotoPicker label={previews.length ? t.bill.addPhoto : t.bill.takePhoto} onChange={onFile} multiple />
          {previews.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {previews.map((p, idx) => (
                <div key={idx} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local data-URL preview, nothing to optimise */}
                  <img src={p} alt={fmt(t.bill.photoAlt, { n: idx + 1 })} className="rounded-xl max-h-48 object-cover" />
                  <button
                    type="button"
                    onClick={() => removePreview(idx)}
                    aria-label={fmt(t.bill.removePhoto, { n: idx + 1 })}
                    data-tip={fmt(t.bill.removePhoto, { n: idx + 1 })}
                    className="absolute top-0 right-0 h-11 w-11 flex items-center justify-center"
                  >
                    <span aria-hidden="true" className="h-7 w-7 flex items-center justify-center rounded-full bg-black/60 text-white text-sm font-bold">×</span>
                  </button>
                </div>
              ))}
            </div>
          )}
          <QuotaNote quota={quota} always />
          {previews.length > 0 && !items && (
            <button onClick={readPhoto} disabled={busy} className="btn btn-primary mt-3">
              {busy ? t.bill.reading : t.bill.read}
            </button>
          )}
          {/* No photo, or ILMU is off: type the order in instead. */}
          {!items && (
            <button type="button" onClick={() => { setError(""); setItems([{ name: "", qty: 1, price_sen: 0 }]); }} className="btn btn-quiet mt-2">
              {t.bill.manual}
            </button>
          )}
          {error && <p role="alert" className="mt-3 mod-error-text text-sm">{error}</p>}
        </div>

        {items && (
          <div className="unfold review-fields rounded-xl surface border p-4">
            <p className="text-sm text-muted">{t.bill.reviewItems}</p>
            <ItemRows items={items} onChange={setItems} />
            <div className="mt-3 flex justify-between font-bold"><span>{t.common.total}</span><span>{senToDisplay(total)}</span></div>

            <label htmlFor="bill-customer" className="block text-xs text-muted mt-4 mb-1">{t.common.customerName}</label>
            <input id="bill-customer" value={customer} maxLength={LIMITS.nickname} onChange={(e) => { setCustomer(e.target.value); setHint(""); }} className="w-full rounded-lg border border-[var(--border)] p-2" />
            <label htmlFor="bill-phone" className="block text-xs text-muted mt-3 mb-1">{t.common.phoneOptional}</label>
            <input id="bill-phone" value={phone} maxLength={LIMITS.phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-[var(--border)] p-2" placeholder={t.common.phonePlaceholder} inputMode="tel" autoComplete="off" />
            <MessageLanguage {...msgLang} />

            <button onClick={makeBill} disabled={busy} className="btn btn-primary mt-3">
              {busy && !done ? t.bill.preparing : t.bill.prepare}
            </button>
            {hint && <p role="alert" className="mt-2 mod-error-text text-sm">{hint}</p>}
          </div>
        )}
      </div>

      {done && (
        <div ref={doneRef} tabIndex={-1} className="mt-6 rounded-xl mod-success border p-4">
          <p className="font-semibold mod-success-text flex items-center gap-2"><Tick />{fmt(t.bill.ready, { amount: senToDisplay(done.total) })}</p>
          {/* Once paid, the receipt is the one thing to send (audit F17). */}
          {receipt ? null : done.wa_link ? (
            <a href={done.wa_link} target="_blank" rel="noreferrer" className="btn btn-primary mt-3">
              {done.asDebt ? t.bill.sendConfirmWa : t.bill.sendWa}
            </a>
          ) : (
            <div className="mt-3">
              <button onClick={copyLink} className="btn btn-primary">{copied ? t.debt.copied : t.bill.copyLink}</button>
              <p className="text-xs text-muted mt-2 break-all">{fmt(t.bill.noPhone, { link: done.link })}</p>
            </div>
          )}
          <button onClick={printBill} className="btn btn-quiet mt-2 no-print">
            {t.bill.printBill}
          </button>
          {!receipt && billDoc?.qr && (
            <div className="mt-3 rounded-lg bg-[var(--card)] border border-[var(--border)] p-3 text-center">
              <p className="text-xs text-muted mb-2">{t.bill.qrHeading}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- shop-uploaded data-URL QR */}
              <img src={billDoc.qr} alt={t.account.qrAlt} className="w-36 h-36 mx-auto object-contain rounded bg-white p-1" />
            </div>
          )}
          {receipt ? (
            <div ref={receiptRef} tabIndex={-1} className="mt-3 rounded-lg bg-[var(--card)] border border-[var(--accent)] p-3 text-sm">
              <p className="mod-success-text font-semibold flex items-center gap-2"><Tick />{t.bill.sealed}</p>
              <p className="mt-1">{t.bill.code} <span className="font-mono font-bold">{receipt.code}</span></p>
              {receipt.wa_link ? (
                <a href={receipt.wa_link} target="_blank" rel="noreferrer" className="btn btn-primary mt-2">{t.common.sendWa}</a>
              ) : (
                <p className="text-muted mt-2 text-xs">{t.common.noPhoneReceipt}</p>
              )}
            </div>
          ) : done.asDebt ? null : myRole === "helper" ? (
            <div className="mt-3">
              <button onClick={sendForConfirm} disabled={busy} className="btn btn-secondary">{t.bill.payLater}</button>
              <p className="text-xs text-muted mt-2 text-center">{t.bill.helperNote}</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button onClick={markPaid} disabled={busy} className="btn btn-primary text-sm">{t.bill.paid}</button>
                <button onClick={sendForConfirm} disabled={busy} className="btn btn-secondary text-sm">{t.bill.payLater}</button>
              </div>
              <p className="text-xs text-muted mt-2">{t.common.bankCheck}</p>
            </>
          )}
        </div>
      )}

      {/* Print-only bill document: the full order on paper, not the success panel. */}
      {done && billDoc && (
        <div className="print-doc" aria-hidden="true">
          <h2 className="print-shop">{billDoc.shopName}</h2>
          <p className="print-meta">
            {formatDate(billDoc.created, locale)} · {formatTime(billDoc.created, locale)}
            {billDoc.code ? <> · {t.bill.code} <span className="font-mono">{billDoc.code}</span></> : null}
          </p>
          <p className="print-customer">{t.common.customerName}: <strong>{billDoc.customer}</strong>{billDoc.phone ? <> · {billDoc.phone}</> : null}</p>
          <table className="print-items">
            <thead>
              <tr><th>{t.items.name}</th><th>{t.items.qty}</th><th>{t.items.price}</th><th>{t.common.total}</th></tr>
            </thead>
            <tbody>
              {billDoc.items.map((i, idx) => (
                <tr key={idx}>
                  <td>{i.name}</td>
                  <td>{i.qty}</td>
                  <td>{senToDisplay(i.price_sen)}</td>
                  <td>{senToDisplay(i.qty * i.price_sen)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={3}>{t.common.total}</td><td><strong>{senToDisplay(billDoc.total)}</strong></td></tr>
            </tfoot>
          </table>
          <p className="print-thanks">{t.common.bankCheck}</p>
          {!billDoc.code && billDoc.qr && (
            <div style={{ marginTop: "14px" }}>
              <p style={{ fontSize: "12px", color: "#444", marginBottom: "6px" }}>{t.bill.qrHeading}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- shop-uploaded data-URL QR */}
              <img src={billDoc.qr} alt={t.account.qrAlt} style={{ width: "140px", height: "140px", objectFit: "contain" }} />
            </div>
          )}
        </div>
      )}
    </ModuleShell>
  );
}
