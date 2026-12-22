/**
 * What every worksheet is made of: problem types, pictures, sections and the
 * seeded random numbers that keep a page's problems the same on every visit.
 * Used by shared/worksheets.ts and the grade files next to this one.
 */

/** A picture for a problem, drawn by client/src/components/WorksheetArt.tsx. */
export type Dot = "star" | "heart" | "circle" | "square" | "triangle";
export type Art =
  | { kind: "count"; n: number; shape: Dot; crossed?: number }
  | { kind: "groups"; a: number; b: number; shape: Dot; labels?: boolean }
  | { kind: "shape"; name: string }
  | { kind: "blocks"; hundreds: number; tens: number; ones: number }
  | { kind: "clock"; h: number; m: number }
  | { kind: "coins"; coins: number[] }
  | { kind: "array"; rows: number; cols: number }
  | { kind: "bars"; bars: [number, number][] }
  | { kind: "rect"; l: number; w: number; grid?: boolean }
  | { kind: "line"; from: number; to: number; parts: number; mark: number; labels?: "all" | "ends" }
  | { kind: "box"; l: number; w: number; h: number }
  | { kind: "right"; a: string; b: string; c: string }
  | { kind: "circle"; label: string; of: "radius" | "diameter" }
  | { kind: "plane"; points: [number, number][]; line?: boolean; lo: number; hi: number }
  | { kind: "stack"; top: string; bottom: string; op: string }
  | { kind: "longdiv"; n: number; d: number }
  | { kind: "angle"; deg: number; of?: 90 | 180 };

export interface WorksheetProblem {
  /** The whole question in words. Must make sense without the picture (search engines, Markdown, screen readers). */
  q: string;
  a: string;
  art?: Art;
  /** Shorter wording to show next to the picture. "" shows the picture alone. */
  prompt?: string;
}

/** A section of a sheet. `room` is the space to answer: a line, or space to work it out. */
export interface WorksheetPart {
  title: string;
  cols: 1 | 2 | 3 | 4;
  room: "none" | "line" | "work";
  problems: WorksheetProblem[];
}

export const part = (title: string, cols: WorksheetPart["cols"], room: WorksheetPart["room"], problems: WorksheetProblem[]): WorksheetPart => ({ title, cols, room, problems });

export type Grade = "k" | 1 | 2 | 4 | 5 | 7 | 8;

export interface WorksheetInput {
  slug: string;
  group: string;
  updated: string;
  title: string;
  h1: string;
  description: string;
  grade: string;
  shortAnswer: string;
  steps: string[];
  example: { q: string; work: string[]; a: string };
  lessons: { slug: string; title: string }[];
  /** Builds the problems. Same answer every time unless called inside `withVersion`. */
  make: () => WorksheetPart[];
}

/** Fills in the parts of a worksheet that follow from its grade and topic. */
export function sheet(grade: Grade, slug: string, topic: string, w: Pick<WorksheetInput, "description" | "shortAnswer" | "steps" | "example" | "make"> & { short?: string }): WorksheetInput {
  const g = grade === "k" ? "Kindergarten" : `Grade ${grade}`;
  const { short = topic, ...rest } = w;
  const long = `${g} ${short} Worksheet with Answers | BasicsTutor`;
  return {
    slug: `${grade === "k" ? "kindergarten" : `grade-${grade}`}-${slug}`,
    group: grade === "k" ? "kindergarten" : `grade-${grade}`,
    updated: "2026-12-22",
    title: long.length <= 60 ? long : `${g} ${short} Worksheet | BasicsTutor`,
    h1: `${g} Math Worksheet: ${topic}`,
    grade: g,
    lessons: [],
    ...rest,
  };
}

// -- Seeded random numbers --------------------------------------------------

function seedOf(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Questions already on the sheet being built, and its worked example. */
let used = new Set<string>();
export function buildParts(w: WorksheetInput): WorksheetPart[] {
  used = new Set([w.example.q]);
  return w.make();
}

let version = 0;
/** Build with other numbers: version 0 is the page everyone (and search engines) sees. */
export function withVersion<T>(v: number, build: () => T): T {
  version = v;
  try { return build(); } finally { version = 0; }
}
/** Whether we are building the page everyone sees. */
export const isFirst = () => version === 0;
/** mulberry32: small, fast, deterministic. */
export function rng(seed: string) {
  let a = seedOf(version ? `${seed}#${version}` : seed);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)];
  return { int, pick };
}

// -- Number helpers ----------------------------------------------------------

export function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return Math.abs(a);
}
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/** 2 -> "²"; 1 -> "" (no exponent shown). */
export const sup = (e: number) => (e === 1 ? "" : String(e).split("").map((d) => (d === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)])).join(""));

/** "2² × 3 × 5" */
export function primeFactorization(n: number): string {
  const parts: string[] = [];
  for (let p = 2; p * p <= n; p++) {
    let e = 0;
    while (n % p === 0) { n /= p; e++; }
    if (e) parts.push(`${p}${sup(e)}`);
  }
  if (n > 1) parts.push(String(n));
  return parts.join(" × ");
}

export const isPrime = (n: number) => {
  if (n < 2) return false;
  for (let p = 2; p * p <= n; p++) if (n % p === 0) return false;
  return true;
};

/** "3/4", or a whole number when the denominator divides out. */
export function frac(n: number, d: number): string {
  const g = gcd(n, d);
  const [nn, dd] = [n / g, d / g];
  return dd === 1 ? String(nn) : `${nn}/${dd}`;
}

/** "44/35 = 1 9/35" for improper results, else the simplified fraction. */
export function fracWithMixed(n: number, d: number): string {
  const f = frac(n, d);
  const g = gcd(n, d);
  const [nn, dd] = [n / g, d / g];
  if (dd === 1 || nn < dd) return f;
  return `${f} = ${Math.floor(nn / dd)} ${nn % dd}/${dd}`;
}

/** Fill `count` problems from `make` (null = try again), skipping anything already on this sheet. */
export function unique(count: number, make: () => WorksheetProblem | null): WorksheetProblem[] {
  const out: WorksheetProblem[] = [];
  for (let tries = 0; out.length < count && tries < count * 200; tries++) {
    const p = make();
    if (!p || used.has(p.q)) continue;
    used.add(p.q);
    out.push(p);
  }
  return out;
}

/** Like `unique`, but takes turns between the templates so the same story never repeats back to back. */
export function mix(count: number, templates: (() => WorksheetProblem | null)[]): WorksheetProblem[] {
  let i = 0;
  return unique(count, () => {
    const p = templates[i % templates.length]();
    if (p) i++;
    return p;
  });
}

/** Whole numbers with a true minus sign: -7 -> "−7". */
export const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));
/** 1250 cents -> "$12.50"; 1200 -> "$12". */
export const money = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
/** Hundredths as a decimal without trailing zeros: 350 -> "3.5". */
export const dec = (hundredths: number) => String(hundredths / 100);
export const comma = (n: number) => n.toLocaleString("en-US");
export type R = ReturnType<typeof rng>;
/** `n` different whole numbers from lo to hi, in random order. */
export function sample(r: R, n: number, lo: number, hi: number): number[] {
  const all = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  for (let i = all.length - 1; i > 0; i--) { const j = r.int(0, i); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, n);
}
