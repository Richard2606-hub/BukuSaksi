import type { Locale } from "../i18n";

// WhatsApp messages to customers, in the *message* language the owner picks,
// which can differ from the owner's screen language. All three languages sit in one
// file (unlike the screen dictionaries) because the client may need any of them.
// en and zh: drafts for native review; customers read these, so review them first.

const ms = {
  greeting: "Hai {name}",
  total: "Jumlah: {amount}",
  totalOn: "Jumlah: {amount} ({date})",
  code: "Kod resit: {code}",
  confirmHere: "Sila sahkan di sini: {url}",
  thanks: "Terima kasih!",
  billFrom: "Bil dari {shop}",
  details: "Butiran: {url}",
  receiptFrom: "Resit daripada {shop}",
  paymentReceived: "Bayaran diterima: {amount}",
  checkRecord: "Semak rekod anda: {url}",
  balanceNudge: "Hai {name}! Baki anda masih {amount}. Boleh jelaskan bila-bila masa. Terima kasih!",
  itemsFrom: "{shop}: {items}",
};

export const WA: Record<Locale, typeof ms> = {
  ms,
  en: {
    greeting: "Hi {name}",
    total: "Total: {amount}",
    totalOn: "Total: {amount} ({date})",
    code: "Receipt code: {code}",
    confirmHere: "Please confirm here: {url}",
    thanks: "Thank you!",
    billFrom: "Bill from {shop}",
    details: "Details: {url}",
    receiptFrom: "Receipt from {shop}",
    paymentReceived: "Payment received: {amount}",
    checkRecord: "Check your record: {url}",
    balanceNudge: "Hi {name}! Your balance is still {amount}. Settle it any time. Thank you!",
    itemsFrom: "{shop}: {items}",
  },
  zh: {
    greeting: "{name}你好",
    total: "总额：{amount}",
    totalOn: "总额：{amount}（{date}）",
    code: "收据编号：{code}",
    confirmHere: "请在这里确认：{url}",
    thanks: "谢谢！",
    billFrom: "{shop}的账单",
    details: "详情：{url}",
    receiptFrom: "{shop}的收据",
    paymentReceived: "已收到付款：{amount}",
    checkRecord: "查看你的记录：{url}",
    balanceNudge: "{name}你好！你的余额还有 {amount}，随时可以还清。谢谢！",
    itemsFrom: "{shop}：{items}",
  },
};
