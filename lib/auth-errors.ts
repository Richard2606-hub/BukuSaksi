// Maps Supabase Auth errors (especially email rate limits) to clear messages in the screen language.
import ms, { type Dict } from "./dictionaries/ms";
import { fmt } from "./i18n";

export function classifyAuthSendError(
  message: string,
  status?: number,
  errors: Dict["errors"] = ms.errors
): { status: number; error: string; code: "rate_limit" | "invalid_email" | "captcha" | "auth_error" } {
  const lower = message.toLowerCase();
  if (
    status === 429 ||
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("only request this after")
  ) {
    const secsMatch = message.match(/after\s+(\d+)\s+seconds?/i);
    return {
      status: 429,
      code: "rate_limit",
      error: secsMatch ? fmt(errors.emailRateLimitSecs, { secs: secsMatch[1] }) : errors.emailRateLimit,
    };
  }
  // Supabase's CAPTCHA check failed (expired, used twice, or missing).
  if (lower.includes("captcha")) {
    return { status: 400, code: "captcha", error: errors.captchaFailed };
  }
  if (lower.includes("invalid format") || lower.includes("unable to validate email")) {
    return {
      status: 400,
      code: "invalid_email",
      error: errors.emailInvalid,
    };
  }
  return {
    status: 400,
    code: "auth_error",
    error: message,
  };
}
