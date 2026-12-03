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
        { type: "debt", amount_sen: 1200 },
        { type: "payment", amount_sen: 300 },
        { type: "receipt", amount_sen: 200 },
        { type: "confirm", amount_sen: 1200 },
        { type: "dispute", amount_sen: 100 },
        { type: "correction", amount_sen: -500 },
      ])
    ).toBe(700);
  });
  it("is zero for an empty chain", () => {
    expect(balanceSen([])).toBe(0);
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
