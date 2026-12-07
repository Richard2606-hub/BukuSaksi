// What the model reads is never trusted to add up: plain code makes the items match the amounts
// actually written (the evaluation in tests/eval found ilmu-mini copying a line's total onto
// every item, and ilmu-vision taking a line total for a unit price).
import { billTotalSen } from "./totals";

export interface Item { name: string; qty: number; price_sen: number }

// A one-line entry that writes one total ("Siti 1 minyak 2 gula 15.60"): the items must add up
// to it. When they don't, the whole total goes on the last item, as the plain-code parser does.
// If it doesn't split evenly by its quantity (3 roti for RM10), the quantity moves into the name
// and the item is billed as one line, so the bill always equals the written total.
export function fitItemsToTotal<T extends Item>(items: T[], totalSen: number | null | undefined): Item[] {
  // A number read as an item ("1 2.70") is not an item.
  const named = items.filter((i) => /\p{L}/u.test(i.name));
  const list: Item[] = (named.length ? named : items).map(({ name, qty, price_sen }) => ({ name, qty, price_sen }));
  if (!list.length || totalSen == null || !Number.isFinite(totalSen) || totalSen <= 0) return list;
  if (billTotalSen(list) === totalSen) return list;
  const out = list.map((i) => ({ ...i, price_sen: 0 }));
  const last = out[out.length - 1];
  if (totalSen % last.qty === 0) {
    last.price_sen = totalSen / last.qty;
  } else {
    last.name = `${last.qty} ${last.name}`;
    last.qty = 1;
    last.price_sen = totalSen;
  }
  return out;
}

// An order photo line may give the line's total ("roti x2 = 3.00") instead of a unit price.
// The model reports which it saw; code works out the unit price.
export function fromLineTotals(items: (Item & { line_sen?: number | null })[]): Item[] {
  return items.map(({ name, qty, price_sen, line_sen }) => {
    if (!line_sen || line_sen <= 0) return { name, qty, price_sen };
    if (line_sen % qty === 0) return { name, qty, price_sen: line_sen / qty };
    return { name: `${qty} ${name}`, qty: 1, price_sen: line_sen };
  });
}

// The total written at the end of a typed line, read by code, not the model:
// money with sen ("8.50", "RM 5.20") or with RM ("RM6"), else a bare number ending the line
// ("…2 kacang 15", "…keropok 3 ya"). Quantities and sizes never count ("2 roti", "10kg", "100plus").
// A line that prices each item ("2 roti @1.50") has no single total.
export function writtenTotalSen(line: string): number | null {
  if (line.includes("@")) return null;
  const toSen = (s: string) => Math.round(Number(s.replace(",", ".")) * 100);
  const withSen = [...line.matchAll(/(?<![\d.,])(\d{1,7}[.,]\d{2})(?![\d\p{L}])/gu)];
  if (withSen.length) return toSen(withSen[withSen.length - 1][1]);
  const withRm = [...line.matchAll(/\brm\s*(\d{1,7})(?![\d.,\p{L}])/giu)];
  if (withRm.length) return toSen(withRm[withRm.length - 1][1]);
  const ending = line.match(/(?<![\d.,])(\d{1,7})[\s\p{P}]*(?:\b(?:ya|je|jer|ok|lah|sahaja|only)\b[\s\p{P}]*)?$/iu);
  return ending ? toSen(ending[1]) : null;
}
