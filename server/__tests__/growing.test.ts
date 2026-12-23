import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WORKSHEETS, remake } from "@shared/worksheets";
import { makeRound } from "@shared/worksheets-data/play";
import { GROWN_FACTS, GROW_QUESTIONS, afterCheck, canGrow, caught, growthNote, isReady } from "@shared/worksheets-data/grow";

const DAY = 86_400_000;
const noon = new Date(2027, 2, 12, 16).getTime(); // the clocks change two days later in the US

describe("growing a creature", () => {
  it("every kindergarten to grade 2 creature can grow, with two new facts, and no other", () => {
    expect(Object.keys(GROWN_FACTS).sort()).toEqual(WORKSHEETS.filter((w) => /^(kindergarten|grade-[12])$/.test(w.group)).map((w) => w.slug).sort());
    const facts = Object.values(GROWN_FACTS).flat();
    expect(new Set(facts).size).toBe(facts.length);
  });

  it("waits 3 days, then 14, and is then fully grown", () => {
    const a = caught(noon);
    expect(isReady(a, noon + 2 * DAY)).toBe(false);
    expect(growthNote(a, noon)).toBe("Can grow in 3 days");
    expect(isReady(a, new Date(2027, 2, 15, 7).getTime())).toBe(true); // by breakfast, not 72 hours later
    const b = afterCheck(a, 4, noon + 3 * DAY);
    expect([b.form, growthNote(b, noon + 3 * DAY)]).toEqual([2, "Can grow in 14 days"]);
    const c = afterCheck(b, 5, noon + 18 * DAY);
    expect(c).toEqual({ form: 3, due: null });
    expect(afterCheck(c, 0, noon + 99 * DAY)).toEqual(c);
  });

  it("a miss keeps the form and is ready again tomorrow", () => {
    const g = afterCheck({ form: 2, due: 0 }, 3, noon);
    expect([g.form, growthNote(g, noon)]).toEqual([2, "Can grow tomorrow"]);
    expect(isReady(g, noon)).toBe(false);
  });

  it("asks five different questions", () => {
    for (const w of WORKSHEETS.filter((w) => canGrow(w.slug))) for (let v = 1; v <= 10; v++) {
      expect(new Set(makeRound(remake(w, v), v, () => remake(w, v + 1000), GROW_QUESTIONS).map((q) => q.q)).size, w.slug).toBe(GROW_QUESTIONS);
    }
  });
});

describe("cards on this device", () => {
  let saved: Map<string, string>; let sent: any[];
  beforeEach(() => {
    vi.resetModules();
    saved = new Map(); sent = [];
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) });
    vi.stubGlobal("fetch", vi.fn(async (_u: string, o: any) => { sent.push(o); return {}; }));
  });
  afterEach(() => vi.unstubAllGlobals());
  const load = () => import("../../client/src/lib/cards");
  const slug = "grade-1-telling-time";

  it("catches, grows once per check, and sends only the step, without cookies", async () => {
    const { growCard, growthOf, readyToGrow, winCard } = await load();
    expect(growthOf(slug)).toBeNull();
    expect(winCard(slug, 1, noon)).toBe("new");
    expect(growCard(slug, 5, noon)).toBeNull();
    expect(winCard(slug, 3, noon + DAY)).toBe("better"); // replaying doesn't change the wait
    expect(readyToGrow(slug, noon + 3 * DAY)).toBe(true);
    expect(growCard(slug, 5, noon + 3 * DAY)?.grew).toBe(true);
    expect(growCard(slug, 5, noon + 3 * DAY)).toBeNull();
    expect(growthOf(slug)?.form).toBe(2);
    expect(sent.map((o) => JSON.parse(o.body))).toEqual([{ step: "creature_caught" }, { step: "grow_passed" }]);
    expect(sent.every((o) => o.credentials === "omit")).toBe(true);
  });

  it("cards won before growing existed are kept and ready; other cards don't grow; broken data is ignored", async () => {
    saved.set("bt-cards", JSON.stringify({ [slug]: 2, "grade-8-slope": 3 }));
    saved.set("bt-growth", JSON.stringify({ [slug]: { form: 9, due: "x" } }));
    const { getCards, growthOf, readyToGrow } = await load();
    expect(getCards()).toEqual({ [slug]: 2, "grade-8-slope": 3 });
    expect(readyToGrow(slug)).toBe(true);
    expect(growthOf("grade-8-slope")).toBeNull();
  });

  it("still works when storage is blocked", async () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    const { growthOf, winCard } = await load();
    expect(winCard(slug, 1)).toBe("new");
    expect(growthOf(slug)?.form).toBe(1);
  });
});
