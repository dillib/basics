/**
 * Printable math worksheets (/worksheets/<slug>).
 *
 * Search Console shows real demand for "gcf worksheet" and "grade 6 / grade 3
 * math worksheets", so each worksheet is a stable, server-rendered page: a
 * short explanation, a worked example, 20 problems and an answer key. The
 * problems come from a seeded generator, so a page shows the same problems on
 * every visit (search engines see stable content) and the server snapshot,
 * the React page and the Markdown copy all match.
 *
 * Used by server/seo.ts (snapshot, meta, Markdown, sitemap, llms.txt) and
 * client/src/pages/WorksheetPage.tsx.
 */

export interface WorksheetProblem {
  q: string;
  a: string;
}

/** Hub sections, in display order: by grade, then by topic. `label` is the short name for jump links. */
export const WORKSHEET_GROUPS = [
  { id: "grade-3", label: "Grade 3", h2: "Grade 3 math worksheets", intro: "Multiplication, division, fractions, rounding, adding and subtracting to 1,000, and area and perimeter." },
  { id: "grade-6", label: "Grade 6", h2: "Grade 6 math worksheets", intro: "Ratios, percents, fractions and decimals, exponents and order of operations, integers and one-step equations." },
  { id: "factors", label: "GCF, LCM and factors", h2: "GCF, LCM and factors worksheets", intro: "Greatest common factor, least common multiple and prime factorization, with word problems. Grades 5-7." },
] as const;
export type WorksheetGroup = (typeof WORKSHEET_GROUPS)[number]["id"];

export interface Worksheet {
  slug: string;
  group: WorksheetGroup;
  /**
   * Last content change (YYYY-MM-DD). Bump it when you edit the worksheet:
   * it is the sitemap <lastmod>, and a deploy pings IndexNow for worksheets
   * changed in the last few days (server/indexnow.ts).
   */
  updated: string;
  /** <title>, at most 60 characters with the brand. */
  title: string;
  h1: string;
  description: string;
  grade: string;
  /** Answer-first: what this is, in two or three sentences. */
  shortAnswer: string;
  steps: string[];
  example: { q: string; work: string[]; a: string };
  /** Existing lessons to link to (slugs). */
  lessons: { slug: string; title: string }[];
  problems: WorksheetProblem[];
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

/** mulberry32: small, fast, deterministic. */
function rng(seed: string) {
  let a = seedOf(seed);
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
const sup = (e: number) => (e === 1 ? "" : String(e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join(""));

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

const isPrime = (n: number) => {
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

/** Fill `count` problems from `make` (null = try again), skipping repeats. */
function unique(count: number, make: () => WorksheetProblem | null): WorksheetProblem[] {
  const out: WorksheetProblem[] = [];
  const seen = new Set<string>();
  for (let tries = 0; out.length < count && tries < count * 50; tries++) {
    const p = make();
    if (!p || seen.has(p.q)) continue;
    seen.add(p.q);
    out.push(p);
  }
  return out;
}

const COUNT = 20;
const packs = (n: number) => `${n} pack${n === 1 ? "" : "s"}`;

/** "44/35 = 1 9/35" for improper results, else the simplified fraction. */
function fracWithMixed(n: number, d: number): string {
  const f = frac(n, d);
  const g = gcd(n, d);
  const [nn, dd] = [n / g, d / g];
  if (dd === 1 || nn < dd) return f;
  return `${f} = ${Math.floor(nn / dd)} ${nn % dd}/${dd}`;
}
const PRIMES_LESSON = { slug: "how-prime-numbers-work", title: "How Prime Numbers Work" };

// -- Problem sets ------------------------------------------------------------

function gcfProblems(): WorksheetProblem[] {
  const r = rng("gcf");
  const pairs = unique(16, () => {
    const g = r.int(2, 12);
    let m = r.int(1, 9), n = r.int(2, 9);
    while (m === n || gcd(m, n) !== 1) { m = r.int(1, 9); n = r.int(2, 9); }
    const [a, b] = [g * Math.min(m, n), g * Math.max(m, n)];
    if (a === 24 && b === 36) return null; // the worked example
    return { q: `Find the GCF of ${a} and ${b}.`, a: String(gcd(a, b)) };
  });
  const triples = unique(4, () => {
    const g = r.int(2, 6);
    const xs = [r.int(2, 7), r.int(2, 7), r.int(2, 7)].map((x) => x * g).sort((x, y) => x - y);
    if (new Set(xs).size < 3) return null;
    const ans = gcd(gcd(xs[0], xs[1]), xs[2]);
    return { q: `Find the GCF of ${xs[0]}, ${xs[1]} and ${xs[2]}.`, a: String(ans) };
  });
  return [...pairs, ...triples].slice(0, COUNT);
}

function lcmProblems(): WorksheetProblem[] {
  const r = rng("lcm");
  const pairs = unique(16, () => {
    const a = r.int(2, 15), b = r.int(2, 15);
    if (a === b) return null;
    const [x, y] = [Math.min(a, b), Math.max(a, b)];
    if (x === 6 && y === 8) return null; // the worked example
    return { q: `Find the LCM of ${x} and ${y}.`, a: String(lcm(x, y)) };
  });
  const words = unique(4, () => {
    const a = r.int(3, 8), b = r.int(4, 12);
    if (a === b) return null;
    return {
      q: `Hot dogs come in packs of ${a} and buns in packs of ${b}. What is the smallest number of hot dogs you can buy so you have exactly the same number of buns?`,
      a: `${lcm(a, b)} (${packs(lcm(a, b) / a)} of hot dogs, ${packs(lcm(a, b) / b)} of buns)`,
    };
  });
  return [...pairs, ...words].slice(0, COUNT);
}

function primeFactorProblems(): WorksheetProblem[] {
  const r = rng("prime-factorization");
  return unique(COUNT, () => {
    let n = r.int(12, 240);
    while (isPrime(n)) n = r.int(12, 240);
    return { q: `Write the prime factorization of ${n}.`, a: primeFactorization(n) };
  });
}

function ratioProblems(): WorksheetProblem[] {
  const r = rng("grade-6-ratios");
  const things = ["red marbles to blue marbles", "boys to girls", "cups of flour to cups of sugar", "dogs to cats", "wins to losses"] as const;
  const simplest = unique(6, () => {
    const g = r.int(2, 9), a = r.int(1, 7), b = r.int(2, 9);
    if (gcd(a, b) !== 1 || a === b) return null;
    return { q: `Write the ratio ${a * g}:${b * g} in simplest form.`, a: `${a}:${b}` };
  });
  const missing = unique(6, () => {
    const a = r.int(1, 9), b = r.int(2, 9), k = r.int(2, 8);
    if (gcd(a, b) !== 1 || a === b) return null;
    return { q: `Find the missing number: ${a}:${b} = ?:${b * k}`, a: String(a * k) };
  });
  const rates = unique(5, () => {
    const n = r.int(2, 8), each = r.int(2, 12);
    return { q: `${n} notebooks cost $${n * each}. What is the cost of 1 notebook (the unit rate)?`, a: `$${each}` };
  });
  const words = unique(3, () => {
    const a = r.int(1, 5), b = r.int(2, 7), k = r.int(2, 6);
    if (gcd(a, b) !== 1 || a === b) return null;
    const label = r.pick(things);
    return { q: `The ratio of ${label} is ${a}:${b}. If there are ${b * k} of the second kind, how many of the first kind are there?`, a: String(a * k) };
  });
  return [...simplest, ...missing, ...rates, ...words].slice(0, COUNT);
}

function fractionDecimalProblems(): WorksheetProblem[] {
  const r = rng("grade-6-fractions-decimals");
  const dens = [2, 4, 5, 8, 10, 20, 25] as const;
  const toDec = unique(5, () => {
    const d = r.pick(dens), n = r.int(1, d - 1);
    if (gcd(n, d) !== 1) return null;
    return { q: `Write ${n}/${d} as a decimal.`, a: String(n / d) };
  });
  const toFrac = unique(4, () => {
    const h = r.int(1, 99);
    if (h % 10 === 0) return null;
    return { q: `Write 0.${String(h).padStart(2, "0")} as a fraction in simplest form.`, a: frac(h, 100) };
  });
  const add = unique(4, () => {
    const b = r.int(2, 8), d = r.int(2, 8);
    if (b === d) return null;
    const a = r.int(1, b - 1), c = r.int(1, d - 1);
    return { q: `${a}/${b} + ${c}/${d} = ?`, a: fracWithMixed(a * d + c * b, b * d) };
  });
  const mul = unique(4, () => {
    const b = r.int(2, 9), d = r.int(2, 9), a = r.int(1, b - 1), c = r.int(1, d - 1);
    return { q: `${a}/${b} × ${c}/${d} = ?`, a: frac(a * c, b * d) };
  });
  const div = unique(3, () => {
    const b = r.int(2, 9), d = r.int(2, 9), a = r.int(1, b - 1), c = r.int(1, d - 1);
    return { q: `${a}/${b} ÷ ${c}/${d} = ?`, a: fracWithMixed(a * d, b * c) };
  });
  return [...toDec, ...toFrac, ...add, ...mul, ...div].slice(0, COUNT);
}

function multiplicationProblems(): WorksheetProblem[] {
  const r = rng("grade-3-multiplication");
  const facts = unique(15, () => {
    const a = r.int(2, 10), b = r.int(2, 10);
    return { q: `${a} × ${b} = ?`, a: String(a * b) };
  });
  const items = [["bags", "apples"], ["boxes", "crayons"], ["rows", "chairs"], ["packs", "stickers"], ["plates", "cookies"]] as const;
  const words = unique(5, () => {
    const [group, thing] = r.pick(items);
    const a = r.int(2, 9), b = r.int(2, 10);
    return { q: `There are ${a} ${group} with ${b} ${thing} in each. How many ${thing} are there in all?`, a: `${a * b} ${thing}` };
  });
  return [...facts, ...words].slice(0, COUNT);
}

function grade3FractionProblems(): WorksheetProblem[] {
  const r = rng("grade-3-fractions");
  const dens = [2, 3, 4, 6, 8] as const;
  const shaded = unique(6, () => {
    const d = r.pick(dens), n = r.int(1, d - 1);
    return { q: `A pizza is cut into ${d} equal slices. You eat ${n}. What fraction of the pizza did you eat?`, a: `${n}/${d}` };
  });
  const sameDen = unique(5, () => {
    const d = r.pick(dens), a = r.int(1, d), b = r.int(1, d);
    if (a === b) return null;
    return { q: `Which is greater: ${a}/${d} or ${b}/${d}?`, a: `${Math.max(a, b)}/${d}` };
  });
  const sameNum = unique(5, () => {
    const n = r.int(1, 3), d1 = r.pick(dens), d2 = r.pick(dens);
    if (d1 === d2 || n >= Math.min(d1, d2)) return null;
    return { q: `Which is greater: ${n}/${d1} or ${n}/${d2}?`, a: `${n}/${Math.min(d1, d2)}` };
  });
  const whole = unique(4, () => {
    const d = r.pick(dens);
    return { q: `How many ${d === 2 ? "halves" : d === 3 ? "thirds" : d === 4 ? "fourths" : d === 6 ? "sixths" : "eighths"} make one whole?`, a: String(d) };
  });
  return [...shaded, ...sameDen, ...sameNum, ...whole].slice(0, COUNT);
}

/** Whole numbers with a true minus sign: -7 -> "−7". */
const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));

/** Two numbers that share exactly the factor g (a < b). */
function sharedPair(r: ReturnType<typeof rng>, gLo = 2, gHi = 12, mHi = 9) {
  const g = r.int(gLo, gHi), m = r.int(2, mHi), n = r.int(2, mHi);
  if (m === n || gcd(m, n) !== 1) return null;
  return { a: g * Math.min(m, n), b: g * Math.max(m, n), g };
}

function gcfWordProblems(): WorksheetProblem[] {
  const r = rng("gcf-word-problems");
  type P = { a: number; b: number; g: number };
  const templates: ((p: P) => WorksheetProblem)[] = [
    ({ a, b, g }) => ({
      q: `A teacher has ${a} pencils and ${b} erasers to pack into identical kits, with nothing left over. What is the greatest number of kits the teacher can make?`,
      a: `${g} kits (${a / g} pencils and ${b / g} erasers in each)`,
    }),
    ({ a, b, g }) => ({
      q: `A florist has ${a} roses and ${b} tulips. What is the greatest number of identical bouquets the florist can make using every flower?`,
      a: `${g} bouquets (${a / g} roses and ${b / g} tulips in each)`,
    }),
    ({ a, b, g }) => ({
      q: `Two ribbons are ${a} cm and ${b} cm long. You cut both into pieces that are all the same length, with nothing left over. What is the longest each piece can be?`,
      a: `${g} cm`,
    }),
    ({ a, b, g }) => ({
      q: `A rectangular floor is ${a} feet by ${b} feet. What is the largest square tile, with sides a whole number of feet, that covers it exactly with no cutting?`,
      a: `${g} feet by ${g} feet`,
    }),
    ({ a, b, g }) => ({
      q: `A club has ${a} girls and ${b} boys. They split into teams that each have the same number of girls and the same number of boys, with everyone on a team. What is the greatest number of teams?`,
      a: `${g} teams (${a / g} girls and ${b / g} boys on each)`,
    }),
  ];
  let i = 0;
  return unique(COUNT, () => {
    const p = sharedPair(r);
    return p ? templates[i++ % templates.length](p) : null;
  });
}

function gcfAndLcmProblems(): WorksheetProblem[] {
  const r = rng("gcf-and-lcm");
  const pairs = unique(14, () => {
    const a = r.int(4, 30), b = r.int(4, 30);
    if (a === b || gcd(a, b) === 1) return null;
    const [x, y] = [Math.min(a, b), Math.max(a, b)];
    if (x === 12 && y === 18) return null; // the worked example
    return { q: `Find the GCF and LCM of ${x} and ${y}.`, a: `GCF = ${gcd(x, y)}, LCM = ${lcm(x, y)}` };
  });
  let i = 0;
  const words = unique(6, () => {
    const kind = i++ % 3;
    if (kind === 2) {
      const p = sharedPair(r, 2, 8);
      if (!p) return null;
      return { q: `You have ${p.a} apples and ${p.b} oranges to put into identical bags, using all the fruit. What is the greatest number of bags you can fill?`, a: `${p.g} bags (GCF)` };
    }
    const a = r.int(4, 15), b = r.int(4, 15);
    if (a === b || a % b === 0 || b % a === 0) return null;
    return kind === 0
      ? { q: `Bus A leaves every ${a} minutes and Bus B leaves every ${b} minutes. They just left together. In how many minutes will they next leave together?`, a: `${lcm(a, b)} minutes (LCM)` }
      : { q: `One light blinks every ${a} seconds and another blinks every ${b} seconds. They just blinked together. In how many seconds will they next blink together?`, a: `${lcm(a, b)} seconds (LCM)` };
  });
  return [...pairs, ...words].slice(0, COUNT);
}

function gcfDistributiveProblems(): WorksheetProblem[] {
  const r = rng("gcf-distributive-property");
  const make = () => {
    const g = r.int(2, 12), m = r.int(1, 12), n = r.int(1, 12);
    if (m === n || gcd(m, n) !== 1 || g * m > 100 || g * n > 100) return null;
    return { g, m, n, a: g * m, b: g * n };
  };
  const numbers = unique(12, () => {
    const t = make();
    if (!t || (t.a === 36 && t.b === 8)) return null; // the worked example
    return { q: `Use the GCF to rewrite ${t.a} + ${t.b} as a product.`, a: `${t.g}(${t.m} + ${t.n})` };
  });
  const algebra = unique(8, () => {
    const t = make();
    if (!t) return null;
    return { q: `Factor out the GCF: ${t.a}x + ${t.b}`, a: `${t.g}(${t.m === 1 ? "" : t.m}x + ${t.n})` };
  });
  return [...numbers, ...algebra].slice(0, COUNT);
}

function percentProblems(): WorksheetProblem[] {
  const r = rng("grade-6-percents");
  const P = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80] as const;
  const of = unique(7, () => {
    const p = r.pick(P), n = 20 * r.int(1, 15);
    return { q: `What is ${p}% of ${n}?`, a: String((p * n) / 100) };
  });
  const toFrac = unique(3, () => {
    const p = r.pick(P);
    return { q: `Write ${p}% as a fraction in simplest form.`, a: frac(p, 100) };
  });
  const toDec = unique(3, () => {
    const p = r.pick(P);
    return { q: `Write ${p}% as a decimal.`, a: String(p / 100) };
  });
  const whole = unique(4, () => {
    const p = r.pick(P), n = 20 * r.int(1, 10);
    return { q: `${(p * n) / 100} is ${p}% of what number?`, a: String(n) };
  });
  const items = ["jacket", "backpack", "bike", "video game", "pair of shoes"] as const;
  const sale = unique(3, () => {
    const p = r.pick(P), n = 20 * r.int(1, 10);
    return { q: `A ${r.pick(items)} costs $${n}. It is ${p}% off. How many dollars do you save?`, a: `$${(p * n) / 100}` };
  });
  return [...of, ...toFrac, ...toDec, ...whole, ...sale].slice(0, COUNT);
}

function orderOfOperationsProblems(): WorksheetProblem[] {
  const r = rng("grade-6-order-of-operations");
  const powers = unique(4, () => {
    const b = r.int(2, 9), e = r.int(2, 4);
    if (b ** e > 1000) return null;
    return { q: `Evaluate ${b}${sup(e)}.`, a: String(b ** e) };
  });
  const divisorsOfSquare = (s: number) => {
    const out: number[] = [];
    for (let c = 2; c <= 20; c++) if ((s * s) % c === 0) out.push(c);
    return out;
  };
  const templates: (() => [string, number] | null)[] = [
    () => { const a = r.int(1, 20), b = r.int(2, 9), c = r.int(2, 9); return [`${a} + ${b} × ${c}`, a + b * c]; },
    () => { const a = r.int(1, 9), b = r.int(1, 9), c = r.int(2, 9); return [`(${a} + ${b}) × ${c}`, (a + b) * c]; },
    () => { const a = r.int(2, 9), b = r.int(2, 9), c = r.int(1, 30); return a * b > c ? [`${a} × ${b} − ${c}`, a * b - c] : null; },
    () => { const a = r.int(1, 20), b = r.int(2, 9); return [`${a} + ${b}${sup(2)}`, a + b * b]; },
    () => { const s = r.int(3, 12), a = r.int(1, s - 1), c = r.pick(divisorsOfSquare(s)); return [`(${a} + ${s - a})${sup(2)} ÷ ${c}`, (s * s) / c]; },
    () => { const a = r.int(2, 6), b = r.int(5, 15), c = r.int(1, 4), d = r.int(1, 20); return b > c ? [`${a} × (${b} − ${c}) + ${d}`, a * (b - c) + d] : null; },
    () => { const a = r.int(4, 12), b = r.int(2, 6), c = r.int(2, 6); return a * a > b * c ? [`${a}${sup(2)} − ${b} × ${c}`, a * a - b * c] : null; },
    () => { const b = r.int(2, 9), k = r.int(2, 9), c = r.int(2, 9), d = r.int(2, 9); return [`${b * k} ÷ ${b} + ${c} × ${d}`, k + c * d]; },
  ];
  let i = 0;
  const exprs = unique(16, () => {
    const t = templates[i++ % templates.length]();
    if (!t || t[0] === `4 + 2 × 3${sup(2)}`) return null;
    return { q: `Evaluate: ${t[0]}`, a: String(t[1]) };
  });
  return [...powers, ...exprs].slice(0, COUNT);
}

function oneStepEquationProblems(): WorksheetProblem[] {
  const r = rng("grade-6-one-step-equations");
  const vars = ["x", "y", "n", "m"] as const;
  const templates: (() => WorksheetProblem)[] = [
    () => { const v = r.pick(vars), s = r.int(1, 50), a = r.int(2, 40); return { q: `Solve: ${v} + ${a} = ${s + a}`, a: `${v} = ${s}` }; },
    () => { const v = r.pick(vars), s = r.int(1, 50), a = r.int(2, 40); return { q: `Solve: ${v} − ${a} = ${s}`, a: `${v} = ${s + a}` }; },
    () => { const v = r.pick(vars), s = r.int(2, 12), a = r.int(2, 12); return { q: `Solve: ${a}${v} = ${a * s}`, a: `${v} = ${s}` }; },
    () => { const v = r.pick(vars), b = r.int(2, 12), a = r.int(2, 9); return { q: `Solve: ${v} ÷ ${a} = ${b}`, a: `${v} = ${a * b}` }; },
  ];
  let i = 0;
  return unique(COUNT, () => {
    const p = templates[i++ % templates.length]();
    return p.q === "Solve: x + 9 = 23" ? null : p;
  });
}

function integerProblems(): WorksheetProblem[] {
  const r = rng("grade-6-integers");
  const nonzero = (lo: number, hi: number) => { let n = 0; while (n === 0) n = r.int(lo, hi); return n; };
  const abs = unique(5, () => {
    const n = nonzero(-30, 30);
    return { q: `What is |${signed(n)}|?`, a: String(Math.abs(n)) };
  });
  const opposite = unique(3, () => {
    const n = nonzero(-25, 25);
    return { q: `What is the opposite of ${signed(n)}?`, a: signed(-n) };
  });
  const greater = unique(6, () => {
    const a = r.int(-20, 20), b = r.int(-20, 20);
    if (a === b || (a >= 0 && b >= 0)) return null;
    return { q: `Which is greater: ${signed(a)} or ${signed(b)}?`, a: signed(Math.max(a, b)) };
  });
  const colder = unique(2, () => {
    const a = r.int(-15, 5), b = r.int(-15, 5);
    if (a === b) return null;
    return { q: `Which temperature is colder: ${signed(a)}°F or ${signed(b)}°F?`, a: `${signed(Math.min(a, b))}°F` };
  });
  const order = unique(4, () => {
    const xs = [r.int(-15, 15), r.int(-15, 15), r.int(-15, 15), r.int(-15, 15)];
    const sorted = [...xs].sort((x, y) => x - y);
    if (new Set(xs).size < 4 || xs.every((x, j) => x === sorted[j]) || xs.every((x) => x >= 0)) return null;
    return { q: `Put in order from least to greatest: ${xs.map(signed).join(", ")}`, a: sorted.map(signed).join(", ") };
  });
  return [...abs, ...opposite, ...greater, ...colder, ...order].slice(0, COUNT);
}

function divisionProblems(): WorksheetProblem[] {
  const r = rng("grade-3-division");
  const facts = unique(15, () => {
    const a = r.int(2, 10), b = r.int(2, 10);
    return { q: `${a * b} ÷ ${a} = ?`, a: String(b) };
  });
  const items = [["cookies", "friends", "friend"], ["stickers", "kids", "kid"], ["marbles", "bags", "bag"], ["crayons", "boxes", "box"], ["apples", "baskets", "basket"]] as const;
  const words = unique(5, () => {
    const [thing, groups, one] = r.pick(items);
    const a = r.int(2, 9), b = r.int(2, 10);
    return { q: `${a * b} ${thing} are shared equally among ${a} ${groups}. How many ${thing} does each ${one} get?`, a: `${b} ${thing}` };
  });
  return [...facts, ...words].slice(0, COUNT);
}

function areaPerimeterProblems(): WorksheetProblem[] {
  const r = rng("grade-3-area-perimeter");
  const area = unique(7, () => {
    const l = r.int(3, 12), w = r.int(2, 9);
    if (l <= w) return null;
    return { q: `A rectangle is ${l} units long and ${w} units wide. What is its area?`, a: `${l * w} square units` };
  });
  const perimeter = unique(7, () => {
    const l = r.int(3, 15), w = r.int(2, 10);
    if (l <= w) return null;
    return { q: `A rectangle is ${l} units long and ${w} units wide. What is its perimeter?`, a: `${2 * (l + w)} units` };
  });
  const missing = unique(3, () => {
    const l = r.int(3, 10), w = r.int(2, 9);
    if (l <= w) return null;
    return { q: `A rectangle has an area of ${l * w} square units. It is ${l} units long. How wide is it?`, a: `${w} units` };
  });
  let i = 0;
  const squares = unique(3, () => {
    const s = r.int(2, 10);
    return i++ % 2 === 0
      ? { q: `A square has sides ${s} units long. What is its perimeter?`, a: `${4 * s} units` }
      : { q: `A square has sides ${s} units long. What is its area?`, a: `${s * s} square units` };
  });
  return [...area, ...perimeter, ...missing, ...squares].slice(0, COUNT);
}

/** Round half up (to the nearest ten or hundred), the way grade 3 teaches it. */
export const roundTo = (n: number, place: number) => Math.floor(n / place + 0.5) * place;

function roundingProblems(): WorksheetProblem[] {
  const r = rng("grade-3-rounding");
  const tens = unique(8, () => {
    const n = r.int(11, 999);
    if (n % 10 === 0 || n === 347) return null; // 347 is the worked example
    return { q: `Round ${n} to the nearest ten.`, a: String(roundTo(n, 10)) };
  });
  const hundreds = unique(8, () => {
    const n = r.int(101, 999);
    if (n % 100 === 0 || n === 347) return null;
    return { q: `Round ${n} to the nearest hundred.`, a: String(roundTo(n, 100)) };
  });
  const places = ["a school", "a movie theater", "a stadium section", "a library"] as const;
  let i = 0;
  const words = unique(4, () => {
    const n = r.int(120, 980);
    if (n % 10 === 0) return null;
    const [unit, place] = i++ % 2 === 0 ? ["ten", 10] as const : ["hundred", 100] as const;
    return { q: `There are ${n} people at ${r.pick(places)}. Round that number to the nearest ${unit}.`, a: String(roundTo(n, place)) };
  });
  return [...tens, ...hundreds, ...words].slice(0, COUNT);
}

function addSubtractProblems(): WorksheetProblem[] {
  const r = rng("grade-3-addition-subtraction");
  const add = unique(8, () => {
    const a = r.int(100, 799), b = r.int(100, 899);
    if (a + b > 1000) return null;
    return { q: `${a} + ${b} = ?`, a: String(a + b) };
  });
  const sub = unique(8, () => {
    const a = r.int(200, 999), b = r.int(100, 899);
    if (b >= a || (a === 503 && b === 268)) return null; // the worked example
    return { q: `${a} − ${b} = ?`, a: String(a - b) };
  });
  let i = 0;
  const words = unique(4, () => {
    const a = r.int(150, 800), b = r.int(100, 400);
    if (i++ % 2 === 0) {
      return a + b > 1000 ? null : { q: `A library has ${a} books. It gets ${b} more. How many books does it have now?`, a: `${a + b} books` };
    }
    return b >= a ? null : { q: `There were ${a} people at a game. ${b} went home early. How many stayed?`, a: `${a - b} people` };
  });
  return [...add, ...sub, ...words].slice(0, COUNT);
}

// -- The worksheets ------------------------------------------------------------

const ALL_WORKSHEETS: Worksheet[] = [
  {
    slug: "gcf",
    group: "factors",
    updated: "2026-12-17",
    title: "GCF Worksheet with Answers (Free, Printable) | BasicsTutor",
    h1: "Greatest Common Factor (GCF) Worksheet",
    description: "Free printable GCF worksheet: 20 greatest common factor problems with an answer key, a worked example and a simple method. Grades 5-7.",
    grade: "Grades 5-7",
    shortAnswer: "The greatest common factor (GCF) of two numbers is the biggest number that divides both of them with nothing left over. For 12 and 18 it is 6, because 6 goes into both and nothing bigger does.",
    steps: [
      "Write each number as a product of primes (a factor tree helps).",
      "Circle the primes the numbers share, as many times as they share them.",
      "Multiply the circled primes. That product is the GCF. If they share no primes, the GCF is 1.",
    ],
    example: { q: "Find the GCF of 24 and 36.", work: ["24 = 2 × 2 × 2 × 3", "36 = 2 × 2 × 3 × 3", "Shared: 2, 2 and 3", "2 × 2 × 3 = 12"], a: "12" },
    lessons: [PRIMES_LESSON],
    problems: gcfProblems(),
  },
  {
    slug: "lcm",
    group: "factors",
    updated: "2026-12-17",
    title: "LCM Worksheet with Answers (Free, Printable) | BasicsTutor",
    h1: "Least Common Multiple (LCM) Worksheet",
    description: "Free printable LCM worksheet: 20 least common multiple problems, including word problems, with an answer key and a worked example. Grades 5-7.",
    grade: "Grades 5-7",
    shortAnswer: "The least common multiple (LCM) of two numbers is the smallest number both of them divide into evenly. For 4 and 6 it is 12, the first number that shows up in both times tables.",
    steps: [
      "List a few multiples of the bigger number.",
      "Pick the first one the smaller number also divides into. That is the LCM.",
      "Shortcut: LCM = (first number × second number) ÷ GCF.",
    ],
    example: { q: "Find the LCM of 6 and 8.", work: ["Multiples of 8: 8, 16, 24, 32", "Is 8 divisible by 6? No. 16? No. 24? Yes.", "Check: 6 × 8 ÷ GCF(6, 8) = 48 ÷ 2 = 24"], a: "24" },
    lessons: [PRIMES_LESSON],
    problems: lcmProblems(),
  },
  {
    slug: "prime-factorization",
    group: "factors",
    updated: "2026-12-17",
    title: "Prime Factorization Worksheet with Answers | BasicsTutor",
    h1: "Prime Factorization Worksheet",
    description: "Free printable prime factorization worksheet: write 20 numbers as products of primes, with exponents, a factor-tree method and an answer key.",
    grade: "Grades 5-7",
    shortAnswer: "Prime factorization writes a number as a product of prime numbers only. Every whole number above 1 has exactly one prime factorization, for example 60 = 2² × 3 × 5.",
    steps: [
      "Divide by the smallest prime that goes in (2, then 3, then 5, and so on).",
      "Keep dividing the result the same way until you reach 1.",
      "Write the primes you used, grouping repeats with exponents: 2 × 2 × 3 = 2² × 3.",
    ],
    example: { q: "Write the prime factorization of 90.", work: ["90 ÷ 2 = 45", "45 ÷ 3 = 15", "15 ÷ 3 = 5", "5 ÷ 5 = 1", "Primes used: 2, 3, 3, 5"], a: "2 × 3² × 5" },
    lessons: [PRIMES_LESSON],
    problems: primeFactorProblems(),
  },
  {
    slug: "grade-6-ratios",
    group: "grade-6",
    updated: "2026-12-17",
    title: "Grade 6 Ratios Worksheet with Answers | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Ratios and Unit Rates",
    description: "Free printable grade 6 math worksheet on ratios: simplest form, equivalent ratios, unit rates and word problems. 20 problems with an answer key.",
    grade: "Grade 6",
    shortAnswer: "A ratio compares two amounts, like 3 red marbles for every 2 blue ones (3:2). Equivalent ratios scale both parts by the same number, and a unit rate is the amount for exactly 1.",
    steps: [
      "To simplify a ratio, divide both parts by their GCF.",
      "To find a missing number in equal ratios, find what one part was multiplied by and multiply the other part by the same number.",
      "To find a unit rate, divide the total by the number of units.",
    ],
    example: { q: "Find the missing number: 3:4 = ?:20", work: ["4 was multiplied by 5 to make 20", "So multiply 3 by 5 too"], a: "15" },
    lessons: [],
    problems: ratioProblems(),
  },
  {
    slug: "grade-6-fractions-decimals",
    group: "grade-6",
    updated: "2026-12-17",
    title: "Grade 6 Fractions and Decimals Worksheet | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Fractions and Decimals",
    description: "Free printable grade 6 math worksheet: convert fractions and decimals, add, multiply and divide fractions. 20 problems with an answer key.",
    grade: "Grade 6",
    shortAnswer: "A fraction and a decimal are two ways to write the same part of a whole: 3/4 = 0.75. To add fractions, make the bottoms match; to multiply, multiply straight across; to divide, flip the second fraction and multiply.",
    steps: [
      "Fraction to decimal: divide the top by the bottom.",
      "Decimal to fraction: write it over 10, 100 or 1000, then simplify.",
      "Adding: use a common denominator. Multiplying: top × top, bottom × bottom. Dividing: multiply by the reciprocal. Always simplify.",
    ],
    example: { q: "2/3 ÷ 4/5 = ?", work: ["Flip 4/5 to 5/4", "2/3 × 5/4 = 10/12", "Simplify by 2"], a: "5/6" },
    lessons: [],
    problems: fractionDecimalProblems(),
  },
  {
    slug: "grade-3-multiplication",
    group: "grade-3",
    updated: "2026-12-17",
    title: "Grade 3 Multiplication Worksheet with Answers | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Multiplication",
    description: "Free printable grade 3 multiplication worksheet: times-table facts to 10 × 10 plus word problems about equal groups. 20 problems with an answer key.",
    grade: "Grade 3",
    shortAnswer: "Multiplication is a fast way to add equal groups. 4 × 3 means 4 groups of 3, which is 3 + 3 + 3 + 3 = 12.",
    steps: [
      "Read the first number as how many groups and the second as how many in each group.",
      "Skip count: for 4 × 3, count by 3s four times: 3, 6, 9, 12.",
      "Order doesn't matter: 4 × 3 is the same as 3 × 4. Pick the one that's easier to count.",
    ],
    example: { q: "There are 5 bags with 4 apples in each. How many apples are there?", work: ["5 groups of 4", "Count by 4s: 4, 8, 12, 16, 20"], a: "20 apples" },
    lessons: [],
    problems: multiplicationProblems(),
  },
  {
    slug: "grade-3-fractions",
    group: "grade-3",
    updated: "2026-12-17",
    title: "Grade 3 Fractions Worksheet with Answers | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Fractions",
    description: "Free printable grade 3 fractions worksheet: name fractions, compare fractions and find how many parts make a whole. 20 problems with an answer key.",
    grade: "Grade 3",
    shortAnswer: "A fraction names part of a whole that is cut into equal pieces. The bottom number says how many equal pieces the whole has; the top number says how many of them you have.",
    steps: [
      "Count the equal parts in the whole. That's the bottom number.",
      "Count the parts you have. That's the top number.",
      "Same bottom number: the bigger top is bigger. Same top number: the smaller bottom is bigger, because the pieces are bigger.",
    ],
    example: { q: "Which is greater: 1/3 or 1/6?", work: ["Both have 1 piece", "Thirds are bigger pieces than sixths"], a: "1/3" },
    lessons: [],
    problems: grade3FractionProblems(),
  },
  {
    slug: "gcf-word-problems",
    group: "factors",
    updated: "2026-12-17",
    title: "GCF Word Problems Worksheet with Answers | BasicsTutor",
    h1: "GCF Word Problems Worksheet",
    description: "Free printable GCF word problems worksheet: 20 real-life greatest common factor problems (kits, bouquets, ribbons, tiles) with an answer key PDF.",
    grade: "Grades 5-7",
    shortAnswer: "A GCF word problem asks for the biggest equal group you can make from two amounts with nothing left over. Words like \"greatest number of identical groups\", \"longest equal pieces\" or \"largest square tile\" tell you to find the greatest common factor.",
    steps: [
      "Find the two amounts that must be split evenly.",
      "Find their GCF: the biggest number that divides both with nothing left over.",
      "Answer in the words of the question. If it asks what goes in each group, divide each amount by the GCF.",
    ],
    example: {
      q: "A baker has 24 muffins and 36 cookies. What is the greatest number of identical boxes the baker can fill using every treat?",
      work: ["24 = 2 × 2 × 2 × 3", "36 = 2 × 2 × 3 × 3", "GCF = 2 × 2 × 3 = 12", "Each box: 24 ÷ 12 = 2 muffins and 36 ÷ 12 = 3 cookies"],
      a: "12 boxes (2 muffins and 3 cookies in each)",
    },
    lessons: [PRIMES_LESSON],
    problems: gcfWordProblems(),
  },
  {
    slug: "gcf-and-lcm",
    group: "factors",
    updated: "2026-12-17",
    title: "GCF and LCM Worksheet with Answers (PDF) | BasicsTutor",
    h1: "GCF and LCM Worksheet",
    description: "Free printable GCF and LCM worksheet: find both for 14 number pairs, then decide GCF or LCM in 6 word problems. Answer key included, print or save as PDF.",
    grade: "Grades 5-7",
    shortAnswer: "The GCF is the biggest number that divides two numbers; the LCM is the smallest number both divide into. Use the GCF to split things into equal groups, and the LCM to find when repeating things line up again.",
    steps: [
      "Write each number as a product of primes.",
      "GCF: multiply the primes they share. LCM: multiply every prime, each as many times as it appears in either number.",
      "Check: GCF × LCM always equals the two numbers multiplied together.",
    ],
    example: {
      q: "Find the GCF and LCM of 12 and 18.",
      work: ["12 = 2 × 2 × 3", "18 = 2 × 3 × 3", "GCF = 2 × 3 = 6", "LCM = 2 × 2 × 3 × 3 = 36", "Check: 6 × 36 = 216 = 12 × 18"],
      a: "GCF = 6, LCM = 36",
    },
    lessons: [PRIMES_LESSON],
    problems: gcfAndLcmProblems(),
  },
  {
    slug: "gcf-distributive-property",
    group: "factors",
    updated: "2026-12-17",
    title: "GCF and Distributive Property Worksheet | BasicsTutor",
    h1: "Grade 6 Worksheet: GCF and the Distributive Property",
    description: "Free printable grade 6 worksheet: use the GCF to rewrite sums like 36 + 8 as 4(9 + 2), and factor expressions like 12x + 18. 20 problems, answer key.",
    grade: "Grade 6",
    shortAnswer: "The distributive property says 4(9 + 2) = 4 × 9 + 4 × 2. Run it backwards with the GCF to rewrite a sum as a product: 36 + 8 = 4(9 + 2), because 4 is the biggest number that divides both 36 and 8.",
    steps: [
      "Find the GCF of the two numbers (for 12x + 18, use 12 and 18).",
      "Divide each part by the GCF.",
      "Write the GCF outside the parentheses and the two results inside, joined by +. Nothing inside should share a factor any more.",
    ],
    example: {
      q: "Use the GCF to rewrite 36 + 8 as a product.",
      work: ["GCF of 36 and 8 is 4", "36 ÷ 4 = 9 and 8 ÷ 4 = 2", "Check: 4 × 9 + 4 × 2 = 36 + 8"],
      a: "4(9 + 2)",
    },
    lessons: [PRIMES_LESSON],
    problems: gcfDistributiveProblems(),
  },
  {
    slug: "grade-6-percents",
    group: "grade-6",
    updated: "2026-12-17",
    title: "Grade 6 Percents Worksheet with Answers | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Percents",
    description: "Free printable grade 6 percent worksheet: percent of a number, percents as fractions and decimals, finding the whole and sale discounts. Answer key PDF.",
    grade: "Grade 6",
    shortAnswer: "Percent means \"out of 100\", so 30% is 30/100 = 0.3. To find a percent of a number, multiply the number by the percent written as a decimal: 30% of 80 = 0.3 × 80 = 24.",
    steps: [
      "Write the percent as a fraction over 100 or as a decimal (move the decimal point two places left).",
      "Percent of a number: multiply. 25% of 60 = 0.25 × 60 = 15.",
      "Finding the whole: if 15 is 25% of a number, divide: 15 ÷ 0.25 = 60.",
    ],
    example: { q: "What is 30% of 80?", work: ["30% = 30/100 = 0.3", "0.3 × 80 = 24"], a: "24" },
    lessons: [],
    problems: percentProblems(),
  },
  {
    slug: "grade-6-order-of-operations",
    group: "grade-6",
    updated: "2026-12-17",
    title: "Grade 6 Exponents and Order of Operations | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Exponents and Order of Operations",
    description: "Free printable grade 6 worksheet: evaluate exponents and expressions with parentheses, exponents, ×, ÷, + and −. 20 problems with an answer key.",
    grade: "Grade 6",
    shortAnswer: "An exponent says how many times to multiply a number by itself: 3² = 3 × 3 = 9. In an expression, work in this order: parentheses, then exponents, then multiply and divide from left to right, then add and subtract from left to right.",
    steps: [
      "Work out anything inside parentheses first.",
      "Then exponents: 2³ = 2 × 2 × 2 = 8.",
      "Then × and ÷ from left to right, then + and − from left to right.",
    ],
    example: { q: "Evaluate: 4 + 2 × 3²", work: ["Exponent first: 3² = 9", "Then multiply: 2 × 9 = 18", "Then add: 4 + 18 = 22"], a: "22" },
    lessons: [],
    problems: orderOfOperationsProblems(),
  },
  {
    slug: "grade-6-one-step-equations",
    group: "grade-6",
    updated: "2026-12-17",
    title: "Grade 6 One-Step Equations Worksheet | BasicsTutor",
    h1: "Grade 6 Math Worksheet: One-Step Equations",
    description: "Free printable grade 6 one-step equations worksheet: solve 20 equations using addition, subtraction, multiplication and division. Answer key included.",
    grade: "Grade 6",
    shortAnswer: "An equation is a balance: both sides are equal. To solve a one-step equation, undo what was done to the letter by doing the opposite to both sides. Undo + with −, − with +, × with ÷ and ÷ with ×.",
    steps: [
      "Look at what is being done to the letter (added, subtracted, multiplied or divided).",
      "Do the opposite to both sides of the equation.",
      "Check by putting your answer back in: both sides should match.",
    ],
    example: { q: "Solve: x + 9 = 23", work: ["9 is added to x, so subtract 9 from both sides", "x = 23 − 9", "Check: 14 + 9 = 23"], a: "x = 14" },
    lessons: [],
    problems: oneStepEquationProblems(),
  },
  {
    slug: "grade-6-integers",
    group: "grade-6",
    updated: "2026-12-17",
    title: "Grade 6 Integers and Absolute Value Worksheet | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Integers and Absolute Value",
    description: "Free printable grade 6 integers worksheet: absolute value, opposites, comparing and ordering negative numbers, temperatures. 20 problems, answer key.",
    grade: "Grade 6",
    shortAnswer: "Integers are whole numbers and their negatives: …, −2, −1, 0, 1, 2, …. On a number line, numbers to the right are greater, so −2 is greater than −5. Absolute value is the distance from 0, so |−7| = 7.",
    steps: [
      "Picture a number line with 0 in the middle, negatives to the left and positives to the right.",
      "The number farther right is greater. Any positive is greater than any negative.",
      "Absolute value is how far a number is from 0, so it is never negative. The opposite of a number is the same distance from 0 on the other side.",
    ],
    example: { q: "Which is greater: −8 or −3?", work: ["On a number line, −3 is to the right of −8", "−3 is closer to 0 on the negative side"], a: "−3" },
    lessons: [],
    problems: integerProblems(),
  },
  {
    slug: "grade-3-division",
    group: "grade-3",
    updated: "2026-12-17",
    title: "Grade 3 Division Worksheet with Answers | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Division",
    description: "Free printable grade 3 division worksheet: division facts within 100 plus sharing word problems. 20 problems with an answer key, print or save as PDF.",
    grade: "Grade 3",
    shortAnswer: "Division splits a number into equal groups. 12 ÷ 3 asks how many are in each group when 12 is shared into 3 equal groups. The answer is 4, because 3 × 4 = 12.",
    steps: [
      "Read 12 ÷ 3 as \"12 shared into 3 equal groups\".",
      "Think of the times table: what times 3 makes 12? That number is the answer.",
      "Check by multiplying back: answer × the number you divided by = the starting number.",
    ],
    example: { q: "24 stickers are shared equally among 6 kids. How many stickers does each kid get?", work: ["24 ÷ 6 = ?", "6 × 4 = 24"], a: "4 stickers" },
    lessons: [],
    problems: divisionProblems(),
  },
  {
    slug: "grade-3-area-perimeter",
    group: "grade-3",
    updated: "2026-12-17",
    title: "Grade 3 Area and Perimeter Worksheet | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Area and Perimeter",
    description: "Free printable grade 3 area and perimeter worksheet: rectangles, squares and missing sides. 20 problems with an answer key, print or save as PDF.",
    grade: "Grade 3",
    shortAnswer: "Area is how many unit squares cover a shape; for a rectangle it is length × width. Perimeter is the distance all the way around; for a rectangle it is length + width + length + width.",
    steps: [
      "Area: multiply the length by the width. Write the answer in square units.",
      "Perimeter: add all four sides. A rectangle has two lengths and two widths.",
      "Missing side: if you know the area and one side, divide the area by that side.",
    ],
    example: { q: "A rectangle is 6 units long and 4 units wide. What are its area and perimeter?", work: ["Area = 6 × 4 = 24 square units", "Perimeter = 6 + 4 + 6 + 4 = 20 units"], a: "Area 24 square units, perimeter 20 units" },
    lessons: [],
    problems: areaPerimeterProblems(),
  },
  {
    slug: "grade-3-rounding",
    group: "grade-3",
    updated: "2026-12-17",
    title: "Grade 3 Rounding Worksheet with Answers | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Rounding to the Nearest 10 and 100",
    description: "Free printable grade 3 rounding worksheet: round numbers to the nearest ten and the nearest hundred, with word problems. 20 problems, answer key.",
    grade: "Grade 3",
    shortAnswer: "Rounding finds the nearest \"friendly\" number. To round to the nearest ten, look at the ones digit: 0 to 4 rounds down, 5 to 9 rounds up. So 347 rounds to 350, and to the nearest hundred it rounds to 300.",
    steps: [
      "Find the place you are rounding to (tens or hundreds).",
      "Look at the digit just to its right.",
      "If that digit is 5 or more, round up. If it is 4 or less, round down. Change the digits after it to zeros.",
    ],
    example: { q: "Round 347 to the nearest ten and to the nearest hundred.", work: ["Nearest ten: the ones digit is 7, so round up to 350", "Nearest hundred: the tens digit is 4, so round down to 300"], a: "350 and 300" },
    lessons: [],
    problems: roundingProblems(),
  },
  {
    slug: "grade-3-addition-subtraction",
    group: "grade-3",
    updated: "2026-12-17",
    title: "Grade 3 Addition and Subtraction to 1,000 | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Adding and Subtracting to 1,000",
    description: "Free printable grade 3 worksheet: add and subtract three-digit numbers within 1,000, with regrouping and word problems. 20 problems, answer key.",
    grade: "Grade 3",
    shortAnswer: "To add or subtract big numbers, line them up by place value and work from the ones to the hundreds. When a column is 10 or more, carry 1 to the next place. When you can't take away, borrow 1 from the next place.",
    steps: [
      "Line the numbers up: ones under ones, tens under tens, hundreds under hundreds.",
      "Start with the ones column and move left.",
      "Adding: if a column makes 10 or more, carry the 1. Subtracting: if the top digit is smaller, borrow 1 from the next place (it becomes 10 more).",
    ],
    example: { q: "503 − 268 = ?", work: ["Ones: 3 is less than 8, and the tens is 0, so borrow from the hundreds: 503 = 4 hundreds, 9 tens, 13 ones", "13 − 8 = 5, 9 − 6 = 3, 4 − 2 = 2"], a: "235" },
    lessons: [],
    problems: addSubtractProblems(),
  },
];

const groupOrder = (w: Worksheet) => WORKSHEET_GROUPS.findIndex((g) => g.id === w.group);
/** Every worksheet, grouped by hub section (stable within a section). */
export const WORKSHEETS: Worksheet[] = ALL_WORKSHEETS.sort((a, b) => groupOrder(a) - groupOrder(b));

/** Worksheets to link from one page: its own section first, then the rest. */
export function relatedWorksheets(w: Worksheet): Worksheet[] {
  const others = WORKSHEETS.filter((o) => o.slug !== w.slug);
  return [...others.filter((o) => o.group === w.group), ...others.filter((o) => o.group !== w.group)];
}

/** Just the topic, for lists already under a grade heading: "Grade 3 Math Worksheet: Division" -> "Division". */
export const worksheetTopic = (w: Worksheet): string =>
  w.h1.replace(/^Grade \d+ (Math )?Worksheet: /, "").replace(/ Worksheet$/, "");

export const WORKSHEET_BY_SLUG: Record<string, Worksheet> = Object.fromEntries(WORKSHEETS.map((w) => [w.slug, w]));

export const WORKSHEETS_HUB = {
  title: "Free Math Worksheets with Answer Keys (PDF) | BasicsTutor",
  h1: "Free printable math worksheets",
  description: "Free printable math worksheets with answer keys, ready to print or save as PDF: grade 3 and grade 6 math, GCF and LCM, prime factorization, word problems.",
  intro: "Every worksheet has a worked example, 20 problems and an answer key on its own page. Print it or save it as a PDF.",
};
