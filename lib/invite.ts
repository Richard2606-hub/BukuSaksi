// What happened when a helper's invitation email was requested from Supabase.
//  sent         - a new account was created and the email went out
//  has_account  - they already signed in before; Supabase only invites new emails,
//                 so nothing is sent, and none is needed: the shop shows up on reload
//  rate_limited - the project's email quota is used up for now
//  failed       - anything else (including no Supabase in local dev)
export type InviteOutcome = "sent" | "has_account" | "rate_limited" | "failed";

export function inviteOutcome(error: { code?: string; status?: number; message?: string } | null): InviteOutcome {
  if (!error) return "sent";
  const message = (error.message ?? "").toLowerCase();
  if (error.code === "email_exists" || error.code === "user_already_exists" || message.includes("already been registered")) {
    return "has_account";
  }
  if (error.code === "over_email_send_rate_limit" || error.status === 429 || message.includes("rate limit")) {
    return "rate_limited";
  }
  return "failed";
}
