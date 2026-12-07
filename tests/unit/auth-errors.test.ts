import { describe, expect, it } from "vitest";
import { classifyAuthSendError } from "@/lib/auth-errors";

describe("classifyAuthSendError", () => {
  it("maps Supabase email rate limit exceeded to 429 with Malay guidance and Google hint", () => {
    const res = classifyAuthSendError("email rate limit exceeded", 429);
    expect(res.status).toBe(429);
    expect(res.code).toBe("rate_limit");
    expect(res.error).toContain("Had penghantaran emel");
    expect(res.error).toContain("Google");
  });

  it("extracts cooldown seconds from Supabase security wait message", () => {
    const res = classifyAuthSendError("For security purposes, you can only request this after 52 seconds.");
    expect(res.status).toBe(429);
    expect(res.code).toBe("rate_limit");
    expect(res.error).toContain("52 saat");
  });

  it("maps a failed CAPTCHA check to 400 with its own code", () => {
    const res = classifyAuthSendError("captcha protection: request disallowed (timeout-or-duplicate)", 400);
    expect(res.status).toBe(400);
    expect(res.code).toBe("captcha");
    expect(res.error).toContain("Google");
  });

  it("maps invalid email format errors to 400", () => {
    const res = classifyAuthSendError("Unable to validate email address: invalid format", 400);
    expect(res.status).toBe(400);
    expect(res.code).toBe("invalid_email");
  });
});
