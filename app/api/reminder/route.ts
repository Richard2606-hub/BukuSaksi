import { NextRequest, NextResponse } from "next/server";
import { getCustomer, entriesForCustomer, listCustomers, logUsage } from "@/lib/store";
import { balanceSen } from "@/lib/chain";
import { scrubForPrivacy, toneCheck } from "@/lib/pengawal";
import { ilmuAvailable, ilmuJson, MODEL_FLAGSHIP } from "@/lib/ilmu";
import { senToDisplay } from "@/lib/totals";
import { waLinkOrNull } from "@/lib/wa";
import { requireShop } from "@/lib/auth";
import { belongsToShop } from "@/lib/roles";
import { getQuota, spendQuota } from "@/lib/quota";
import { routeT } from "@/lib/i18n-route";
import { fmt } from "@/lib/i18n";


// M4 Peringatan: flagship model drafts; M8 Pengawal checks; owner edits and presses send.
export async function POST(req: NextRequest) {
  const guard = await requireShop("reminder.draft");
  if (!guard.ok) return guard.res;
  const { shop } = guard.ctx;
  const body = await req.json().catch(() => null);
  const customer_id: string = body?.customer_id ?? "";
  const tone: "lembut" | "biasa" | "tegas" = ["lembut", "biasa", "tegas"].includes(body?.tone) ? body.tone : "biasa";
  // zh is safe to offer only because lib/pengawal.ts checks Chinese too.
  const language: "bm" | "english" | "manglish" | "zh" = ["bm", "english", "manglish", "zh"].includes(body?.language) ? body.language : "bm";

  const customer = await getCustomer(customer_id);
  if (!belongsToShop(customer, shop.id)) {
    return NextResponse.json({ error: (await routeT()).t.errors.recordNotFound }, { status: 404 });
  }
  const balance = balanceSen(await entriesForCustomer(customer_id));

  const fallback = fallbackReminder(customer.nickname, senToDisplay(balance), tone, language);

  const local = async (extra: Record<string, unknown> = {}) => {
    // Template drafts count on Ukur too (audit F6). This kind spends no ILMU quota.
    await logUsage(shop.id, "reminder_drafted", `${tone}/${language}/local`);
    return NextResponse.json({
      draft: fallback,
      tone_check: toneCheck(fallback, await otherNames(shop.id, customer_id)),
      wa_link: waLinkOrNull(customer.phone_e164, fallback),
      source: "local",
      ...extra,
    });
  };

  if (!ilmuAvailable()) return local();

  // Daily limit per shop: when it runs out, the built-in templates still work.
  const before = await getQuota(shop.id, "reminder");
  if (before.exhausted) return local({ quota: before, notice: (await routeT()).t.quota.reminder });
  const quota = await spendQuota(shop.id, before, `${tone}/${language}`);

  const langDesc =
    language === "bm" ? "Bahasa Malaysia, warm but polite" :
    language === "english" ? "simple English" :
    language === "zh" ? "Simplified Chinese as written by Malaysian Chinese, warm and polite" :
    "Manglish, casual Malaysian English with BM words mixed in naturally";
  const toneDesc =
    tone === "lembut" ? "very gentle and kind" :
    tone === "biasa" ? "friendly and neutral" :
    "firm but still respectful";

  try {
    const draft = await ilmuJson({
      model: MODEL_FLAGSHIP,
      system: `You write short WhatsApp payment reminders for Malaysian small shops. Return strict JSON only: {"message": string}.
Rules: max 4 short lines. Mention the amount and say thank you. Never threaten, never shame, never mention other customers, never give deadlines with consequences.`,
      user: `Shop: ${shop.name}. Customer nickname: ${customer.nickname}. Amount owed: ${senToDisplay(balance)}.
Tone: ${toneDesc}. Language: ${langDesc}. Write the reminder.`,
      validate: (raw) => JSON.parse(raw) as { message: string },
    });

    const message = scrubForPrivacy(String(draft.message ?? "").slice(0, 600));
    const check = toneCheck(message, await otherNames(shop.id, customer_id));
    await logUsage(shop.id, "reminder_drafted", `${tone}/${language}/ok=${check.ok}`);
    return NextResponse.json({
      draft: message,
      tone_check: check,
      wa_link: waLinkOrNull(customer.phone_e164, message),
      source: "ilmu",
      quota,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "reminder failed", draft: fallback, source: "local", quota },
      { status: 502 }
    );
  }
}

async function otherNames(shopId: string, exceptId: string): Promise<string[]> {
  return (await listCustomers(shopId)).filter((c) => c.id !== exceptId).map((c) => c.nickname);
}

// Offline fallback so reminders still work if the API is down (Risk: AI service).
function fallbackReminder(nickname: string, amount: string, tone: string, language: string): string {
  if (language === "english") {
    return tone === "lembut"
      ? `Hi ${nickname}! Just a small note from us — your balance is ${amount}. No rush, whenever you're ready. Thank you!`
      : `Hi ${nickname}! Your current balance is ${amount}. Do drop by when you're free. Thank you!`;
  }
  if (language === "zh") {
    // fmt spaces a Latin name from the Chinese ("Ali 你好") but not a Chinese one ("阿明你好").
    return fmt(tone === "lembut"
      ? "{name}你好！小小提醒，你的余额是 {amount}。不急，方便时再还就好。谢谢！"
      : "{name}你好！你目前的余额是 {amount}。有空时请过来结一下。谢谢！", { name: nickname, amount });
  }
  if (language === "manglish") {
    return tone === "lembut"
      ? `Hi ${nickname}! Just a gentle reminder, your balance is ${amount}. Takpe, settle bila free ya. Thank you!`
      : `Hi ${nickname}! Your current balance is ${amount}. Boleh settle bila senang nanti ya. Thanks!`;
  }
  return tone === "lembut"
    ? `Hai ${nickname}! Ingat je, baki anda ${amount}. Tak mengapa, bila ada masa je. Terima kasih banyak!`
    : `Hai ${nickname}! Baki terkini anda ${amount}. Bila senang, boleh jelaskan ya. Terima kasih!`;
}
