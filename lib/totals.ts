// All money is stored in sen (integers). Never floats.

export function ringgitToSen(input: string | number): number {
  const s = String(input).trim().replace(/^rm/i, "").replace(/,/g, "").trim();
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Math.round(n * 100);
}

export function senToRinggit(sen: number): string {
  return (sen / 100).toFixed(2);
}

// For people: RM1,234.56, grouped in thousands the Malaysian way. Built by hand (not
// toLocaleString) so it's the same on every phone and on the server, whatever the
// screen language. senToRinggit stays plain for anything a machine reads.
export function senToDisplay(sen: number): string {
  const sign = sen < 0 ? "-" : "";
  const [whole, cents] = senToRinggit(Math.abs(sen)).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}RM${grouped}.${cents}`;
}

export function billTotalSen(items: { qty: number; price_sen: number }[]): number {
  return items.reduce((t, i) => t + i.qty * i.price_sen, 0);
}
