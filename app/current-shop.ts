"use client";

// Which shop the signed-in person is working in, shared by the shop bar and the form drafts.
// One request per page view (concurrent callers share it); the last answer is kept so a
// client-side navigation can show the bar at once while it re-checks.

export interface ShopItem { id: string; name: string; role: "owner" | "helper" }
export interface ShopInfo { shops: ShopItem[]; current_id: string | null }

let inflight: Promise<ShopInfo | null> | null = null;
let last: ShopInfo | null = null;

export function lastShopInfo(): ShopInfo | null {
  return last;
}

// Call when the current shop or the signed-in person changes without a page reload
// (new shop, picking a shop on setup, signing out), so no screen shows the old shop.
export function forgetShopInfo() {
  last = null;
}

export function loadShopInfo(): Promise<ShopInfo | null> {
  if (!inflight) {
    inflight = fetch("/api/shop")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        last = json && Array.isArray(json.shops) ? { shops: json.shops, current_id: json.current_id ?? null } : null;
        return last;
      })
      .catch(() => null)
      .finally(() => { inflight = null; });
  }
  return inflight;
}

// Switches the current shop. The caller reloads the page, so every screen (and every
// unsaved form, which is kept per shop) shows the new shop's data.
export async function switchShop(id: string): Promise<{ ok: true } | { ok: false; error?: string }> {
  const res = await fetch("/api/shop/select", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shop_id: id }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    return { ok: false, error: json.error };
  }
  forgetShopInfo();
  return { ok: true };
}
