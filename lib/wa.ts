// wa.me click-to-chat links. No WhatsApp Business API, no approval. The owner presses send.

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
}): string {
  return [
 `Hai ${opts.customerNickname}`,
 ``,
 `${opts.shopName}: ${opts.itemsLine}`,
 `Jumlah: ${opts.amountDisplay} (${opts.date})`,
 `Kod resit: ${opts.code}`,
 ``,
 `Sila sahkan di sini: ${opts.url}`,
 ``,
 `Terima kasih!`,
  ].join("\n");
}

export function billMessage(opts: {
  shopName: string;
  items: { name: string; qty: number; price_sen: number }[];
  totalDisplay: string;
  url: string;
}): string {
  const lines = opts.items.map((i) => `• ${i.name} x${i.qty} — RM${(i.price_sen * i.qty / 100).toFixed(2)}`);
  return [
 `Bil dari ${opts.shopName}`,
 ``,
    ...lines,
 `Jumlah: ${opts.totalDisplay}`,
 ``,
 `Butiran: ${opts.url}`,
  ].join("\n");
}

export function receiptMessage(opts: {
  shopName: string;
  customerNickname: string;
  amountDisplay: string;
  code: string;
  url: string;
}): string {
  return [
 `Resit daripada ${opts.shopName}`,
 ``,
 `Bayaran diterima: ${opts.amountDisplay}`,
 `Kod resit: ${opts.code}`,
 ``,
 `Semak rekod anda: ${opts.url}`,
 ``,
 `Terima kasih!`,
  ].join("\n");
}
