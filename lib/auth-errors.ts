// Maps Supabase Auth errors (especially email rate limits) to clear Malay messages.

export function classifyAuthSendError(
  message: string,
  status?: number
): { status: number; error: string; code: "rate_limit" | "invalid_email" | "auth_error" } {
  const lower = message.toLowerCase();
  if (
    status === 429 ||
    lower.includes("rate limit") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("only request this after")
  ) {
    const secsMatch = message.match(/after\s+(\d+)\s+seconds?/i);
    const waitNote = secsMatch ? ` Sila tunggu ${secsMatch[1]} saat.` : " Sila tunggu beberapa minit.";
    return {
      status: 429,
      code: "rate_limit",
      error: `Had penghantaran emel dicapai buat sementara waktu.${waitNote} Cuba log masuk dengan Google di bawah, atau cuba lagi sebentar lagi.`,
    };
  }
  if (lower.includes("invalid format") || lower.includes("unable to validate email")) {
    return {
      status: 400,
      code: "invalid_email",
      error: "Format emel tidak sah.",
    };
  }
  return {
    status: 400,
    code: "auth_error",
    error: message,
  };
}
