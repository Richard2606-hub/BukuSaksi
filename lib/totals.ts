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

export function senToDisplay(sen: number): string {
  const sign = sen < 0 ? "-" : "";
  return `${sign}RM${senToRinggit(Math.abs(sen))}`;
}

export function billTotalSen(items: { qty: number; price_sen: number }[]): number {
  return items.reduce((t, i) => t + i.qty * i.price_sen, 0);
}
