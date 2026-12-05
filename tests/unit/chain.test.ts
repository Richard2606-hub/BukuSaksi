import { describe, it, expect } from "vitest";
import {
  canonicalJSON, hashEntry, verifyChain, balanceSen, receiptCode, nextSeq, nextPrevHash,
  ChainEntry,
} from "@/lib/chain";

function mkEntry(partial: Partial<ChainEntry> & { seq: number; prev_hash: string; type: ChainEntry["type"] }): Omit<ChainEntry, "hash"> & { hash: string } {
  return {
    id: `id-${partial.seq}`,
    shop_id: "shop1",
    customer_id: "cust1",
    amount_sen: 0,
    items: [],
    ref_entry_id: null,
    bill_id: null,
    note: null,
    created_at: "2026-12-03T00:00:00.000Z",
    ...partial,
  } as Omit<ChainEntry, "hash"> & { hash: string };
}

async function buildChain(n: number): Promise<ChainEntry[]> {
  const out: ChainEntry[] = [];
  let prev = "0".repeat(64);
  for (let i = 1; i <= n; i++) {
    const e = mkEntry({ seq: i, prev_hash: prev, type: i % 2 === 1 ? "debt" : "payment", amount_sen: 1000 * i });
    e.hash = await hashEntry(e);
    out.push(e as ChainEntry);
    prev = e.hash;
  }
  return out;
}

describe("canonicalJSON", () => {
  it("sorts keys and removes whitespace", () => {
    expect(canonicalJSON({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });
  it("sorts nested keys", () => {
    expect(canonicalJSON({ z: { y: 1, x: 2 } })).toBe('{"z":{"x":2,"y":1}}');
  });
  it("is stable across key insertion order", () => {
    expect(canonicalJSON({ a: 1, b: 2 })).toBe(canonicalJSON({ b: 2, a: 1 }));
  });
});

describe("hashEntry", () => {
  it("changes when any payload field changes", async () => {
    const e = mkEntry({ seq: 1, prev_hash: "0".repeat(64), type: "debt", amount_sen: 500 });
    const h1 = await hashEntry(e);
    const h2 = await hashEntry({ ...e, amount_sen: 501 });
    const h3 = await hashEntry({ ...e, type: "payment" });
    expect(h1).not.toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });
  it("is deterministic", async () => {
    const e = mkEntry({ seq: 1, prev_hash: "0".repeat(64), type: "debt", amount_sen: 500 });
    expect(await hashEntry(e)).toBe(await hashEntry(e));
  });
});

describe("verifyChain (tamper tests)", () => {
  it("accepts a correct chain", async () => {
    const chain = await buildChain(5);
    expect(await verifyChain(chain)).toEqual([]);
  });

  it("detects an edited amount (hash mismatch)", async () => {
    const chain = await buildChain(5);
    chain[2].amount_sen = 99999; // tampered in the database
    const issues = await verifyChain(chain);
    expect(issues.some((i) => i.seq === 3 && i.problem === "hash_mismatch")).toBe(true);
  });

  it("detects an edited type", async () => {
    const chain = await buildChain(3);
    chain[0].type = "payment";
    expect(await verifyChain(chain)).not.toEqual([]);
  });

  it("detects a deleted entry (broken link)", async () => {
    const chain = await buildChain(4);
    const deleted = chain.splice(1, 1); // remove entry 2
    const issues = await verifyChain(chain);
    // seq gap and prev_hash mismatch
    expect(issues.some((i) => i.problem === "gap")).toBe(true);
    expect(issues.some((i) => i.problem === "broken_link")).toBe(true);
    expect(deleted).toHaveLength(1);
  });

  it("detects a reordered chain", async () => {
    const chain = await buildChain(4);
    const reordered = [chain[1], chain[0], chain[2], chain[3]];
    const issues = await verifyChain(reordered);
    expect(issues.length).toBeGreaterThan(0);
  });

  it("detects an edited prev_hash", async () => {
    const chain = await buildChain(3);
    chain[1].prev_hash = "f".repeat(64);
    expect(await verifyChain(chain)).not.toEqual([]);
  });

  it("detects an edited created_at", async () => {
    const chain = await buildChain(3);
    chain[0].created_at = "2020-01-01T00:00:00.000Z";
    expect(await verifyChain(chain)).not.toEqual([]);
  });
});

describe("balanceSen", () => {
  it("sums debts/opening/correction minus payments/receipts", () => {
    expect(
      balanceSen([
        { type: "opening", amount_sen: 500 },
        { type: "debt", amount_sen: 1200, bill_id: "b1" },
        { type: "payment", amount_sen: 300 },
        { type: "receipt", amount_sen: 200, bill_id: "b1" },
        { type: "confirm", amount_sen: 1200 },
        { type: "dispute", amount_sen: 100 },
        { type: "correction", amount_sen: -500 },
      ])
    ).toBe(700);
  });
  it("is zero for an empty chain", () => {
    expect(balanceSen([])).toBe(0);
  });
  it("a bill paid on the spot leaves the balance alone; one paid after going on credit settles it", () => {
    const owes = { type: "debt" as const, amount_sen: 5000, bill_id: null };
    // Dah bayar on a fresh bill: no credit, and the RM50 still owed stays owed.
    expect(balanceSen([owes, { type: "receipt", amount_sen: 6000, bill_id: "cash" }])).toBe(5000);
    // Bayar nanti, then Dah bayar later: the receipt cancels that bill's debt.
    expect(balanceSen([
      owes,
      { type: "debt", amount_sen: 6000, bill_id: "later" },
      { type: "receipt", amount_sen: 6000, bill_id: "later" },
    ])).toBe(5000);
  });

  it("does not let a Bil Kilat bill paid on the spot reduce separate hutang", () => {
    // Owes RM8.50 in the credit book, then pays RM8.50 for a new cash order (bill never a debt).
    expect(
      balanceSen([
        { type: "debt", amount_sen: 850, bill_id: null },
        { type: "receipt", amount_sen: 850, bill_id: "cash-bill" },
      ])
    ).toBe(850);
  });

  it("never goes negative from a cash sale", () => {
    expect(balanceSen([{ type: "receipt", amount_sen: 850, bill_id: "cash-bill" }])).toBe(0);
  });

  it("settles a bill that was sent for confirmation (bill became a debt)", () => {
    expect(
      balanceSen([
        { type: "debt", amount_sen: 1200, bill_id: "owed-bill" },
        { type: "receipt", amount_sen: 1200, bill_id: "owed-bill" },
      ])
    ).toBe(0);
  });

  it("still lets a plain payment settle credit-book hutang", () => {
    expect(
      balanceSen([
        { type: "debt", amount_sen: 850, bill_id: null },
        { type: "payment", amount_sen: 350, bill_id: null },
      ])
    ).toBe(500);
  });

  it("keeps corrections of a cash-sale receipt balance-neutral", () => {
    expect(
      balanceSen([
        { type: "debt", amount_sen: 850, bill_id: null },
        { type: "receipt", amount_sen: 850, bill_id: "cash-bill" },
        { type: "correction", amount_sen: 850, bill_id: "cash-bill" },
        { type: "receipt", amount_sen: 800, bill_id: "cash-bill" },
      ])
    ).toBe(850);
  });

  it("still applies corrections of ordinary debts", () => {
    expect(
      balanceSen([
        { type: "debt", amount_sen: 1000, bill_id: null },
        { type: "correction", amount_sen: -1000, bill_id: null },
        { type: "debt", amount_sen: 900, bill_id: null },
      ])
    ).toBe(900);
  });
});

describe("receiptCode and chain helpers", () => {
  it("takes the first 8 chars uppercase", () => {
    expect(receiptCode("abcdef1234567890")).toBe("ABCDEF12");
  });
  it("nextSeq and nextPrevHash", async () => {
    const chain = await buildChain(2);
    expect(nextSeq(chain)).toBe(3);
    expect(nextPrevHash(chain)).toBe(chain[1].hash);
    expect(nextSeq([])).toBe(1);
    expect(nextPrevHash([])).toBe("0".repeat(64));
  });
});

describe("created_at normalisation (BUG 1: Supabase timestamp formats)", () => {
  it("hashes identically across ISO, Postgres space-separated, and microsecond formats", async () => {
    const base = mkEntry({ seq: 1, prev_hash: "0".repeat(64), type: "debt", amount_sen: 500 });

    const iso = { ...base, created_at: "2026-12-04T14:00:00.123Z" };
    const pgSpace = { ...base, created_at: "2026-12-04 14:00:00.123+00" };
    const pgMicro = { ...base, created_at: "2026-12-04T14:00:00.123000+00:00" };

    const h1 = await hashEntry(iso);
    const h2 = await hashEntry(pgSpace);
    const h3 = await hashEntry(pgMicro);
    expect(h2).toBe(h1);
    expect(h3).toBe(h1);
  });

  it("verifyChain accepts an entry whose created_at was read back in Postgres format", async () => {
    const entry = mkEntry({ seq: 1, prev_hash: "0".repeat(64), type: "debt", amount_sen: 700 });
    entry.created_at = "2026-12-04T14:00:00.123Z";
    const stored: ChainEntry = { ...(entry as ChainEntry), hash: await hashEntry(entry) };

    // Simulate Postgres round-trip: space separator, microseconds, +00 offset
    const readBack: ChainEntry = {
      ...stored,
      created_at: "2026-12-04 14:00:00.123000+00",
    };
    expect(await verifyChain([readBack])).toEqual([]);
  });

  it("different milliseconds always hash differently", async () => {
    const base = mkEntry({ seq: 1, prev_hash: "0".repeat(64), type: "debt", amount_sen: 100 });
    const h = await hashEntry({ ...base, created_at: "2026-12-04T14:00:00.123Z" });
    const h3 = await hashEntry({ ...base, created_at: "2026-12-04T14:00:00.124Z" });
    expect(h3).not.toBe(h);
  });

  it("zero-padded microsecond read-back of a ms-precision write verifies (the real round-trip)", async () => {
    // appendEntry writes ms precision ("...123Z"); Postgres stores ...123000 and
    // may read back in any of these formats. All must verify against the stored hash.
    const entry = mkEntry({ seq: 1, prev_hash: "0".repeat(64), type: "payment", amount_sen: 250 });
    entry.created_at = "2026-12-04T09:30:00.500Z";
    const stored: ChainEntry = { ...(entry as ChainEntry), hash: await hashEntry(entry) };
    for (const fmt of [
      "2026-12-04 09:30:00.500+00",
      "2026-12-04T09:30:00.500000+00:00",
      "2026-12-04 09:30:00.5+00",
      "2026-12-04T09:30:00.500Z",
    ]) {
      expect(await verifyChain([{ ...stored, created_at: fmt }])).toEqual([]);
    }
  });
});
