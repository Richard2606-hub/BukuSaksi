// Deterministic fallback for Catat hutang when ILMU is off, failing or over its daily limit.
import { ringgitToSen } from "./totals";
import { fitItemsToTotal } from "./items";

function parseItemsAndTotal(itemsRaw: string, totalRaw: string) {
  const totalSen = ringgitToSen(totalRaw.replace(/^rm/i, ""));
  if (!Number.isFinite(totalSen) || totalSen <= 0) return null;

  const items: { name: string; qty: number; price_sen: number }[] = [];
  // Any script's letters, so Chinese (\u9762\u5305) and Tamil item names work too.
  const itemRe = /(\d+)\s+(\p{L}[\p{L}\p{M}\p{N}_'-]*)/gu;
  let im: RegExpExecArray | null;
  while ((im = itemRe.exec(itemsRaw)) !== null) {
    items.push({ name: im[2], qty: parseInt(im[1], 10), price_sen: 0 });
  }
  if (items.length === 0) return null;
  // Total goes on the last item; code, not the model, owns the amount (lib/items.ts).
  return fitItemsToTotal(items, totalSen);
}

// Plain code parses the common shape: leading name, trailing total.
export function parseLocally(line: string) {
  const m = line.match(/^(.{1,30}?)\s+((?:\d+\s+\S+\s*)+)((?:RM)?\s?[\d.,]+)$/i);
  if (!m) return null;
  const customer = m[1].trim();
  const items = parseItemsAndTotal(m[2], m[3]);
  if (!items) return null;
  return { customer, items, note: "" };
}

// Fallback for bill mode: items + trailing total, with no customer name required.
export function parseBillLocally(line: string) {
  const m = line.match(/^((?:\d+\s+\S+\s*)+)((?:RM)?\s?[\d.,]+)$/i);
  if (m) {
    const items = parseItemsAndTotal(m[1], m[2]);
    if (items) return { items };
  }
  const withCustomer = parseLocally(line);
  return withCustomer ? { items: withCustomer.items } : null;
}
