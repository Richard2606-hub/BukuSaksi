import { z } from "zod";
import { LIMITS } from "./input-limits";

// Every model output is validated against a fixed schema before it is used (Pengawal, M8).
// Names the model reads are cut to what a record may hold (lib/input-limits.ts), so a long read can still be saved.
const clipped = (max: number) => z.string().min(1).transform((s) => s.slice(0, max));

const itemSchema = z.object({
  name: clipped(LIMITS.itemName),
  qty: z.number().int().positive(),
  price_sen: z.number().int().nonnegative(),
  // Order photos: the line's total when that is what's written (lib/items.ts fromLineTotals).
  line_sen: z.number().int().nonnegative().nullable().optional(),
});

// The amount written for the whole line, if any: code makes the items add up to it (lib/items.ts).
const writtenTotal = z.number().int().nonnegative().nullable().default(null);

const ocrRowSchema = z.object({
  customer: clipped(LIMITS.nickname),
  item: z.string().default("").transform((s) => s.slice(0, LIMITS.itemName)),
  amount_text: z.string(),
  amount_sen: z.number().int(),
  date_text: z.string().default(""),
  paid: z.boolean().default(false),
  confidence: z.number().min(0).max(1),
});

export const ocrResultSchema = z.object({
  rows: z.array(ocrRowSchema),
});

export const parseResultSchema = z.object({
  customer: clipped(LIMITS.nickname),
  items: z.array(itemSchema).min(1),
  total_sen: writtenTotal,
  note: z.string().default(""),
});

export const billItemsSchema = z.object({
  items: z.array(itemSchema).min(1),
});

export const billLineSchema = billItemsSchema.extend({ total_sen: writtenTotal });
