// wa.me click-to-chat links. No WhatsApp Business API, no approval. The owner presses send.
import { fmt, itemsLine, type Locale } from "./i18n";
import { senToDisplay } from "./totals";
import { WA } from "./dictionaries/wa";

export function waLink(phoneE164: string, message: string): string {
  // Normalise MY numbers: strip everything but digits, drop a leading
  // international prefix if present, then prepend 60 (MY country code).
  // 019-5671796 -> 60195671796; 6019-5671796 stays 60195671796.
  let digits = phoneE164.replace(/[^\d]/g, "");
  if (digits.startsWith("60") && digits.length >= 10) digits = digits.slice(2);
  digits = "60" + digits.replace(/^0+/, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

// Returns null when no digits exist so callers never emit a broken "https://wa.me/60" link.
export function waLinkOrNull(phoneE164: string | null | undefined, message: string): string | null {
  const digits = (phoneE164 ?? "").replace(/[^\d]/g, "");
  if (!digits) return null;
  return waLink(phoneE164!, message);
}

export function confirmMessage(opts: {
  shopName: string;
  customerNickname: string;
  amountDisplay: string;
  date: string;
  itemsLine: string;
  url: string;
  code: string;
}, lang: Locale): string {
  const w = WA[lang];
  return [
    fmt(w.greeting, { name: opts.customerNickname }),
    ``,
    fmt(w.itemsFrom, { shop: opts.shopName, items: opts.itemsLine }),
    fmt(w.totalOn, { amount: opts.amountDisplay, date: opts.date }),
    fmt(w.code, { code: opts.code }),
    ``,
    fmt(w.confirmHere, { url: opts.url }),
    ``,
    w.thanks,
  ].join("\n");
}

export function billMessage(opts: {
  shopName: string;
  items: { name: string; qty: number; price_sen: number }[];
  totalDisplay: string;
  url: string;
}, lang: Locale): string {
  const w = WA[lang];
  // An unpriced item shows no amount rather than a misleading RM0.00.
  const lines = opts.items.map((i) => `• ${itemsLine([i], lang)}` + (i.price_sen > 0 ? ` — ${senToDisplay(i.price_sen * i.qty)}` : ""));
  return [
    fmt(w.billFrom, { shop: opts.shopName }),
    ``,
    ...lines,
    fmt(w.total, { amount: opts.totalDisplay }),
    ``,
    fmt(w.details, { url: opts.url }),
  ].join("\n");
}

export function receiptMessage(opts: {
  shopName: string;
  customerNickname: string;
  amountDisplay: string;
  code: string;
  url: string;
}, lang: Locale): string {
  const w = WA[lang];
  return [
    fmt(w.receiptFrom, { shop: opts.shopName }),
    ``,
    fmt(w.paymentReceived, { amount: opts.amountDisplay }),
    fmt(w.code, { code: opts.code }),
    ``,
    fmt(w.checkRecord, { url: opts.url }),
    ``,
    w.thanks,
  ].join("\n");
}
