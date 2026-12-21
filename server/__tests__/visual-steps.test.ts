import { describe, expect, it } from "vitest";
import { cycleState, sceneStepCount, stepMs, timelineGaps } from "@shared/visual-steps";
import { parseVisualSpec, type VisualSpec } from "@shared/visuals";

const cycle = (effect?: "grow" | "balance") =>
  parseVisualSpec({ kind: "cycle", caption: "c", effect, steps: [{ label: "a" }, { label: "b" }, { label: "c" }] }) as Extract<VisualSpec, { kind: "cycle" }>;

describe("sceneStepCount", () => {
  it("gives one step per item", () => {
    expect(sceneStepCount({ kind: "flow", caption: "c", steps: [{ label: "a" }, { label: "b" }] })).toBe(2);
  });
  it("uses the longer side when a comparison is uneven", () => {
    expect(sceneStepCount({ kind: "compare", caption: "c", left: { title: "l", points: ["1"] }, right: { title: "r", points: ["1", "2", "3"] } })).toBe(3);
  });
  it("closes a plain loop once, and repeats one that grows or balances", () => {
    expect(sceneStepCount(cycle())).toBe(4);
    expect(sceneStepCount(cycle("grow"))).toBe(10);
  });
  it("keeps every scene under 20 seconds", () => {
    const long = parseVisualSpec({ kind: "cycle", caption: "c", effect: "grow", steps: Array.from({ length: 6 }, (_, i) => ({ label: `s${i}` })) })!;
    expect(sceneStepCount(long) * stepMs(long)).toBeLessThan(20_000);
  });
});

describe("cycle effect", () => {
  it("is optional, so scenes saved before it still draw", () => {
    expect(cycle().effect).toBeUndefined();
  });
  it("drops an effect we can't draw but keeps the scene", () => {
    for (const effect of ["explode", "", null]) {
      const spec = parseVisualSpec({ kind: "cycle", caption: "c", effect, steps: [{ label: "a" }, { label: "b" }, { label: "c" }] });
      expect(spec).not.toBeNull();
      expect((spec as { effect?: string }).effect).toBeUndefined();
    }
  });
  it("grow only ever gets bigger and ends full size", () => {
    const sizes = Array.from({ length: 10 }, (_, i) => cycleState(cycle("grow"), i).size!);
    expect(sizes.every((s, i) => i === 0 || s > sizes[i - 1])).toBe(true);
    expect(sizes[9]).toBeCloseTo(1);
  });
  it("balance swings to both sides of the target and settles on it", () => {
    const off = Array.from({ length: 10 }, (_, i) => cycleState(cycle("balance"), i).size! - 0.65);
    expect(Math.max(...off)).toBeGreaterThan(0.1);
    expect(Math.min(...off)).toBeLessThan(-0.05);
    expect(Math.abs(off[9])).toBeLessThan(0.03);
  });
  it("says nothing about size when the scene doesn't", () => {
    expect(cycleState(cycle(), 2)).toEqual({ index: 2, round: 1, rounds: 1, size: null });
    expect(cycleState(cycle(), 3).index).toBe(0);
  });
});

describe("timelineGaps", () => {
  it("spaces years by the time between them", () => {
    expect(timelineGaps(["1900", "1950", "1960s"])).toEqual([1, 0.2]);
  });
  it("handles BC dates and commas-free early years", () => {
    expect(timelineGaps(["300 BC", "100 BC", "AD 100"])).toEqual([1, 1]);
  });
  it("gives up on anything that isn't a year, or runs backwards", () => {
    expect(timelineGaps(["Step 1", "Step 2"])).toBeNull();
    expect(timelineGaps(["Day 30", "1950"])).toBeNull();
    expect(timelineGaps(["1", "2", "3"])).toBeNull();
    expect(timelineGaps(["1960", "1950"])).toBeNull();
    expect(timelineGaps(["1960", "1960"])).toBeNull();
  });
});
