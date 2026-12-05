// Deterministic fallback for Catat hutang when ILMU is off, failing or over its daily limit.
import { ringgitToSen } from "./totals";

// Plain code parses the common shape: leading name, trailing total.
export function parseLocally(line: string) {
  const m = line.match(/^(.{1,30}?)\s+((?:\d+\s+\S+\s*)+)((?:RM)?\s?[\d.,]+)$/i);
  if (!m) return null;
  const customer = m[1].trim();
  const totalSen = ringgitToSen(m[3].replace(/^rm/i, ""));
  if (!Number.isFinite(totalSen) || totalSen <= 0) return null;

  const items: { name: string; qty: number; price_sen: number }[] = [];
  // Any script's letters, so Chinese (\u9762\u5305) and Tamil item names work too.
  const itemRe = /(\d+)\s+(\p{L}[\p{L}\p{M}\p{N}_'-]*)/gu;
  let im: RegExpExecArray | null;
  while ((im = itemRe.exec(m[2])) !== null) {
    items.push({ name: im[2], qty: parseInt(im[1], 10), price_sen: 0 });
  }
  if (items.length === 0) return null;
  // Total goes on the last item; code, not the model, owns the amount.
  // If the total doesn't split evenly by its quantity (3 roti for RM10), keep the quantity
  // in the name and bill it as one line, so the items always add up to the exact total.
  const last = items[items.length - 1];
  if (totalSen % last.qty === 0) {
    last.price_sen = totalSen / last.qty;
  } else {
    last.name = `${last.qty} ${last.name}`;
    last.qty = 1;
    last.price_sen = totalSen;
  }
  return { customer, items, note: "" };
}
