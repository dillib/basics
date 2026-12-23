import { describe, expect, it } from "vitest";
import { WORKSHEETS, remake } from "@shared/worksheets";
import { rng } from "@shared/worksheets-data/core";
import { mark, toQuestion } from "@shared/worksheets-data/play";

/** The page (WorksheetProblems.tsx) marks what a learner types with these same functions. */
describe("answering a worksheet on the page", () => {
  it.each(WORKSHEETS.map((w) => [w.slug, w] as const))("%s accepts its own answers", (slug, base) => {
    for (const version of [1, 2, 3]) {
      const w = version === 1 ? base : remake(base, version);
      const r = rng(`sheet-${slug}`);
      let marked = 0;
      for (const part of w.parts) for (const p of part.problems) {
        const q = toQuestion(r, p, part.problems);
        if (!q) continue; // a person has to mark this one
        marked++;
        const answer = q.kind === "choice" ? q.right : q.form === "number" ? q.a.replace(/ \([^)]*\)$/, "").split(" = ").pop()! : q.a;
        expect(mark(q, answer), `${p.q} -> ${answer}`).toBe("right");
        expect(mark(q, "no idea"), p.q).not.toBe("right");
      }
      expect(marked).toBeGreaterThanOrEqual(8);
    }
  });
});
