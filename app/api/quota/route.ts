import { NextResponse } from "next/server";
import { requireShop } from "@/lib/auth";
import { getAllQuotas } from "@/lib/quota";

// Today's ILMU allowance for the signed-in shop (owner and helpers share it).
export async function GET() {
  const guard = await requireShop();
  if (!guard.ok) return guard.res;
  return NextResponse.json({ quotas: await getAllQuotas(guard.ctx.shop.id) });
}
