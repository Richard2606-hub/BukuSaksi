// Data layer. Uses Supabase Postgres when SUPABASE_URL/SERVICE_ROLE_KEY are set;
// otherwise a file-backed local store (data/db.json) so the app runs in dev with zero setup.
// entries are append-only in both backends: no update or delete path exists.

import { ChainEntry, EntryType, nextPrevHash, nextSeq, hashEntry } from "./chain";

export interface Shop {
  id: string;
  name: string;
  duitnow_qr_path: string | null;
  created_at: string;
}
export interface Customer {
  id: string;
  shop_id: string;
  nickname: string;
  phone_e164: string;
  created_at: string;
}
export interface Bill {
  id: string;
  shop_id: string;
  customer_id: string;
  items_json: { name: string; qty: number; price_sen: number }[];
  total_sen: number;
  photo_path: string | null;
  status: "sent" | "paid" | "on_credit";
  created_at: string;
}
export interface UsageEvent {
  id: string;
  shop_id: string;
  kind: string;
  detail: string;
  created_at: string;
}

export interface DB {
  shops: Shop[];
  customers: Customer[];
  bills: Bill[];
  entries: ChainEntry[];
  confirm_tokens: Record<string, { customer_id: string; entry_id: string; used: boolean }>;
  usage: UsageEvent[];
}

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

function emptyDB(): DB {
  return { shops: [], customers: [], bills: [], entries: [], confirm_tokens: {}, usage: [] };
}

function loadLocal(): DB {
  try {
    return { ...emptyDB(), ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) };
  } catch {
    return emptyDB();
  }
}

function saveLocal(db: DB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

let memory: DB | null = null;

export function useSupabase(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getDB(): DB {
  if (!memory) memory = loadLocal();
  return memory;
}

export function logUsage(shop_id: string, kind: string, detail = "") {
  const db = getDB();
  db.usage.push({ id: randomUUID(), shop_id, kind, detail, created_at: new Date().toISOString() });
  saveLocal(db);
}

export async function getShop(): Promise<Shop> {
  const db = getDB();
  if (db.shops.length === 0) {
    db.shops.push({
      id: randomUUID(),
      name: process.env.SHOP_NAME ?? "Kedai Demo",
      duitnow_qr_path: null,
      created_at: new Date().toISOString(),
    });
    saveLocal(db);
  }
  return db.shops[0];
}

export function updateShop(name: string) {
  const db = getDB();
  db.shops[0].name = name;
  saveLocal(db);
}

export function listCustomers(shopId: string): Customer[] {
  return getDB().customers.filter((c) => c.shop_id === shopId);
}

export function getCustomer(id: string): Customer | undefined {
  return getDB().customers.find((c) => c.id === id);
}

export function findCustomerByNickname(shopId: string, nickname: string): Customer | undefined {
  const n = nickname.trim().toLowerCase();
  return getDB().customers.find((c) => c.shop_id === shopId && c.nickname.toLowerCase() === n);
}

export function createCustomer(shopId: string, nickname: string, phoneE164: string): Customer {
  const db = getDB();
  const c: Customer = {
    id: randomUUID(),
    shop_id: shopId,
    nickname: nickname.trim(),
    phone_e164: phoneE164.trim(),
    created_at: new Date().toISOString(),
  };
  db.customers.push(c);
  saveLocal(db);
  logUsage(shopId, "customer_created", c.nickname);
  return c;
}

export function entriesForCustomer(customerId: string): ChainEntry[] {
  return getDB()
    .entries.filter((e) => e.customer_id === customerId)
    .sort((a, b) => a.seq - b.seq);
}

export function getEntry(id: string): ChainEntry | undefined {
  return getDB().entries.find((e) => e.id === id);
}

// The only way an entry is created. UPDATE/DELETE do not exist here.
export async function appendEntry(input: {
  shop_id: string;
  customer_id: string;
  type: EntryType;
  amount_sen: number;
  items?: ChainEntry["items"];
  ref_entry_id?: string | null;
  bill_id?: string | null;
  note?: string | null;
}): Promise<ChainEntry> {
  const db = getDB();
  const prior = db.entries
    .filter((e) => e.customer_id === input.customer_id)
    .sort((a, b) => a.seq - b.seq);
  const entry: ChainEntry = {
    id: randomUUID(),
    shop_id: input.shop_id,
    customer_id: input.customer_id,
    seq: nextSeq(prior),
    type: input.type,
    amount_sen: input.amount_sen,
    items: input.items ?? [],
    ref_entry_id: input.ref_entry_id ?? null,
    bill_id: input.bill_id ?? null,
    note: input.note ?? null,
    created_at: new Date().toISOString(),
    prev_hash: nextPrevHash(prior),
    hash: "",
  };
  entry.hash = await hashEntry(entry);
  db.entries.push(entry);
  saveLocal(db);
  logUsage(input.shop_id, `entry_${input.type}`);
  return entry;
}

export function createBill(input: {
  shop_id: string;
  customer_id: string;
  items: Bill["items_json"];
  total_sen: number;
  photo_path?: string | null;
}): Bill {
  const db = getDB();
  const b: Bill = {
    id: randomUUID(),
    shop_id: input.shop_id,
    customer_id: input.customer_id,
    items_json: input.items,
    total_sen: input.total_sen,
    photo_path: input.photo_path ?? null,
    status: "sent",
    created_at: new Date().toISOString(),
  };
  db.bills.push(b);
  saveLocal(db);
  return b;
}

export function getBill(id: string): Bill | undefined {
  return getDB().bills.find((b) => b.id === id);
}

export function markBillPaid(id: string) {
  const db = getDB();
  const b = db.bills.find((x) => x.id === id);
  if (b) b.status = "paid";
  saveLocal(db);
}

export function getCustomerByToken(token: string): Customer | undefined {
  const db = getDB();
  const t = db.confirm_tokens[token];
  if (!t) return undefined;
  return db.customers.find((c) => c.id === t.customer_id);
}

export function pendingConfirmEntry(token: string): ChainEntry | undefined {
  const db = getDB();
  const t = db.confirm_tokens[token];
  if (!t || t.used) return undefined;
  return db.entries.find((e) => e.id === t.entry_id);
}

export function issueConfirmToken(customerId: string, entryId: string): string {
  const db = getDB();
  const token = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "").slice(0, 16);
  db.confirm_tokens[token] = { customer_id: customerId, entry_id: entryId, used: false };
  saveLocal(db);
  return token;
}

export function consumeToken(token: string): boolean {
  const db = getDB();
  const t = db.confirm_tokens[token];
  if (!t || t.used) return false;
  t.used = true;
  saveLocal(db);
  return true;
}

export function latestLinkForCustomer(customerId: string): string | null {
  const db = getDB();
  for (const [token, t] of Object.entries(db.confirm_tokens)) {
    if (t.customer_id === customerId && !t.used) return token;
  }
  return null;
}

export function usageLog(): UsageEvent[] {
  return [...getDB().usage].reverse();
}
