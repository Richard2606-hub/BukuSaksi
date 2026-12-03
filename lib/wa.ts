// wa.me click-to-chat links. No WhatsApp Business API, no approval. The owner presses send.

export function waLink(phoneE164: string, message: string): string {
  const digits = phoneE164.replace(/[^\d]/g, "").replace(/^0/, "6"); // normalise MY numbers
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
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
    `Hai ${opts.customerNickname}!`,
    ``,
    `${opts.shopName}: ${opts.itemsLine}`,
    `Jumlah: ${opts.amountDisplay} (${opts.date})`,
    `Kod resit: ${opts.code}`,
    ``,
    `Sila sahkan di sini: ${opts.url}`,
    ``,
    `Terima kasih! 🙏`,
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
    `Terima kasih! 🙏`,
  ].join("\n");
}
