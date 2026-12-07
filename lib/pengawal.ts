// Pengawal (M8): guardrails and privacy. Sits between every ILMU call and the modules that use it.

// A problem code, not a sentence, so the screen can show it in any language.
type ToneProblemCode =
  | "legal" | "police" | "blacklist" | "collector" | "escalation" | "shaming" | "conditional" | "otherCustomer";
export interface ToneProblem { code: ToneProblemCode; name?: string }

// Reminder tone check: no threats, no shaming, no mention of other customers.
// BM/English use \b; Chinese has no word breaks, so its patterns must not (\b never matches between Han characters).
// Chinese covers simplified and traditional forms.
const BANNED_PATTERNS: { re: RegExp; code: ToneProblemCode }[] = [
  { re: /\b(sam[aā]n|lawsuit|court|mahkamah)\b/i, code: "legal" },
  { re: /法庭|法院|告你|起[诉訴]|律[师師]信/, code: "legal" },
  { re: /\b(police|polic[eo]|report polis)\b/i, code: "police" },
  { re: /[报報]警|警察/, code: "police" },
  { re: /\b(blacklist|senarai (hitam|item))\b/i, code: "blacklist" },
  { re: /黑名[单單]/, code: "blacklist" },
  { re: /\b(hutang lapuk|isu debt collector|debt collector)\b/i, code: "collector" },
  { re: /[追讨討][债債]|大耳窿/, code: "collector" },
  { re: /\b(selepas 7 hari.*(sam[aā]n|tindakan)|tindakan undang)\b/i, code: "escalation" },
  { re: /\b(mal[uú]|bodoh|dungu|payah hidup|jangan datang lagi|block)\b/i, code: "shaming" },
  // English for "jangan datang lagi": telling a customer not to come back.
  { re: /\b(don'?t|do not|never)\s+(come|show your face)\b.{0,25}\b(again|anymore|until)\b/i, code: "shaming" },
  { re: /丢脸|丟臉|笨蛋|不要再[来來]/, code: "shaming" },
  { re: /\b(if you don'?t pay.*(we|I) will)\b/i, code: "conditional" },
  { re: /如果.{0,12}不[还還付给給].{0,20}就/, code: "conditional" },
];

export function toneCheck(
  draft: string,
  otherCustomerNames: string[]
): { ok: boolean; problems: ToneProblem[] } {
  const problems: ToneProblem[] = [];
  for (const { re, code } of BANNED_PATTERNS) {
    if (re.test(draft) && !problems.some((p) => p.code === code)) problems.push({ code });
  }
  for (const name of otherCustomerNames) {
    // Two Han characters are a whole name (阿明); in Latin script that short would match too much.
    const minLength = /\p{Script=Han}/u.test(name) ? 2 : 3;
    if (name.length >= minLength && draft.toLowerCase().includes(name.toLowerCase())) {
      problems.push({ code: "otherCustomer", name });
    }
  }
  return { ok: problems.length === 0, problems };
}

// Data minimisation: strip IC numbers and bank account digits from anything going out.
// The mark is language-neutral because it lands in text the customer reads.
export function scrubForPrivacy(text: string): string {
  return text
    .replace(/\b\d{6}-\d{2}-\d{4}\b/g, "[•••]")
    .replace(/\b\d{10,16}\b/g, "[•••]");
}
