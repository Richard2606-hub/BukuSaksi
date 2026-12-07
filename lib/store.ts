// Data layer. Uses Supabase Postgres when SUPABASE_URL/SERVICE_ROLE_KEY are set;
// otherwise a file-backed local store (data/db.json) so the app runs in dev with zero setup.
// entries are append-only in both backends: no update or delete path exists here,
// and in Postgres a database trigger additionally blocks UPDATE/DELETE.

import { ChainEntry, EntryType, nextPrevHash, nextSeq, hashEntry } from "./chain";
import { confirmLinkCutoff, confirmLinkExpired, PHOTO_KEEP_DAYS } from "./links";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { normaliseEmail, type ShopRole } from "./roles";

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
  view_token: string;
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
interface UsageEvent {
  id: string;
  shop_id: string;
  kind: string;
  detail: string;
  created_at: string;
}

interface EntryFlags {
  important: boolean;
  finished: boolean;
}

interface DB {
  shops: Shop[];
  customers: Customer[];
  bills: Bill[];
  entries: ChainEntry[];
  confirm_tokens: Record<string, { customer_id: string; entry_id: string; used: boolean; created_at?: string }>;
  usage: UsageEvent[];
  entry_flags: Record<string, EntryFlags>;
  members: Record<string, ShopMember>;
  book_imports: BookImport[];
}

// One photo the vision model read (migration 0008). The photo itself is kept privately.
export interface BookImport {
  id: string;
  shop_id: string;
  kind: "page" | "order";
  photo_path: string | null;
  ocr_json: unknown;
  status: string;
  accuracy: unknown;
  created_at: string;
}

const dataDir = () => process.env.BUKUSAKSI_DATA_DIR || path.join(process.cwd(), "data");
const dataFile = () => path.join(dataDir(), "db.json");

function emptyDB(): DB {
  return { shops: [], customers: [], bills: [], entries: [], confirm_tokens: {}, usage: [], entry_flags: {}, members: {}, book_imports: [] };
}

function loadLocal(): DB {
  try {
    return { ...emptyDB(), ...JSON.parse(fs.readFileSync(dataFile(), "utf8")) };
  } catch {
    return emptyDB();
  }
}

function saveLocal(db: DB) {
  fs.mkdirSync(dataDir(), { recursive: true });
  fs.writeFileSync(dataFile(), JSON.stringify(db, null, 2));
  try {
    memoryMtime = fs.statSync(dataFile()).mtimeMs;
  } catch {
    memoryMtime = 0;
  }
}

let memory: DB | null = null;
let memoryDir: string | null = null;
let memoryMtime = 0;

export function isSupabaseEnabled(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

let supabase: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (!supabase) {
    supabase = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
  }
  return supabase;
}

function getLocal(): DB {
  const dir = dataDir();
  const file = dataFile();
  let diskMtime = 0;
  try {
    diskMtime = fs.statSync(file).mtimeMs;
  } catch {
    diskMtime = 0;
  }
  if (!memory || memoryDir !== dir || (diskMtime !== 0 && diskMtime !== memoryMtime)) {
    memory = loadLocal();
    memoryDir = dir;
    memoryMtime = diskMtime;
  }
  return memory;
}

// ---------- shops ----------
// There is no global shop. Owner routes get the signed-in person's chosen shop
// (lib/auth.ts requireShop); the customer page gets it from the customer behind its link.

export async function getShopById(id: string): Promise<Shop | undefined> {
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("shops").select("*").eq("id", id).maybeSingle();
    return (data ?? undefined) as Shop | undefined;
  }
  return getLocal().shops.find((s) => s.id === id);
}

// Local dev without Supabase has no sign-in, so it runs as the owner of one shop.
export async function localDevShop(): Promise<Shop> {
  const db = getLocal();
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

export async function renameShop(shopId: string, name: string): Promise<Shop | undefined> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb().from("shops").update({ name }).eq("id", shopId).select().single();
    if (error) throw new Error(`shop rename failed: ${error.message}`);
    return data as Shop;
  }
  const db = getLocal();
  const s = db.shops.find((x) => x.id === shopId);
  if (s) {
    s.name = name;
    saveLocal(db);
  }
  return s;
}

export async function setShopDuitNowQr(shopId: string, duitnowQrPath: string | null): Promise<Shop | undefined> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("shops")
      .update({ duitnow_qr_path: duitnowQrPath })
      .eq("id", shopId)
      .select()
      .single();
    if (error) throw new Error(`shop qr update failed: ${error.message}`);
    return data as Shop;
  }
  const db = getLocal();
  const s = db.shops.find((x) => x.id === shopId);
  if (s) {
    s.duitnow_qr_path = duitnowQrPath;
    saveLocal(db);
  }
  return s;
}

// A shop can be deleted only while it has no records (entries are append-only).
export async function shopIsEmpty(shopId: string): Promise<boolean> {
  if (isSupabaseEnabled()) {
    for (const table of ["customers", "bills", "entries", "book_imports"]) {
      const { count, error } = await sb()
        .from(table).select("id", { count: "exact", head: true }).eq("shop_id", shopId);
      if (error) throw new Error(`shop check failed: ${error.message}`);
      if ((count ?? 0) > 0) return false;
    }
    return true;
  }
  const db = getLocal();
  return !db.customers.some((c) => c.shop_id === shopId)
    && !db.bills.some((b) => b.shop_id === shopId)
    && !db.entries.some((e) => e.shop_id === shopId);
}

// Deletes a shop with every record in it (migration 0008): customers, entries, links, bills,
// photo reads, helpers and usage log. Photos go first, so none is left behind by a shop that's gone.
export async function deleteShopEverything(shopId: string): Promise<"deleted" | "not_found"> {
  if (isSupabaseEnabled()) {
    await removeShopPhotos(shopId);
    const { data, error } = await sb().rpc("delete_shop_everything", { p_shop_id: shopId });
    if (error) throw new Error(`shop delete failed: ${error.message}`);
    return data as "deleted" | "not_found";
  }
  const db = getLocal();
  if (!db.shops.some((s) => s.id === shopId)) return "not_found";
  const customerIds = new Set(db.customers.filter((c) => c.shop_id === shopId).map((c) => c.id));
  const entryIds = new Set(db.entries.filter((e) => e.shop_id === shopId).map((e) => e.id));
  for (const [k, t] of Object.entries(db.confirm_tokens)) if (customerIds.has(t.customer_id)) delete db.confirm_tokens[k];
  for (const id of entryIds) delete db.entry_flags[id];
  db.entries = db.entries.filter((e) => e.shop_id !== shopId);
  db.bills = db.bills.filter((b) => b.shop_id !== shopId);
  db.customers = db.customers.filter((c) => c.shop_id !== shopId);
  db.book_imports = db.book_imports.filter((b) => b.shop_id !== shopId);
  db.usage = db.usage.filter((u) => u.shop_id !== shopId);
  for (const [k, m] of Object.entries(db.members)) if (m.shop_id === shopId) delete db.members[k];
  db.shops = db.shops.filter((s) => s.id !== shopId);
  fs.rmSync(path.join(dataDir(), "photos", shopId), { recursive: true, force: true });
  saveLocal(db);
  return "deleted";
}

// ---------- shop members (owner / helper) ----------
// One person (email) can own several shops and help in others: one row per (email, shop).

interface ShopMember {
  email: string;
  shop_id: string;
  role: ShopRole;
  user_id: string | null;
  created_at: string;
}

const memberKey = (email: string, shopId: string) => `${normaliseEmail(email)}|${shopId}`;

// Every shop this person belongs to, oldest first.
export async function listMemberships(email: string): Promise<ShopMember[]> {
  const key = normaliseEmail(email);
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("shop_members").select("*").eq("email", key).order("created_at", { ascending: true });
    if (error) throw new Error(`membership lookup failed: ${error.message}`);
    return (data ?? []) as ShopMember[];
  }
  return Object.values(getLocal().members)
    .filter((m) => m.email === key)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

// Everyone in one shop: the owner first, then helpers.
export async function listShopMembers(shopId: string): Promise<ShopMember[]> {
  let rows: ShopMember[];
  if (isSupabaseEnabled()) {
    const { data, error } = await sb().from("shop_members").select("*").eq("shop_id", shopId);
    if (error) throw new Error(`member list failed: ${error.message}`);
    rows = (data ?? []) as ShopMember[];
  } else {
    rows = Object.values(getLocal().members).filter((m) => m.shop_id === shopId);
  }
  return rows.sort((a, b) =>
    a.role === b.role ? a.created_at.localeCompare(b.created_at) : a.role === "owner" ? -1 : 1
  );
}

// Fill in the auth user id the first time a member signs in (for every shop they're in).
export async function linkMemberUser(email: string, userId: string): Promise<void> {
  const key = normaliseEmail(email);
  if (isSupabaseEnabled()) {
    await sb().from("shop_members").update({ user_id: userId }).eq("email", key).is("user_id", null);
    return;
  }
  const db = getLocal();
  let changed = false;
  for (const m of Object.values(db.members)) {
    if (m.email === key && !m.user_id) { m.user_id = userId; changed = true; }
  }
  if (changed) saveLocal(db);
}

// Create a shop and make this person its owner (first shop or another one).
export async function createShopWithOwner(name: string, email: string, userId: string | null): Promise<Shop> {
  const key = normaliseEmail(email);
  if (isSupabaseEnabled()) {
    const { data: shop, error } = await sb()
      .from("shops")
      .insert({ name, owner_user_id: userId })
      .select()
      .single();
    if (error) throw new Error(`shop create failed: ${error.message}`);
    const { error: memberError } = await sb()
      .from("shop_members")
      .insert({ email: key, shop_id: (shop as Shop).id, role: "owner", user_id: userId });
    if (memberError) throw new Error(`owner link failed: ${memberError.message}`);
    await logUsage((shop as Shop).id, "shop_created");
    return shop as Shop;
  }
  const db = getLocal();
  const shop: Shop = { id: randomUUID(), name, duitnow_qr_path: null, created_at: new Date().toISOString() };
  db.shops.push(shop);
  db.members[memberKey(key, shop.id)] = { email: key, shop_id: shop.id, role: "owner", user_id: userId, created_at: shop.created_at };
  saveLocal(db);
  return shop;
}

// The owner invites a helper by email. They get access when they sign in with that email.
export async function addHelper(shopId: string, email: string): Promise<ShopMember> {
  const key = normaliseEmail(email);
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("shop_members")
      .insert({ email: key, shop_id: shopId, role: "helper" })
      .select()
      .single();
    if (error) throw new Error(`helper add failed: ${error.message}`);
    await logUsage(shopId, "helper_added");
    return data as ShopMember;
  }
  const db = getLocal();
  const m: ShopMember = { email: key, shop_id: shopId, role: "helper", user_id: null, created_at: new Date().toISOString() };
  db.members[memberKey(key, shopId)] = m;
  saveLocal(db);
  return m;
}

// Removes a helper only; the owner row can never be removed this way.
export async function removeHelper(shopId: string, email: string): Promise<boolean> {
  const key = normaliseEmail(email);
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("shop_members")
      .delete()
      .eq("shop_id", shopId).eq("email", key).eq("role", "helper")
      .select();
    if (error) throw new Error(`helper remove failed: ${error.message}`);
    if (data?.length) await logUsage(shopId, "helper_removed");
    return Boolean(data?.length);
  }
  const db = getLocal();
  const k = memberKey(key, shopId);
  if (db.members[k]?.role !== "helper") return false;
  delete db.members[k];
  saveLocal(db);
  return true;
}

// ---------- customers ----------

export async function listCustomers(shopId: string): Promise<Customer[]> {
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("customers").select("*").eq("shop_id", shopId);
    return (data ?? []) as Customer[];
  }
  return getLocal().customers.filter((c) => c.shop_id === shopId);
}

export async function getCustomer(id: string): Promise<Customer | undefined> {
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("customers").select("*").eq("id", id).maybeSingle();
    return (data ?? undefined) as Customer | undefined;
  }
  return getLocal().customers.find((c) => c.id === id);
}

export async function findCustomerByNickname(shopId: string, nickname: string): Promise<Customer | undefined> {
  if (isSupabaseEnabled()) {
    // Exact, case-insensitive match: escape ilike wildcards so "A_i" can't match "Ali".
    const { data } = await sb()
      .from("customers")
      .select("*")
      .eq("shop_id", shopId)
      .ilike("nickname", nickname.trim().replace(/[\\%_]/g, "\\$&"))
      .order("created_at", { ascending: true })
      .limit(1);
    return (data?.[0] ?? undefined) as Customer | undefined;
  }
  const n = nickname.trim().toLowerCase();
  return getLocal().customers.find((c) => c.shop_id === shopId && c.nickname.toLowerCase() === n);
}

// Unguessable link token (view links and one-time confirm links).
function newToken(): string {
  return randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "").slice(0, 16);
}

// Fix a wrong nickname or phone on an existing customer. Entries are untouched:
// they reference the customer id, so correcting contact details never rewrites history.
export async function updateCustomerContact(
  customerId: string,
  fields: { nickname?: string; phone_e164?: string }
): Promise<Customer | undefined> {
  const patch: Record<string, string> = {};
  if (fields.nickname != null) patch.nickname = fields.nickname.trim();
  if (fields.phone_e164 != null) patch.phone_e164 = fields.phone_e164.trim();
  if (!Object.keys(patch).length) return getCustomer(customerId);
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("customers")
      .update(patch)
      .eq("id", customerId)
      .select()
      .single();
    if (error) throw new Error(`customer update failed: ${error.message}`);
    return data as Customer;
  }
  const db = getLocal();
  const c = db.customers.find((x) => x.id === customerId);
  if (c) {
    Object.assign(c, patch);
    saveLocal(db);
  }
  return c;
}

export async function createCustomer(shopId: string, nickname: string, phoneE164: string): Promise<Customer> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("customers")
      .insert({ shop_id: shopId, nickname: nickname.trim(), phone_e164: phoneE164.trim(), view_token: newToken() })
      .select()
      .single();
    if (error) throw new Error(`customer create failed: ${error.message}`);
    await logUsage(shopId, "customer_created", nickname.trim());
    return data as Customer;
  }
  const db = getLocal();
  const c: Customer = {
    id: randomUUID(),
    shop_id: shopId,
    nickname: nickname.trim(),
    phone_e164: phoneE164.trim(),
    view_token: newToken(),
    created_at: new Date().toISOString(),
  };
  db.customers.push(c);
  saveLocal(db);
  void logUsage(shopId, "customer_created", c.nickname);
  return c;
}

// ---------- entries (the chain) ----------

export async function entriesForCustomer(customerId: string): Promise<ChainEntry[]> {
  if (isSupabaseEnabled()) {
    const { data } = await sb()
      .from("entries")
      .select("*")
      .eq("customer_id", customerId)
      .order("seq", { ascending: true });
    return (data ?? []) as ChainEntry[];
  }
  return getLocal()
    .entries.filter((e) => e.customer_id === customerId)
    .sort((a, b) => a.seq - b.seq);
}

export async function getEntry(id: string): Promise<ChainEntry | undefined> {
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("entries").select("*").eq("id", id).maybeSingle();
    return (data ?? undefined) as ChainEntry | undefined;
  }
  return getLocal().entries.find((e) => e.id === id);
}

// The only way an entry is created. UPDATE/DELETE do not exist here.
// Thrown when appendEntry's guard refuses: reason is the guard's own code.
export class EntryRefused extends Error {
  constructor(public reason: string) {
    super(`entry refused: ${reason}`);
  }
}

// guard: looks at the customer's entries and returns a reason to refuse, or null.
// It runs again on every attempt, with the entries read fresh. Two requests for one
// customer always race for the same next seq (unique per customer), so the loser
// retries and its guard then sees the winner's entry: a check-then-add that two
// taps at once (even on two phones) can't both get past.
export async function appendEntry(input: {
  shop_id: string;
  customer_id: string;
  type: EntryType;
  amount_sen: number;
  items?: ChainEntry["items"];
  ref_entry_id?: string | null;
  bill_id?: string | null;
  note?: string | null;
  guard?: (prior: ChainEntry[]) => string | null;
}): Promise<ChainEntry> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const prior = await entriesForCustomer(input.customer_id);
    const refused = input.guard?.(prior);
    if (refused) throw new EntryRefused(refused);
    const entry: Omit<ChainEntry, "hash"> & { hash: string } = {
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
    // Ukur shows who and how much (audit N8): customer id and sen, resolved to a name there.
    const usageDetail = `${input.customer_id}:${input.amount_sen}`;

    if (isSupabaseEnabled()) {
      const { data, error } = await sb()
        .from("entries")
        .insert({
          id: entry.id,
          shop_id: entry.shop_id,
          customer_id: entry.customer_id,
          seq: entry.seq,
          type: entry.type,
          amount_sen: entry.amount_sen,
          items: entry.items,
          ref_entry_id: entry.ref_entry_id,
          bill_id: entry.bill_id,
          note: entry.note,
          // Explicit: Postgres now() would otherwise differ from the hashed timestamp
          // (different precision/format), breaking Semak for every stored entry.
          created_at: entry.created_at,
          prev_hash: entry.prev_hash,
          hash: entry.hash,
        })
        .select()
        .single();
      if (error) {
        // Retry if a concurrent write took the same (customer_id, seq) slot.
        if (error.code === "23505" && attempt < 2) continue;
        throw new Error(`entry append failed: ${error.message}`);
      }
      await logUsage(input.shop_id, `entry_${input.type}`, usageDetail);
      return data as ChainEntry;
    }

    // Same rule as the database's unique (customer_id, seq): if another request took this
    // slot while we were hashing, go round again (and let the guard look again).
    const db = getLocal();
    if (db.entries.some((e) => e.customer_id === entry.customer_id && e.seq === entry.seq)) {
      if (attempt < 2) continue;
      break;
    }
    db.entries.push(entry);
    saveLocal(db);
    void logUsage(input.shop_id, `entry_${input.type}`, usageDetail);
    return entry;
  }
  throw new Error("entry append failed after retries");
}

// ---------- entry flags (important / finished status for catat) ----------

const DEFAULT_FLAGS: EntryFlags = { important: false, finished: false };

export async function getEntryFlagsMap(entryIds: string[]): Promise<Record<string, EntryFlags>> {
  if (entryIds.length === 0) return {};
  if (isSupabaseEnabled()) {
    try {
      const { data, error } = await sb()
        .from("entry_flags")
        .select("entry_id, important, finished")
        .in("entry_id", entryIds);
      if (error || !data) return {};
      const out: Record<string, EntryFlags> = {};
      for (const row of data as { entry_id: string; important: boolean; finished: boolean }[]) {
        out[row.entry_id] = { important: Boolean(row.important), finished: Boolean(row.finished) };
      }
      return out;
    } catch {
      return {};
    }
  }
  const db = getLocal();
  const out: Record<string, EntryFlags> = {};
  for (const id of entryIds) {
    if (db.entry_flags?.[id]) out[id] = db.entry_flags[id];
  }
  return out;
}

async function getEntryFlags(entryId: string): Promise<EntryFlags> {
  const map = await getEntryFlagsMap([entryId]);
  return map[entryId] ?? { ...DEFAULT_FLAGS };
}

export async function setEntryFlags(
  entryId: string,
  patch: Partial<EntryFlags>
): Promise<EntryFlags> {
  const current = await getEntryFlags(entryId);
  const next: EntryFlags = {
    important: patch.important !== undefined ? Boolean(patch.important) : current.important,
    finished: patch.finished !== undefined ? Boolean(patch.finished) : current.finished,
  };
  if (isSupabaseEnabled()) {
    const { error } = await sb()
      .from("entry_flags")
      .upsert({ entry_id: entryId, important: next.important, finished: next.finished }, { onConflict: "entry_id" });
    if (error) {
      // Ignore if migration 0002_entry_flags has not been applied yet.
    }
    return next;
  }
  const db = getLocal();
  if (!db.entry_flags) db.entry_flags = {};
  db.entry_flags[entryId] = next;
  saveLocal(db);
  return next;
}

export async function entriesForShop(shopId: string, type?: EntryType, limit = 500): Promise<ChainEntry[]> {
  if (isSupabaseEnabled()) {
    let q = sb().from("entries").select("*").eq("shop_id", shopId);
    if (type) q = q.eq("type", type);
    const { data } = await q.order("created_at", { ascending: false }).limit(limit);
    return (data ?? []) as ChainEntry[];
  }
  return getLocal()
    .entries.filter((e) => e.shop_id === shopId && (!type || e.type === type))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit);
}

// ---------- bills ----------

export async function createBill(input: {
  shop_id: string;
  customer_id: string;
  items: Bill["items_json"];
  total_sen: number;
  photo_path?: string | null;
}): Promise<Bill> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("bills")
      .insert({
        shop_id: input.shop_id,
        customer_id: input.customer_id,
        items_json: input.items,
        total_sen: input.total_sen,
        photo_path: input.photo_path ?? null,
        status: "sent",
      })
      .select()
      .single();
    if (error) throw new Error(`bill create failed: ${error.message}`);
    return data as Bill;
  }
  const db = getLocal();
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

export async function getBill(id: string): Promise<Bill | undefined> {
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("bills").select("*").eq("id", id).maybeSingle();
    return (data ?? undefined) as Bill | undefined;
  }
  return getLocal().bills.find((b) => b.id === id);
}

// sent -> paid (Dah bayar) or sent -> on_credit (Bayar nanti); bills is not append-only.
// Moves the bill only if it is still in one of `from`, in one atomic update, and says
// whether it moved. Two taps at once: exactly one wins, so a bill can't be sent or paid twice.
export async function moveBillStatus(
  id: string,
  from: Bill["status"][],
  to: Bill["status"]
): Promise<boolean> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("bills")
      .update({ status: to })
      .eq("id", id)
      .in("status", from)
      .select("id");
    if (error) throw new Error(`bill update failed: ${error.message}`);
    return (data?.length ?? 0) > 0;
  }
  const db = getLocal();
  const b = db.bills.find((x) => x.id === id);
  if (!b || !from.includes(b.status)) return false;
  b.status = to;
  saveLocal(db);
  return true;
}

// ---------- confirm tokens (server-side only; unguessable, one-time) ----------

export async function issueConfirmToken(customerId: string, entryId: string): Promise<string> {
  const token = newToken();
  if (isSupabaseEnabled()) {
    const { error } = await sb().from("confirm_tokens").insert({
      token,
      customer_id: customerId,
      entry_id: entryId,
      used: false,
    });
    if (error) throw new Error(`token issue failed: ${error.message}`);
    return token;
  }
  const db = getLocal();
  db.confirm_tokens[token] = { customer_id: customerId, entry_id: entryId, used: false, created_at: new Date().toISOString() };
  saveLocal(db);
  return token;
}

// Permanent per-customer view link (BUG 4): never expires, identifies the
// customer for balance/history/Semak. Confirmations still require a one-time
// confirm token.
export async function getCustomerByViewToken(viewToken: string): Promise<Customer | undefined> {
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("customers").select("*").eq("view_token", viewToken).maybeSingle();
    return (data ?? undefined) as Customer | undefined;
  }
  // Lazily backfill local customers created before view tokens existed.
  const db = getLocal();
  let dirty = false;
  for (const c of db.customers) {
    if (!c.view_token) {
      c.view_token = newToken();
      dirty = true;
    }
  }
  if (dirty) saveLocal(db);
  return db.customers.find((c) => c.view_token === viewToken);
}

export async function customerViewToken(customerId: string): Promise<string | null> {
  const c = await getCustomer(customerId);
  return c?.view_token ?? null;
}

// A confirm link, if it exists and hasn't run out (lib/links.ts). Used ones still count
// until then, so the customer can open the message again to see what they answered.
async function liveConfirmToken(
  token: string
): Promise<{ customer_id: string; entry_id: string; used: boolean } | "expired" | undefined> {
  if (isSupabaseEnabled()) {
    const { data: t } = await sb()
      .from("confirm_tokens")
      .select("customer_id, entry_id, used, created_at")
      .eq("token", token)
      .maybeSingle();
    if (!t) return undefined;
    return confirmLinkExpired(t.created_at) ? "expired" : t;
  }
  const t = getLocal().confirm_tokens[token];
  if (!t) return undefined;
  return confirmLinkExpired(t.created_at) ? "expired" : t;
}

export async function getCustomerByToken(token: string): Promise<Customer | "expired" | undefined> {
  const t = await liveConfirmToken(token);
  if (!t || t === "expired") return t;
  return getCustomer(t.customer_id);
}

export async function pendingConfirmEntry(token: string): Promise<ChainEntry | undefined> {
  const t = await liveConfirmToken(token);
  if (!t || t === "expired" || t.used) return undefined;
  return getEntry(t.entry_id);
}

export async function consumeToken(token: string): Promise<boolean> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb()
      .from("confirm_tokens")
      .update({ used: true })
      .eq("token", token)
      .eq("used", false)
      .gte("created_at", confirmLinkCutoff())
      .select();
    if (error) return false;
    return (data?.length ?? 0) > 0; // 0 rows updated = already used, run out or unknown
  }
  const db = getLocal();
  const t = db.confirm_tokens[token];
  if (!t || t.used || confirmLinkExpired(t.created_at)) return false;
  t.used = true;
  saveLocal(db);
  return true;
}

// A new record link for a customer, when the old one reached the wrong person. The old
// link stops working at once, and so do confirm links already answered (they show the
// record too). Unanswered ones keep working, so a debt waiting for a yes or no can still
// get one; they run out on their own (lib/links.ts).
export async function resetCustomerViewToken(customerId: string): Promise<string> {
  const token = newToken();
  if (isSupabaseEnabled()) {
    const { error } = await sb().from("customers").update({ view_token: token }).eq("id", customerId);
    if (error) throw new Error(`link reset failed: ${error.message}`);
    await sb().from("confirm_tokens").delete().eq("customer_id", customerId).eq("used", true);
    return token;
  }
  const db = getLocal();
  const c = db.customers.find((x) => x.id === customerId);
  if (!c) throw new Error("link reset failed: no customer");
  c.view_token = token;
  for (const [k, t] of Object.entries(db.confirm_tokens)) {
    if (t.customer_id === customerId && t.used) delete db.confirm_tokens[k];
  }
  saveLocal(db);
  return token;
}

// ---------- kept photos and what the model read (M1, M10, M9) ----------
// Photos live in a private Storage bucket (local: data/photos), never at a public URL,
// and are removed after PHOTO_KEEP_DAYS. book_imports holds what the model read from each.

const PHOTO_BUCKET = "photos";

async function removeShopPhotos(shopId: string) {
  const bucket = sb().storage.from(PHOTO_BUCKET);
  // Photos sit at <shop>/<day>/<id>.jpg: list the day folders, then their files.
  const { data: days, error } = await bucket.list(shopId, { limit: 1000 });
  if (error) throw new Error(`photo list failed: ${error.message}`);
  for (const day of days ?? []) {
    const { data: files } = await bucket.list(`${shopId}/${day.name}`, { limit: 1000 });
    const paths = (files ?? []).map((f) => `${shopId}/${day.name}/${f.name}`);
    if (paths.length) {
      const { error: rmError } = await bucket.remove(paths);
      if (rmError) throw new Error(`photo delete failed: ${rmError.message}`);
    }
  }
}

// Keeps the photo and what the model read; returns the read's id. Never throws: a photo that
// can't be kept must not stop the owner getting their bill or table.
export async function keepPhotoRead(
  shopId: string,
  kind: "page" | "order",
  imageBase64: string,
  ocr: unknown
): Promise<string | null> {
  const id = randomUUID();
  const now = new Date();
  const photoPath = `${shopId}/${now.toISOString().slice(0, 10)}/${id}.jpg`;
  try {
    if (isSupabaseEnabled()) {
      const { error: upError } = await sb().storage.from(PHOTO_BUCKET)
        .upload(photoPath, Buffer.from(imageBase64, "base64"), { contentType: "image/jpeg" });
      const { error } = await sb().from("book_imports").insert({
        id, shop_id: shopId, kind, photo_path: upError ? null : photoPath, ocr_json: ocr, status: "read",
      });
      if (upError) console.warn(`photo not kept: ${upError.message}`);
      if (error) throw new Error(error.message);
      await forgetOldPhotos(shopId, now);
      return id;
    }
    const file = path.join(dataDir(), "photos", photoPath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(imageBase64, "base64"));
    const db = getLocal();
    db.book_imports.push({
      id, shop_id: shopId, kind, photo_path: photoPath, ocr_json: ocr, status: "read", accuracy: null,
      created_at: now.toISOString(),
    });
    saveLocal(db);
    await forgetOldPhotos(shopId, now);
    return id;
  } catch (e) {
    console.warn(`photo read not kept: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

// Photos older than PHOTO_KEEP_DAYS are removed as new ones come; the read and its accuracy stay.
async function forgetOldPhotos(shopId: string, now: Date) {
  const cutoff = new Date(now.getTime() - PHOTO_KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("book_imports").select("id, photo_path")
      .eq("shop_id", shopId).lt("created_at", cutoff).not("photo_path", "is", null).limit(100);
    const old = (data ?? []) as { id: string; photo_path: string }[];
    if (!old.length) return;
    const { error } = await sb().storage.from(PHOTO_BUCKET).remove(old.map((r) => r.photo_path));
    if (error) return;
    await sb().from("book_imports").update({ photo_path: null }).in("id", old.map((r) => r.id));
    return;
  }
  const db = getLocal();
  let changed = false;
  for (const r of db.book_imports) {
    if (r.shop_id === shopId && r.photo_path && r.created_at < cutoff) {
      fs.rmSync(path.join(dataDir(), "photos", r.photo_path), { force: true });
      r.photo_path = null;
      changed = true;
    }
  }
  if (changed) saveLocal(db);
}

export async function getBookImport(shopId: string, id: string): Promise<BookImport | undefined> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return undefined;
  if (isSupabaseEnabled()) {
    const { data } = await sb().from("book_imports").select("*").eq("id", id).eq("shop_id", shopId).maybeSingle();
    return (data ?? undefined) as BookImport | undefined;
  }
  return getLocal().book_imports.find((b) => b.id === id && b.shop_id === shopId);
}

// Marks a page read as saved, with its accuracy. Only the first save of a read counts, so a
// second tap or a second save of the same photo can't count its accuracy twice.
export async function markImportSaved(shopId: string, id: string, accuracy: unknown): Promise<boolean> {
  if (isSupabaseEnabled()) {
    const { data, error } = await sb().from("book_imports")
      .update({ status: "imported", accuracy })
      .eq("id", id).eq("shop_id", shopId).eq("status", "read")
      .select("id");
    if (error) throw new Error(`import update failed: ${error.message}`);
    return (data ?? []).length > 0;
  }
  const db = getLocal();
  const row = db.book_imports.find((b) => b.id === id && b.shop_id === shopId && b.status === "read");
  if (!row) return false;
  row.status = "imported";
  row.accuracy = accuracy;
  saveLocal(db);
  return true;
}

// ---------- usage log (M9 Ukur) ----------

export async function logUsage(shopId: string, kind: string, detail = "") {
  if (isSupabaseEnabled()) {
    await sb().from("usage_events").insert({ shop_id: shopId, kind, detail });
    return;
  }
  const db = getLocal();
  db.usage.push({ id: randomUUID(), shop_id: shopId, kind, detail, created_at: new Date().toISOString() });
  saveLocal(db);
}

// How many events of one kind a shop logged since a moment (for daily ILMU limits).
export async function countUsageSince(shopId: string, kind: string, since: Date): Promise<number> {
  if (isSupabaseEnabled()) {
    const { count, error } = await sb()
      .from("usage_events")
      .select("id", { count: "exact", head: true })
      .eq("shop_id", shopId)
      .eq("kind", kind)
      .gte("created_at", since.toISOString());
    if (error) throw new Error(`usage count failed: ${error.message}`);
    return count ?? 0;
  }
  const t = since.getTime();
  return getLocal().usage.filter(
    (u) => u.shop_id === shopId && u.kind === kind && new Date(u.created_at).getTime() >= t
  ).length;
}

// ---------- email sign-in requests (lib/signin-limits.ts) ----------
// Only in Supabase: without it there is no email sign-in. Keys are keyed hashes, never
// the email or address itself, and rows older than a day are removed as new ones come.

export async function recentSigninRequests(
  ipKey: string,
  emailKey: string
): Promise<{ ipSends: Date[]; emailSends: Date[] }> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [ip, email] = await Promise.all([
    sb().from("signin_requests").select("created_at").eq("ip_key", ipKey).eq("sent", true).gte("created_at", since).limit(100),
    sb().from("signin_requests").select("created_at").eq("email_key", emailKey).eq("sent", true).gte("created_at", since).limit(100),
  ]);
  if (ip.error || email.error) throw new Error(`sign-in log read failed: ${(ip.error ?? email.error)!.message}`);
  const dates = (rows: { created_at: string }[] | null) => (rows ?? []).map((r) => new Date(r.created_at));
  return { ipSends: dates(ip.data), emailSends: dates(email.data) };
}

export async function logSigninRequest(ipKey: string, emailKey: string): Promise<string> {
  const { data, error } = await sb()
    .from("signin_requests")
    .insert({ ip_key: ipKey, email_key: emailKey })
    .select("id")
    .single();
  if (error) throw new Error(`sign-in log write failed: ${error.message}`);
  // Keep the table to one day; a failure here only leaves old rows for the next request.
  await sb().from("signin_requests").delete().lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  return data.id as string;
}

export async function markSigninSent(id: string): Promise<void> {
  await sb().from("signin_requests").update({ sent: true }).eq("id", id);
}

// Newest first. Ukur counts from this, so it reads every event, a page at a time.
export async function usageLog(shopId: string, max = 20000): Promise<UsageEvent[]> {
  if (isSupabaseEnabled()) {
    const page = 1000;
    const all: UsageEvent[] = [];
    for (let from = 0; from < max; from += page) {
      const { data, error } = await sb()
        .from("usage_events")
        .select("*")
        .eq("shop_id", shopId)
        .order("created_at", { ascending: false })
        .range(from, Math.min(from + page, max) - 1);
      if (error) throw new Error(`usage read failed: ${error.message}`);
      all.push(...((data ?? []) as UsageEvent[]));
      if (!data || data.length < page) break;
    }
    return all;
  }
  return getLocal().usage.filter((u) => u.shop_id === shopId).reverse().slice(0, max);
}
