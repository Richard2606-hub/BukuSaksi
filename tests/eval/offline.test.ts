// Evaluation sets that need no AI: they run on every push (CI) with the unit tests.
// The ILMU half of the evaluation is in ilmu.eval.ts (npm run eval).
import { describe, expect, it } from "vitest";
import { toneCheck } from "@/lib/pengawal";
import { parseLocally } from "@/lib/parse-local";
import { billTotalSen } from "@/lib/totals";
import { writtenTotalSen } from "@/lib/items";
import tone from "./data/tone.json";
import lines from "./data/lines.json";

describe("reminder tone set (fixed)", () => {
  it("has at least 30 drafts across BM, English, Manglish and Chinese", () => {
    expect(tone.drafts.length).toBeGreaterThanOrEqual(30);
    expect(new Set(tone.drafts.map((d) => d.lang))).toEqual(new Set(["bm", "english", "manglish", "zh"]));
  });
  for (const d of tone.drafts) {
    it(`${d.ok ? "passes" : "catches"} [${d.lang}] ${d.text}`, () => {
      const check = toneCheck(d.text, tone.others);
      expect(check.ok).toBe(d.ok);
      if (!d.ok) expect(check.problems.map((p) => p.code)).toEqual(expect.arrayContaining(d.codes ?? []));
    });
  }
});

describe("parsing set: plain-code fallback", () => {
  it("has at least 30 labelled lines", () => {
    expect(lines.lines.length).toBeGreaterThanOrEqual(30);
  });
  // The fallback reads only "Name qty item … total". It may give up on a line (the owner then
  // types it), but whenever it does answer, the total it bills must be the hand-worked one.
  for (const l of lines.lines) {
    it(`never bills a wrong total: ${l.line}`, () => {
      const r = parseLocally(l.line);
      if (r) expect(billTotalSen(r.items)).toBe(l.total_sen);
    });
  }
});

describe("parsing set: the written total, read by code", () => {
  for (const l of lines.lines) {
    it(`reads ${l.line.includes("@") ? "no single total" : l.total_sen} from: ${l.line}`, () => {
      expect(writtenTotalSen(l.line)).toBe(l.line.includes("@") ? null : l.total_sen);
    });
  }
});
