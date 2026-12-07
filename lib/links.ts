// How long customer links work. Pure functions so they can be unit-tested.
//
// Two kinds of customer link (see app/api/confirm/route.ts):
// - the record link (customers.view_token): one per customer, kept so the customer can
//   always look back at their record. It doesn't run out; if it reaches the wrong person,
//   the owner makes a new one and the old one stops working at once.
// - a confirm link (confirm_tokens): sent with each debt, for one "yes" or "no". It runs
//   out CONFIRM_LINK_DAYS after it was sent, used or not, so an old WhatsApp message
//   doesn't keep showing the record forever.

export const CONFIRM_LINK_DAYS = 30;

export function confirmLinkExpired(createdAt: string | null | undefined, now: Date = new Date()): boolean {
  // Local records made before links had a date: treat as new rather than lock anyone out.
  if (!createdAt) return false;
  const made = Date.parse(createdAt);
  if (!Number.isFinite(made)) return false;
  return now.getTime() - made > CONFIRM_LINK_DAYS * 24 * 60 * 60 * 1000;
}

// The oldest moment a confirm link may have been made and still work.
export function confirmLinkCutoff(now: Date = new Date()): string {
  return new Date(now.getTime() - CONFIRM_LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

// Photos of 555 pages and orders are kept privately this many days, then removed.
export const PHOTO_KEEP_DAYS = 90;
