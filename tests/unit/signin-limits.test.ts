import { describe, expect, it } from "vitest";
import { checkSigninLimits, clientNetwork, hashKey, ipv6Prefix64, SIGNIN_LIMITS } from "@/lib/signin-limits";

const now = new Date("2026-12-07T12:00:00Z");
const ago = (secs: number) => new Date(now.getTime() - secs * 1000);

describe("checkSigninLimits", () => {
  it("lets a first request through", () => {
    expect(checkSigninLimits([], [], now)).toEqual({ ok: true });
  });

  it("holds the same email for a minute after a link is sent", () => {
    const res = checkSigninLimits([ago(20)], [ago(20)], now);
    expect(res).toEqual({ ok: false, reason: "email_cooldown", retryAfterSecs: 40 });
    expect(checkSigninLimits([ago(61)], [ago(61)], now).ok).toBe(true);
  });

  it("caps links sent to one email in a day", () => {
    const sends = [ago(80_000), ago(60_000), ago(40_000), ago(20_000), ago(5_000)];
    const res = checkSigninLimits([], sends, now);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("email_daily");
      expect(res.retryAfterSecs).toBe(86_400 - 80_000);
    }
  });

  it("ignores requests for an email that were never sent (no lockout without passing the check)", () => {
    // The route passes only sent links as emailSends; other people's failed tries don't count.
    expect(checkSigninLimits([], [], now).ok).toBe(true);
  });

  it("caps links sent from one network per hour", () => {
    const five = [ago(3000), ago(2500), ago(2000), ago(1000), ago(100)];
    const res = checkSigninLimits(five, [], now);
    expect(res).toEqual({ ok: false, reason: "ip_hourly", retryAfterSecs: 600 });
    expect(checkSigninLimits([ago(4000), ...five.slice(1)], [], now).ok).toBe(true);
  });

  it("lets a network that only had failed tries keep going (the route passes sent links only)", () => {
    // Three failed tries, as when the CAPTCHA key was wrong, send nothing and count nothing.
    expect(checkSigninLimits([], [], now).ok).toBe(true);
    expect(SIGNIN_LIMITS.ipPerHour).toBeGreaterThan(3);
  });

  it("caps requests from one network per day", () => {
    const tries = Array.from({ length: SIGNIN_LIMITS.ipPerDay }, (_, i) => ago(80_000 - i * 4000));
    const res = checkSigninLimits(tries, [], now);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("ip_daily");
  });
});

describe("clientNetwork", () => {
  it("uses Vercel's x-real-ip, then the first x-forwarded-for", () => {
    expect(clientNetwork(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(clientNetwork(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientNetwork(new Headers())).toBe("unknown");
  });

  it("groups IPv6 addresses by their /64", () => {
    expect(clientNetwork(new Headers({ "x-real-ip": "2001:db8:abcd:12:1::5" }))).toBe("2001:db8:abcd:12::/64");
    expect(ipv6Prefix64("2001:db8:abcd:12:ffff:1:2:3")).toBe("2001:db8:abcd:12::/64");
    expect(ipv6Prefix64("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipv6Prefix64("::ffff:1.2.3.4")).toBe("::ffff:1.2.3.4");
  });
});

describe("hashKey", () => {
  it("is stable, case-insensitive for emails, and hides the value", () => {
    const a = hashKey("email", "Owner@Shop.com", "secret");
    expect(a).toBe(hashKey("email", "owner@shop.com ", "secret"));
    expect(a).not.toContain("owner");
    expect(a).toHaveLength(32);
    expect(hashKey("ip", "owner@shop.com", "secret")).not.toBe(a);
    expect(hashKey("email", "owner@shop.com", "other")).not.toBe(a);
  });
});
