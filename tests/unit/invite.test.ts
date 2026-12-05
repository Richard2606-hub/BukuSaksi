import { describe, it, expect } from "vitest";
import { inviteOutcome } from "@/lib/invite";

describe("inviteOutcome (helper invitation email)", () => {
  it("is sent when Supabase returns no error", () => {
    expect(inviteOutcome(null)).toBe("sent");
  });

  it("recognises someone who already has an account", () => {
    expect(inviteOutcome({ code: "email_exists", status: 422, message: "A user with this email address has already been registered" })).toBe("has_account");
    expect(inviteOutcome({ status: 422, message: "A user with this email address has already been registered" })).toBe("has_account");
    expect(inviteOutcome({ code: "user_already_exists" })).toBe("has_account");
  });

  it("recognises the email rate limit", () => {
    expect(inviteOutcome({ code: "over_email_send_rate_limit", status: 429, message: "email rate limit exceeded" })).toBe("rate_limited");
    expect(inviteOutcome({ message: "Email rate limit exceeded" })).toBe("rate_limited");
  });

  it("treats anything else as a failure", () => {
    expect(inviteOutcome({ status: 500, message: "Error sending invite email" })).toBe("failed");
  });
});
