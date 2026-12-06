// Upper bounds on what one request may store (daily ILMU limits are in lib/limits.ts).
//
// amount_sen is a 32-bit int in Postgres (at most RM21,474,836.47): every amount here stays
// far below that, so a typo or a crafted request gets a clear 400 instead of a failed insert.
// Text caps keep records readable on a phone and keep pages and AI calls small.

export const LIMITS = {
  nickname: 40,
  phone: 20,
  itemName: 80,
  note: 300,
  items: 50,
  qty: 9999,
  // One debt, bill, payment, correction or opening row: at most RM1,000,000.
  entrySen: 100_000_000,
  importRows: 200,
  parseLine: 500,
} as const;

export interface LimitedItem {
  name: string;
  qty: number;
  price_sen: number;
}

// A positive whole amount one entry may hold.
export function amountOk(sen: number): boolean {
  return Number.isInteger(sen) && sen > 0 && sen <= LIMITS.entrySen;
}

// Too many items, too many of one, or a unit price or total past one entry's limit.
export function itemsTooLarge(items: LimitedItem[]): boolean {
  if (items.length > LIMITS.items) return true;
  let total = 0;
  for (const i of items) {
    if (i.qty > LIMITS.qty || i.price_sen > LIMITS.entrySen) return true;
    total += i.qty * i.price_sen;
  }
  return total > LIMITS.entrySen;
}

export function itemNamesTooLong(items: LimitedItem[]): boolean {
  return items.some((i) => i.name.length > LIMITS.itemName);
}

// Phone numbers as owners type them: digits, spaces, +, -, brackets; empty is allowed.
export function phoneOk(phone: string): boolean {
  return phone.length <= LIMITS.phone && /^[+\d\s()-]*$/.test(phone);
}
