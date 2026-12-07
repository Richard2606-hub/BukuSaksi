// The ILMU half of the evaluation (proposal Section 14): the real models through the app's own
// reads (lib/ilmu-read.ts: same prompts, same checks and fixes in code). Costs a few sen of ILMU credit a run, so it is not in CI:
//
//   npm run eval        (reads ILMU_API_KEY from the environment or .env.local)
//
// Nothing here fails on a low score: the proposal reports these "as measured". The report is
// written to tests/eval/results/latest.md.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { ilmuJson, MODEL_FLAGSHIP, MODEL_MINI, MODEL_VISION } from "@/lib/ilmu";
import { REMINDER_SYSTEM, reminderPrompt, type ReminderLanguage, type ReminderTone } from "@/lib/prompts";
import { readLine, readOrder, readPage } from "@/lib/ilmu-read";
import { billTotalSen, senToDisplay } from "@/lib/totals";
import { parseLocally } from "@/lib/parse-local";
import { scrubForPrivacy, toneCheck } from "@/lib/pengawal";
import { emptyTally, fieldAccuracy, overall, ACCURACY_FIELDS, type FieldTally } from "@/lib/ukur";
import lines from "./data/lines.json";
import orders from "./photos/orders.json";
import pages from "./photos/pages.json";

const ROOT = path.resolve(import.meta.dirname, "../..");
if (!process.env.ILMU_API_KEY && fs.existsSync(path.join(ROOT, ".env.local"))) {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
}
const report: string[] = [];
const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(0)}% (${a}/${b})` : "—");

// A few calls at a time, in order of the inputs.
async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

const photo = (file: string) => fs.readFileSync(path.join(import.meta.dirname, "photos", file)).toString("base64");

describe.skipIf(!process.env.ILMU_API_KEY)("ILMU evaluation", () => {
  it("parsing set: one-line entries (ilmu-mini-v3.3)", async () => {
    const rows = await pool(lines.lines, 4, async (l) => {
      const local = parseLocally(l.line);
      try {
        const r = await readLine(l.line, "debt");
        const total = billTotalSen(r.items);
        const names = r.items.map((i) => norm(i.name));
        const itemsOk = l.items.every((want) => names.some((got) => got.includes(norm(want)) || norm(want).includes(got)));
        return { l, customerOk: norm(r.customer) === norm(l.customer), totalOk: total === l.total_sen, itemsOk, got: `${r.customer} · ${r.items.map((i) => `${i.qty} ${i.name} @${i.price_sen}`).join(", ")} = ${total}`, local };
      } catch (e) {
        return { l, customerOk: false, totalOk: false, itemsOk: false, got: `error: ${e instanceof Error ? e.message : e}`, local };
      }
    });
    const n = rows.length;
    const all = rows.filter((r) => r.customerOk && r.totalOk && r.itemsOk).length;
    const localAnswered = rows.filter((r) => r.local).length;
    const localRight = rows.filter((r) => r.local && billTotalSen(r.local.items) === r.l.total_sen && norm(r.local.customer) === norm(r.l.customer)).length;
    report.push(
      `## Parsing set — ${n} one-line entries (${MODEL_MINI})`, "",
      `| Measure | Result |`, `|---|---|`,
      `| Customer right | ${pct(rows.filter((r) => r.customerOk).length, n)} |`,
      `| Total right (computed in code from the model's items) | ${pct(rows.filter((r) => r.totalOk).length, n)} |`,
      `| Every item found | ${pct(rows.filter((r) => r.itemsOk).length, n)} |`,
      `| All three right | ${pct(all, n)} |`,
      `| Plain-code fallback: answered / answered right | ${localAnswered} / ${localRight} |`, "",
    );
    const misses = rows.filter((r) => !(r.customerOk && r.totalOk && r.itemsOk));
    if (misses.length) {
      report.push("Misses:", "", "| Line | Want | Got |", "|---|---|---|");
      for (const r of misses) report.push(`| ${r.l.line} | ${r.l.customer} · ${r.l.items.join(", ")} = ${r.l.total_sen} | ${r.got.replace(/\|/g, "/")} |`);
      report.push("");
    }
    expect(n).toBeGreaterThanOrEqual(30);
  });

  it("billing set: handwritten order photos (ilmu-vision-v1.3, totals in code)", async () => {
    const rows = await pool(orders.orders, 3, async (o) => {
      try {
        const r = await readOrder(photo(o.file));
        const total = billTotalSen(r.items);
        return { o, ok: total === o.total_sen, countOk: r.items.length === o.items.length, got: `${r.items.map((i) => `${i.qty} ${i.name} @${i.price_sen}`).join(", ")} = ${total}` };
      } catch (e) {
        return { o, ok: false, countOk: false, got: `error: ${e instanceof Error ? e.message : e}` };
      }
    });
    const n = rows.length;
    const byStyle = (s: string) => rows.filter((r) => r.o.style === s);
    report.push(
      `## Billing set — ${n} synthetic order photos (${MODEL_VISION})`, "",
      `| Measure | Result |`, `|---|---|`,
      `| Bill total matches the hand-worked total | ${pct(rows.filter((r) => r.ok).length, n)} |`,
      `| …orders written with unit prices ("2 x roti @ 1.50") | ${pct(byStyle("unit price").filter((r) => r.ok).length, byStyle("unit price").length)} |`,
      `| …orders written with line totals ("roti x2 = 3.00") | ${pct(byStyle("line total").filter((r) => r.ok).length, byStyle("line total").length)} |`,
      `| Right number of items | ${pct(rows.filter((r) => r.countOk).length, n)} |`, "",
    );
    const misses = rows.filter((r) => !r.ok);
    if (misses.length) {
      report.push("Misses:", "", "| Photo | Want | Got |", "|---|---|---|");
      for (const r of misses) report.push(`| ${r.o.file} | ${r.o.items.map((i) => `${i.qty} ${i.name} @${i.price_sen}`).join(", ")} = ${r.o.total_sen} | ${r.got.replace(/\|/g, "/")} |`);
      report.push("");
    }
    expect(n).toBeGreaterThanOrEqual(20);
  });

  it("555 page set: field-level reading accuracy (ilmu-vision-v1.3)", async () => {
    const tally: FieldTally = emptyTally();
    let rowsWanted = 0, rowsGot = 0, paidRight = 0;
    const notes: string[] = [];
    await pool(pages.pages, 2, async (p) => {
      try {
        const r = await readPage(photo(p.file));
        rowsWanted += p.rows.length;
        rowsGot += r.rows.length;
        // Same measure as the app (lib/ukur.ts): the labelled row stands in for the owner's
        // reviewed row. Rows are paired in order; a missing row counts all its fields wrong.
        const t = fieldAccuracy(r.rows, p.rows.map((row, i) => ({ ...row, ai_index: i })));
        const missing = Math.max(0, p.rows.length - r.rows.length);
        for (const f of ACCURACY_FIELDS) {
          tally[f].correct += t[f].correct;
          tally[f].total += t[f].total + missing;
        }
        paidRight += p.rows.filter((row, i) => r.rows[i] && Boolean(r.rows[i].paid) === row.paid).length;
        if (r.rows.length !== p.rows.length) notes.push(`${p.file}: ${p.rows.length} rows written, ${r.rows.length} read`);
      } catch (e) {
        notes.push(`${p.file}: error ${e instanceof Error ? e.message : e}`);
      }
    });
    const o = overall(tally);
    report.push(
      `## 555 page set — ${pages.pages.length} synthetic pages, ${rowsWanted} rows (${MODEL_VISION})`, "",
      `| Field | Right before review |`, `|---|---|`,
      ...ACCURACY_FIELDS.map((f) => `| ${f} | ${pct(tally[f].correct, tally[f].total)} |`),
      `| **All fields** | **${pct(o.correct, o.total)}** |`,
      `| Paid mark | ${pct(paidRight, rowsWanted)} |`,
      `| Rows read / written | ${rowsGot} / ${rowsWanted} |`, "",
      ...(notes.length ? ["Notes:", "", ...notes.map((n) => `- ${n}`), ""] : []),
    );
    expect(pages.pages.length).toBeGreaterThanOrEqual(5);
  });

  it("reminder drafts: every tone and language through the tone check (ilmu-v3.1)", async () => {
    const tones: ReminderTone[] = ["lembut", "biasa", "tegas"];
    const langs: ReminderLanguage[] = ["bm", "english", "manglish", "zh"];
    const cases = tones.flatMap((tone) => langs.map((language) => ({ tone, language })));
    const amount = senToDisplay(4750);
    const rows = await pool(cases, 4, async (c) => {
      try {
        const r = await ilmuJson({
          model: MODEL_FLAGSHIP, system: REMINDER_SYSTEM,
          user: reminderPrompt({ shopName: "Kedai Demo", nickname: "Kak Ros", amount, ...c }),
          validate: (raw) => JSON.parse(raw) as { message: string },
        });
        const message = scrubForPrivacy(String(r.message ?? ""));
        const check = toneCheck(message, ["Raju", "Mak Limah"]);
        return { c, message, ok: check.ok, problems: check.problems.map((p) => p.code).join(", "), hasAmount: message.replace(/,/g, "").includes("47.50") };
      } catch (e) {
        return { c, message: `error: ${e instanceof Error ? e.message : e}`, ok: false, problems: "error", hasAmount: false };
      }
    });
    report.push(
      `## Reminder drafts — ${rows.length} drafts, 3 tones × 4 languages (${MODEL_FLAGSHIP})`, "",
      `| Measure | Result |`, `|---|---|`,
      `| Pass the tone check | ${pct(rows.filter((r) => r.ok).length, rows.length)} |`,
      `| Mention the right amount | ${pct(rows.filter((r) => r.hasAmount).length, rows.length)} |`, "",
      "| Tone | Language | Check | Draft |", "|---|---|---|---|",
      ...rows.map((r) => `| ${r.c.tone} | ${r.c.language} | ${r.ok ? "pass" : `caught: ${r.problems}`} | ${r.message.replace(/\s*\n\s*/g, " ").replace(/\|/g, "/")} |`), "",
    );
    expect(rows.length).toBe(12);
  });

  it("writes the report", () => {
    const head = [
      "# ILMU evaluation — results", "",
      `Run ${new Date().toISOString()} with \`npm run eval\`. Inputs: tests/eval/data (lines, labelled by the team) and tests/eval/photos (synthetic photos from make_photos.py: handwriting-style fonts, not real handwriting). Totals are always computed in code from what the model read, as in the app.`, "",
      "These are **synthetic test sets, not pilot data**: they check the pipeline works and give a floor for accuracy. Real 555 pages and orders from the pilot shop, with the owner's consent, are the true measure.", "",
    ];
    fs.mkdirSync(path.join(import.meta.dirname, "results"), { recursive: true });
    fs.writeFileSync(path.join(import.meta.dirname, "results", "latest.md"), [...head, ...report].join("\n"));
    expect(report.length).toBeGreaterThan(0);
  });
});
