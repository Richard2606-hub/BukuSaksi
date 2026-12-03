// Pengawal (M8): guardrails and privacy. Sits between every ILMU call and the modules that use it.

import { billItemsSchema, ocrResultSchema, parseResultSchema } from "./schemas";

export function validateModelJson<T>(raw: string, kind: "ocr" | "parse" | "bill"): T {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("model output is not JSON");
  }
  switch (kind) {
    case "ocr":
      return ocrResultSchema.parse(parsed) as T;
    case "parse":
      return parseResultSchema.parse(parsed) as T;
    case "bill":
      return billItemsSchema.parse(parsed) as T;
  }
}

// Reminder tone check: no threats, no shaming, no mention of other customers.
const BANNED_PATTERNS: { re: RegExp; reason: string }[] = [
  { re: /\b(sam[aā]n|lawsuit|court|mahkamah)\b/i, reason: "legal threat" },
  { re: /\b(police|polic[eo]|report polis)\b/i, reason: "police threat" },
  { re: /\b(blacklist|senarai (hitam|item))\b/i, reason: "blacklist threat" },
  { re: /\b(hutang lapuk|isu debt collector|debt collector)\b/i, reason: "collector threat" },
  { re: /\b(selepas 7 hari.*(sam[aā]n|tindakan)|tindakan undang)\b/i, reason: "escalation threat" },
  { re: /\b(mal[uú]|bodoh|dungu|payah hidup|jangan datang lagi|block)\b/i, reason: "shaming language" },
  { re: /\b(if you don'?t pay.*(we|I) will)\b/i, reason: "conditional threat" },
];

export function toneCheck(
  draft: string,
  otherCustomerNames: string[]
): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  for (const { re, reason } of BANNED_PATTERNS) {
    if (re.test(draft)) problems.push(reason);
  }
  for (const name of otherCustomerNames) {
    if (name.length >= 3 && draft.toLowerCase().includes(name.toLowerCase())) {
      problems.push(`mentions another customer: ${name}`);
    }
  }
  return { ok: problems.length === 0, problems };
}

// Data minimisation: strip IC numbers and bank account digits from anything going out.
export function scrubForPrivacy(text: string): string {
  return text
    .replace(/\b\d{6}-\d{2}-\d{4}\b/g, "[IC DIBUANG]")
    .replace(/\b\d{10,16}\b/g, "[NO. DIBUANG]");
}
