import { z } from "zod";

// Every model output is validated against a fixed schema before it is used (Pengawal, M8).

const itemSchema = z.object({
  name: z.string().min(1),
  qty: z.number().int().positive(),
  price_sen: z.number().int().nonnegative(),
});

const ocrRowSchema = z.object({
  customer: z.string().min(1),
  item: z.string().default(""),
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
  customer: z.string().min(1),
  items: z.array(itemSchema).min(1),
  note: z.string().default(""),
});

export const billItemsSchema = z.object({
  items: z.array(itemSchema).min(1),
});
