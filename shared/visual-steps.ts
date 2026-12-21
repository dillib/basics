import type { VisualSpec } from "./visuals";

/**
 * How a concept scene plays, one step at a time. Pure numbers with no React,
 * so the timing rules are tested without a browser.
 */

type CycleSpec = Extract<VisualSpec, { kind: "cycle" }>;

/** The particle scene is continuous; it plays in this many stages. */
const PARTICLE_STAGES = 11;

/** A loop that grows or balances needs repeats to show it; a plain one just closes. */
function cycleRounds(spec: CycleSpec): number {
  if (!spec.effect) return 1;
  return spec.steps.length <= 4 ? 3 : 2;
}

export function sceneStepCount(spec: VisualSpec): number {
  switch (spec.kind) {
    case "particles": return PARTICLE_STAGES;
    case "flow": return spec.steps.length;
    // +1: the last step arrives back at the start, which is the point of a loop.
    case "cycle": return spec.steps.length * cycleRounds(spec) + 1;
    case "compare": return Math.max(spec.left.points.length, spec.right.points.length);
    case "timeline": return spec.events.length;
    case "scale": return spec.items.length;
    case "layers": return spec.layers.length;
  }
}

/** Time on each step: long enough to read its label. */
export function stepMs(spec: VisualSpec): number {
  switch (spec.kind) {
    case "particles": return 900;
    case "scale": return 1000;
    case "cycle": return spec.effect ? 1100 : 1400;
    default: return 1600;
  }
}

/** Where a balancing loop settles, as a share of full size. */
export const BALANCE_TARGET = 0.65;

/** Which stop the loop is at, and how big its result is (null: not stated). */
export function cycleState(spec: CycleSpec, step: number): { index: number; round: number; rounds: number; size: number | null } {
  const n = spec.steps.length;
  const rounds = cycleRounds(spec);
  const p = step / (n * rounds);
  const size =
    spec.effect === "grow" ? 0.35 * Math.pow(1 / 0.35, p) // each round adds more than the last
    : spec.effect === "balance" ? BALANCE_TARGET + 0.35 * Math.exp(-3 * p) * Math.cos(2 * Math.PI * rounds * p)
    : null;
  return { index: step % n, round: Math.min(rounds, Math.floor(step / n) + 1), rounds, size };
}

/** A label that is plainly a year ("1969", "1950s", "300 BC", "AD 79"), else null. */
function parseYear(when: string): number | null {
  const m = /^(?:c\.?\s*|~\s*)?(AD\s+)?(\d{1,4})(s)?(?:\s*(BCE?|CE|AD))?$/i.exec(when.trim());
  if (!m) return null;
  const era = (m[1] ?? m[4] ?? "").trim().toUpperCase();
  if (!era && m[2].length < 3) return null; // "2" is a step, not a year
  return era.startsWith("B") ? -Number(m[2]) : Number(m[2]);
}

/**
 * Relative gap after each event (longest = 1) when every label is a year in
 * order. Null otherwise: spacing then means nothing and stays even.
 */
export function timelineGaps(whens: string[]): number[] | null {
  const years = whens.map(parseYear);
  if (years.some((y) => y === null)) return null;
  const gaps = years.slice(1).map((y, i) => y! - years[i]!);
  const longest = Math.max(...gaps);
  if (longest <= 0 || gaps.some((g) => g < 0)) return null;
  return gaps.map((g) => g / longest);
}
