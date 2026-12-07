// Who may do what inside a shop. Pure functions so they can be unit-tested.
//
// Owner: everything. Helper: records debts, bills, imports and reminders, but
// money-in (Dah bayar) and corrections stay with the owner, because Dah bayar
// must be tapped by whoever checked their own bank or e-wallet app.

export type ShopRole = "owner" | "helper";

const OWNER_ONLY_ACTIONS = new Set<string>([
  "payment.record",
  "correction.create",
  "customer.update",
  "customer.reset_link",
  "shop.rename",
  "shop.qr",
  "shop.delete",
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

// A shop has one owner and at most this many helpers.
export const MAX_HELPERS = 2;
// One person may own this many shops (ILMU limits are per shop, so this also caps cost).
export const MAX_OWNED_SHOPS = 5;

// Which shop the person is working in: the one they last picked, if they still belong
// to it; otherwise their first shop they own; otherwise the first shop they help in.
export function pickCurrentShop<T extends { shop_id: string; role: ShopRole }>(
  memberships: T[],
  chosenShopId: string | undefined
): T | undefined {
  return (
    memberships.find((m) => m.shop_id === chosenShopId) ??
    memberships.find((m) => m.role === "owner") ??
    memberships[0]
  );
}

// Shop names compared the way people read them: case and extra spaces don't count.
export function sameShopName(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
  return norm(a) === norm(b);
}
