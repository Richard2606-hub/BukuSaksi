// Limits on sending email sign-in links. Pure functions so they can be unit-tested.
//
// Supabase's built-in mailer sends only a few emails an hour for the whole project, so a
// stranger asking for links again and again would block email sign-in for every owner.
// The CAPTCHA (Cloudflare Turnstile, checked by Supabase) stops scripts; these limits,
// kept in the database so every server instance sees them, stop one person or network
// from having link after link sent, and one email from being flooded with links.
// Only links actually sent count: a try that fails (bad CAPTCHA, typo, Supabase refusal)
// sends no email, so it can't use up the quota, and counting it would only lock out real
// owners, many of whom share one mobile network address.
import { createHmac } from "node:crypto";

export const SIGNIN_LIMITS = {
  emailCooldownSecs: 60, // one link per email per minute
  emailPerDay: 5,        // links actually sent to one email in 24 hours
  ipPerHour: 5,          // links sent from one network in an hour
  ipPerDay: 20,          // links sent from one network in 24 hours
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export type SigninBlock = "email_cooldown" | "email_daily" | "ip_hourly" | "ip_daily";

export type SigninCheck = { ok: true } | { ok: false; reason: SigninBlock; retryAfterSecs: number };

// ipSends / emailSends: links actually sent from this network / to this email in the
// last day. Failed tries don't count, so nobody can lock out someone else's email or
// network without passing the CAPTCHA.
export function checkSigninLimits(
  ipSends: Date[],
  emailSends: Date[],
  now: Date = new Date(),
  limits = SIGNIN_LIMITS
): SigninCheck {
  const t = now.getTime();
  const waitUntil = (since: number, window: number) => Math.max(1, Math.ceil((since + window - t) / 1000));
  const within = (dates: Date[], window: number) =>
    dates.map((d) => d.getTime()).filter((d) => t - d < window).sort((a, b) => a - b);

  const emailMinute = within(emailSends, limits.emailCooldownSecs * 1000);
  if (emailMinute.length > 0) {
    return { ok: false, reason: "email_cooldown", retryAfterSecs: waitUntil(emailMinute[emailMinute.length - 1], limits.emailCooldownSecs * 1000) };
  }
  const emailDay = within(emailSends, DAY);
  if (emailDay.length >= limits.emailPerDay) {
    return { ok: false, reason: "email_daily", retryAfterSecs: waitUntil(emailDay[emailDay.length - limits.emailPerDay], DAY) };
  }
  const ipDay = within(ipSends, DAY);
  if (ipDay.length >= limits.ipPerDay) {
    return { ok: false, reason: "ip_daily", retryAfterSecs: waitUntil(ipDay[ipDay.length - limits.ipPerDay], DAY) };
  }
  const ipHour = within(ipSends, HOUR);
  if (ipHour.length >= limits.ipPerHour) {
    return { ok: false, reason: "ip_hourly", retryAfterSecs: waitUntil(ipHour[ipHour.length - limits.ipPerHour], HOUR) };
  }
  return { ok: true };
}

// The caller's address as Vercel reports it (Vercel sets these headers itself, so a
// client can't fake them). IPv6 is cut to its /64, the block one home or phone gets,
// so rotating addresses inside it doesn't reset the limit.
export function clientNetwork(headers: Headers): string {
  const raw = (headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0] ?? "").trim();
  if (!raw) return "unknown";
  if (!raw.includes(":")) return raw;
  return ipv6Prefix64(raw);
}

export function ipv6Prefix64(ip: string): string {
  const addr = ip.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (addr.includes(".")) return addr; // IPv4-mapped (::ffff:1.2.3.4): keep whole
  const [head, tail] = addr.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  const fill = addr.includes("::") ? 8 - headParts.length - tailParts.length : 0;
  const parts = [...headParts, ...Array(Math.max(0, fill)).fill("0"), ...tailParts];
  return parts.slice(0, 4).map((p) => p.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

// Emails and addresses are stored only as keyed hashes: enough to count requests,
// not enough to read back who asked. secret is a server-only key.
export function hashKey(kind: "email" | "ip", value: string, secret: string): string {
  return createHmac("sha256", secret).update(`${kind}:${value.trim().toLowerCase()}`).digest("hex").slice(0, 32);
}
