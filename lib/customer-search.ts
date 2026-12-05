// Pelanggan search (audit F15): part of a name, or part of a WhatsApp number however it's
// written (019-567 1796, +60 19…, 5671796). Numbers compare without the 60 or leading 0.
const national = (s: string) => s.replace(/\D/g, "").replace(/^60/, "").replace(/^0+/, "");

export function customerMatches(query: string, c: { nickname: string; phone_e164: string }): boolean {
  const q = query.trim().toLowerCase();
  if (!q || c.nickname.toLowerCase().includes(q)) return true;
  return /^[\d\s+()-]+$/.test(q) && national(c.phone_e164).includes(national(q));
}
