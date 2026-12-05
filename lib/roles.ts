// Who may do what inside a shop. Pure functions so they can be unit-tested.
//
// Owner: everything. Helper: records debts, bills, imports and reminders, but
// money-in (Dah bayar) and corrections stay with the owner, because Dah bayar
// must be tapped by whoever checked their own bank or e-wallet app.

export type ShopRole = "owner" | "helper";

const OWNER_ONLY_ACTIONS = new Set<string>([
  "payment.record",
  "correction.create",
  "shop.rename",
  "helper.add",
  "helper.remove",
]);

export function canDo(role: ShopRole, action: string): boolean {
  if (role === "owner") return true;
  return !OWNER_ONLY_ACTIONS.has(action);
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

// A record (customer, entry, bill) may only be touched from the shop it belongs to.
export function belongsToShop<T extends { shop_id: string }>(
  record: T | null | undefined,
  shopId: string
): record is T {
  return Boolean(record && record.shop_id === shopId);
}

export const SHOP_NAME_MAX = 60;

export function cleanShopName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > SHOP_NAME_MAX) return null;
  return name;
}
