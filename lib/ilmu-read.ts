// The ILMU reads the app makes, with the code that checks and fixes them. The routes and the
// evaluation (tests/eval/ilmu.eval.ts) both call these, so the evaluation measures the app.
import { ilmuJson, MODEL_MINI, MODEL_VISION } from "./ilmu";
import { BILL_PARSE_SYSTEM, ORDER_PROMPT, PAGE_PROMPT, PARSE_SYSTEM, VISION_SYSTEM } from "./prompts";
import { billItemsSchema, billLineSchema, ocrResultSchema, parseResultSchema } from "./schemas";
import { fitItemsToTotal, fromLineTotals, writtenTotalSen, type Item } from "./items";

// M2: one typed line. Items are made to add up to the total the owner wrote, which code reads
// from the line itself; the model's reading of it is used only when code finds none.
export async function readLine(line: string, mode: "debt"): Promise<{ customer: string; items: Item[]; note: string }>;
export async function readLine(line: string, mode: "bill"): Promise<{ items: Item[] }>;
export async function readLine(line: string, mode: "debt" | "bill") {
  if (mode === "bill") {
    const r = await ilmuJson({ model: MODEL_MINI, system: BILL_PARSE_SYSTEM, user: line, validate: (raw) => billLineSchema.parse(JSON.parse(raw)) });
    return { items: fitItemsToTotal(r.items, writtenTotalSen(line) ?? r.total_sen) };
  }
  const r = await ilmuJson({ model: MODEL_MINI, system: PARSE_SYSTEM, user: line, validate: (raw) => parseResultSchema.parse(JSON.parse(raw)) });
  return { customer: r.customer, items: fitItemsToTotal(r.items, writtenTotalSen(line) ?? r.total_sen), note: r.note };
}

// M1: a 555 page, row by row, as the model read it (the owner reviews every row).
export async function readPage(imageBase64: string) {
  return ilmuJson({ model: MODEL_VISION, system: VISION_SYSTEM, user: PAGE_PROMPT, imageBase64, validate: (raw) => ocrResultSchema.parse(JSON.parse(raw)) });
}

// M10: a handwritten order. Line totals become unit prices in code.
export async function readOrder(imageBase64: string): Promise<{ items: Item[] }> {
  const r = await ilmuJson({ model: MODEL_VISION, system: VISION_SYSTEM, user: ORDER_PROMPT, imageBase64, validate: (raw) => billItemsSchema.parse(JSON.parse(raw)) });
  return { items: fromLineTotals(r.items) };
}
