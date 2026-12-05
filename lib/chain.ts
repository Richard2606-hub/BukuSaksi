// Shared by server (Node crypto) and browser (Web Crypto).
// Canonical JSON: keys sorted, no whitespace. Hash = first 64 hex chars of SHA-256.

export type EntryType =
  | "opening"
  | "debt"
  | "payment"
  | "receipt"
  | "confirm"
  | "dispute"
  | "correction";

export interface ChainEntry {
  id: string;
  shop_id: string;
  customer_id: string;
  seq: number;
  type: EntryType;
  amount_sen: number;
  items: { name: string; qty: number; price_sen: number }[];
  ref_entry_id: string | null;
  bill_id: string | null;
  note: string | null;
  created_at: string;
  prev_hash: string;
  hash: string;
}

const GENESIS = "0".repeat(64);

export function canonicalJSON(obj: unknown): string {
  const canon = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canon);
    if (v !== null && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as Record<string, unknown>).sort()) {
        out[k] = canon((v as Record<string, unknown>)[k]);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(canon(obj));
}

// Postgres returns timestamps like "2026-12-04 14:00:00.123456+00" which differ
// from the ISO string the hash was computed with. Normalise to millisecond ISO
// on both server and browser so the recomputed hash always matches.
export function normaliseCreatedAt(created_at: string): string {
  const d = new Date(created_at);
  if (Number.isNaN(d.getTime())) return created_at;
  return d.toISOString();
}

export function entryPayload(entry: Omit<ChainEntry, "hash">): string {
  return canonicalJSON({
    shop_id: entry.shop_id,
    customer_id: entry.customer_id,
    seq: entry.seq,
    type: entry.type,
    amount_sen: entry.amount_sen,
    items: entry.items,
    created_at: normaliseCreatedAt(entry.created_at),
    prev_hash: entry.prev_hash,
  });
}

export async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(text).digest("hex");
}

export async function hashEntry(entry: Omit<ChainEntry, "hash">): Promise<string> {
  return sha256Hex(entryPayload(entry));
}

export function receiptCode(hash: string): string {
  return hash.slice(0, 8).toUpperCase();
}

export function nextPrevHash(entries: ChainEntry[]): string {
  return entries.length === 0 ? GENESIS : entries[entries.length - 1].hash;
}

export function nextSeq(entries: ChainEntry[]): number {
  return entries.length === 0 ? 1 : entries[entries.length - 1].seq + 1;
}

export interface ChainIssue {
  seq: number;
  problem: "broken_link" | "hash_mismatch" | "gap";
  detail: string;
}

// Recomputes every hash and link. Tamper test: edit/delete/reorder any entry and this catches it.
export async function verifyChain(entries: ChainEntry[]): Promise<ChainIssue[]> {
  const issues: ChainIssue[] = [];
  let prev = GENESIS;
  let expectSeq = 1;
  for (const e of entries) {
    if (e.seq !== expectSeq) {
      issues.push({ seq: e.seq, problem: "gap", detail: `expected seq ${expectSeq}, found ${e.seq}` });
    }
    if (e.prev_hash !== prev) {
      issues.push({ seq: e.seq, problem: "broken_link", detail: "prev_hash does not match previous entry" });
    }
    const expected = await hashEntry(e);
    if (e.hash !== expected) {
      issues.push({ seq: e.seq, problem: "hash_mismatch", detail: "stored hash does not match recomputed hash" });
    }
    prev = e.hash;
    expectSeq = e.seq + 1;
  }
  return issues;
}

// Balance from entries, never stored. Debt/opening/correction add, payment subtracts.
// A receipt settles a bill only if that bill went on credit (a debt with its bill_id);
// a bill paid on the spot never added to the balance, so its receipt must not subtract.
export function balanceSen(
  entries: (Pick<ChainEntry, "type" | "amount_sen"> & { bill_id?: string | null })[]
): number {
  const creditBills = new Set(entries.filter((e) => e.type === "debt" && e.bill_id).map((e) => e.bill_id));
  return entries.reduce((sum, e) => {
    if (e.type === "debt" || e.type === "opening" || e.type === "correction") return sum + e.amount_sen;
    if (e.type === "payment") return sum - e.amount_sen;
    if (e.type === "receipt" && creditBills.has(e.bill_id)) return sum - e.amount_sen;
    return sum;
  }, 0);
}
