import { NextRequest, NextResponse } from "next/server";
import { ilmuAvailable } from "@/lib/ilmu";
import { readOrder, readPage } from "@/lib/ilmu-read";
import { requireShop } from "@/lib/auth";
import { keepPhotoRead } from "@/lib/store";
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

  try {
    const result = kind === "page" ? await readPage(imageBase64) : await readOrder(imageBase64);
    // The photo and what the model read are kept privately (M9 accuracy, Section 12).
    const import_id = await keepPhotoRead(shop.id, kind, imageBase64, result);
    return NextResponse.json({ ...result, import_id, quota });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "vision failed", rows: [], quota },
      { status: 502 }
    );
  }
}
