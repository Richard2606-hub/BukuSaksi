import { NextRequest, NextResponse } from "next/server";
import { ilmuAvailable, ilmuJson, MODEL_VISION } from "@/lib/ilmu";
import { ocrResultSchema, billItemsSchema } from "@/lib/schemas";
import { requireShop } from "@/lib/auth";
import { getQuota, spendQuota } from "@/lib/quota";
import { routeT } from "@/lib/i18n-route";


// M1/M10 step 1: ilmu-vision-v1.3 reads a photo (555 page or handwritten order).
export async function POST(req: NextRequest) {
  const guard = await requireShop("ocr.read");
  if (!guard.ok) return guard.res;
  const { shop } = guard.ctx;
  const body = await req.json().catch(() => null);
  const rawImage = typeof body?.image_base64 === "string" ? body.image_base64.trim() : "";
  const imageBase64 = rawImage.replace(/^data:image\/[^;]+;base64,/, "");
  const kind: "page" | "order" = body?.kind === "order" ? "order" : "page";

  if (!imageBase64) {
    return NextResponse.json({ error: "image_base64 required" }, { status: 400 });
  }
  if (imageBase64.length > 6_000_000) {
    return NextResponse.json({ error: (await routeT()).t.bill.tooBig }, { status: 413 });
  }
  if (!ilmuAvailable()) {
    // The config hint is for the developer's log; the owner gets a translated way forward (audit F18).
    console.warn("ILMU_API_KEY not set — add it to .env.local to enable photo reading");
    return NextResponse.json(
      { error: (await routeT()).t.errors.photoUnavailable, code: "ilmu_off", rows: [] },
      { status: 503 }
    );
  }

  // Daily limit per shop (photo reads have no non-ILMU fallback, so stop here).
  const before = await getQuota(shop.id, "photo");
  if (before.exhausted) {
    return NextResponse.json({ error: (await routeT()).t.quota.photo, code: "quota", quota: before, rows: [] }, { status: 429 });
  }
  const quota = await spendQuota(shop.id, before, kind);

  const prompt =
    kind === "page"
      ? `This is a photo of a handwritten 555 credit book page from a Malaysian shop.
Each line has a customer name, items, an amount (RM), maybe a date and a paid mark.
Extract every line as a row. For each row give: customer, item, amount_sen (integer sen),
amount_text (as written), date_text, paid (true if marked paid), confidence (0-1, your certainty).
Return JSON: {"rows":[...]}. Never invent rows.`
      : `This is a photo of a handwritten order for a Malaysian shop.
Extract the items as: {"items":[{"name":string,"qty":integer,"price_sen":integer}]}.
price_sen is the unit price in sen. Never invent items.`;

  try {
    const result = await ilmuJson({
      model: MODEL_VISION,
      system: "You read Malaysian handwritten shop documents and return strict JSON only.",
      user: prompt,
      imageBase64,
      validate: (raw) => {
        const parsed = JSON.parse(raw);
        if (kind === "page") return ocrResultSchema.parse(parsed);
        return billItemsSchema.parse(parsed);
      },
    });
    return NextResponse.json({ ...result, quota });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "vision failed", rows: [], quota },
      { status: 502 }
    );
  }
}
