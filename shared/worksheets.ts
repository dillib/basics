/**
 * Printable and playable math worksheets, kindergarten to grade 8
 * (/worksheets/<slug>).
 *
 * Search Console shows real demand for "gcf worksheet" and "grade 6 / grade 3
 * math worksheets", so each worksheet is a stable, server-rendered page: a
 * short explanation, a worked example, problems in sections, pictures and an
 * answer key. The problems come from a seeded generator, so a page shows the
 * same problems on every visit (search engines see stable content) and the
 * server snapshot, the React page and the Markdown copy all match. A reader
 * can still ask for a fresh set (`remake`).
 *
 * This file has grade 3, grade 6 and factors; the other grades and the shared
 * types are in ./worksheets-data. Used by server/seo.ts (snapshot, meta,
 * Markdown, sitemap, llms.txt) and client/src/pages/WorksheetPage.tsx.
 */
import { buildParts, frac, fracWithMixed, gcd, isPrime, lcm, mix, part, primeFactorization, rng, sample, signed, sup, unique, withVersion, type R, type WorksheetInput, type WorksheetPart, type WorksheetProblem } from "./worksheets-data/core";
import { EARLY } from "./worksheets-data/early";
import { GRADES_4_5 } from "./worksheets-data/grades4-5";
import { GRADES_7_8 } from "./worksheets-data/grades7-8";

export { frac, gcd, lcm, primeFactorization };
export type { Art, WorksheetPart, WorksheetProblem } from "./worksheets-data/core";

/** Hub sections, in display order: by grade, then by topic. `label` is the short name for jump links. */
export const WORKSHEET_GROUPS = [
  { id: "kindergarten", label: "K", h2: "Kindergarten math worksheets", intro: "Counting to 20, more and fewer, adding and taking away with pictures, and shapes." },
  { id: "grade-1", label: "1", h2: "Grade 1 math worksheets", intro: "Adding and subtracting to 20, tens and ones, telling time, word problems and counting to 120." },
  { id: "grade-2", label: "2", h2: "Grade 2 math worksheets", intro: "Two-digit adding and subtracting, place value to 1,000, clocks, coins and arrays." },
  { id: "grade-3", label: "3", h2: "Grade 3 math worksheets", intro: "Multiplication, division, fractions, rounding, adding and subtracting to 1,000, and area and perimeter." },
  { id: "grade-4", label: "4", h2: "Grade 4 math worksheets", intro: "Bigger multiplication, long division, equivalent fractions, decimals, factors and angles." },
  { id: "grade-5", label: "5", h2: "Grade 5 math worksheets", intro: "Fractions with different denominators, decimal operations, volume, the coordinate plane and brackets." },
  { id: "grade-6", label: "6", h2: "Grade 6 math worksheets", intro: "Ratios, percents, fractions and decimals, exponents and order of operations, integers and one-step equations." },
  { id: "grade-7", label: "7", h2: "Grade 7 math worksheets", intro: "Negative numbers, two-step equations, percent change, circles, probability and proportions." },
  { id: "grade-8", label: "8", h2: "Grade 8 math worksheets", intro: "Exponents, scientific notation, linear equations, slope, the Pythagorean theorem and systems." },
  { id: "factors", label: "GCF and LCM", h2: "GCF, LCM and factors worksheets", intro: "Greatest common factor, least common multiple and prime factorization, with word problems. Grades 5-7." },
] as const;
export type WorksheetGroup = (typeof WORKSHEET_GROUPS)[number]["id"];

export interface Worksheet extends WorksheetInput {
  parts: WorksheetPart[];
  /** Every problem in order, numbered across the sections. */
  problems: WorksheetProblem[];
}

const packs = (n: number) => `${n} pack${n === 1 ? "" : "s"}`;
const PRIMES_LESSON = { slug: "how-prime-numbers-work", title: "How Prime Numbers Work" };

// -- Problem sets: factors ----------------------------------------------------

function gcfProblems() {
  const r = rng("gcf");
  const pair = (gMax: number, mMax: number) => () => {
    const g = r.int(2, gMax), m = r.int(1, mMax), n = r.int(2, mMax);
    if (m === n || gcd(m, n) !== 1) return null;
    const [a, b] = [g * Math.min(m, n), g * Math.max(m, n)];
    return a === 24 && b === 36 ? null : { q: `Find the GCF of ${a} and ${b}.`, a: String(g), prompt: `${a} and ${b}` }; // 24 and 36 is the worked example
  };
  return [
    part("Find the GCF: smaller numbers", 2, "line", unique(8, pair(6, 5))),
    part("Find the GCF: bigger numbers", 2, "line", unique(8, () => { const p = pair(15, 9)(); return p && Number(p.a) >= 6 && Number(p.q.match(/\d+(?=\.$)/)![0]) >= 40 ? p : null; })),
    part("Find the GCF of three numbers", 2, "line", unique(4, () => {
      const g = r.int(2, 6);
      const xs = [r.int(2, 7), r.int(2, 7), r.int(2, 7)].map((x) => x * g).sort((x, y) => x - y);
      if (new Set(xs).size < 3) return null;
      return { q: `Find the GCF of ${xs[0]}, ${xs[1]} and ${xs[2]}.`, a: String(gcd(gcd(xs[0], xs[1]), xs[2])), prompt: xs.join(", ") };
    })),
  ];
}

function lcmProblems() {
  const r = rng("lcm");
  const two = () => { const a = r.int(4, 15), b = r.int(4, 15); return a === b || a % b === 0 || b % a === 0 ? null : [a, b]; };
  return [
    part("Find the LCM", 2, "line", unique(16, () => {
      const a = r.int(2, 15), b = r.int(2, 15);
      if (a === b) return null;
      const [x, y] = [Math.min(a, b), Math.max(a, b)];
      return x === 6 && y === 8 ? null : { q: `Find the LCM of ${x} and ${y}.`, a: String(lcm(x, y)), prompt: `${x} and ${y}` };
    })),
    part("Word problems", 1, "work", mix(4, [
      () => { const p = two(); if (!p) return null; const [a, b] = p; return { q: `Hot dogs come in packs of ${a} and buns in packs of ${b}. What is the smallest number of hot dogs you can buy so you have exactly the same number of buns?`, a: `${lcm(a, b)} hot dogs (${packs(lcm(a, b) / a)} of hot dogs, ${packs(lcm(a, b) / b)} of buns)` }; },
      () => { const p = two(); return p && { q: `One bus leaves every ${p[0]} minutes and another every ${p[1]} minutes. They leave together now. In how many minutes will they next leave together?`, a: `${lcm(p[0], p[1])} minutes` }; },
      () => { const p = two(); return p && { q: `Rosa swims every ${p[0]} days and Theo swims every ${p[1]} days. They both swim today. In how many days will they next swim on the same day?`, a: `${lcm(p[0], p[1])} days` }; },
      () => { const p = two(); return p && { q: `One stack has blocks ${p[0]} cm tall and another has blocks ${p[1]} cm tall. What is the shortest height at which the two stacks are level?`, a: `${lcm(p[0], p[1])} cm` }; },
    ])),
  ];
}

function primeFactorProblems() {
  const r = rng("prime-factorization");
  const make = (lo: number, hi: number) => () => { const n = r.int(lo, hi); return isPrime(n) || n === 90 ? null : { q: `Write the prime factorization of ${n}.`, a: primeFactorization(n), prompt: `${n} = ?` }; };
  return [
    part("Warm up", 2, "none", unique(8, make(12, 60))),
    part("Bigger numbers", 2, "none", unique(8, make(61, 240))),
    part("Work backwards", 2, "line", unique(4, () => { const n = r.int(24, 200), f = primeFactorization(n); return isPrime(n) || !f.includes("×") || n === 90 ? null : { q: `What number has the prime factorization ${f}?`, a: String(n), prompt: `${f} = ?` }; })),
  ];
}

/** Two numbers that share exactly the factor g (a < b). */
function sharedPair(r: R, gLo = 2, gHi = 12, mHi = 9) {
  const g = r.int(gLo, gHi), m = r.int(2, mHi), n = r.int(2, mHi);
  if (m === n || gcd(m, n) !== 1) return null;
  return { a: g * Math.min(m, n), b: g * Math.max(m, n), g };
}

function gcfWordProblems() {
  const r = rng("gcf-word-problems");
  const t = (make: (a: number, b: number, g: number) => WorksheetProblem) => () => { const p = sharedPair(r); return p && make(p.a, p.b, p.g); };
  return [part("Sharing and cutting", 1, "work", mix(10, [
    t((a, b, g) => ({ q: `A teacher has ${a} pencils and ${b} erasers to pack into identical kits, with nothing left over. What is the greatest number of kits the teacher can make?`, a: `${g} kits (${a / g} pencils and ${b / g} erasers in each)` })),
    t((a, b, g) => ({ q: `Two ribbons are ${a} cm and ${b} cm long. You cut both into pieces that are all the same length, with nothing left over. What is the longest each piece can be?`, a: `${g} cm` })),
    t((a, b, g) => ({ q: `A florist has ${a} roses and ${b} tulips. What is the greatest number of identical bouquets the florist can make using every flower?`, a: `${g} bouquets (${a / g} roses and ${b / g} tulips in each)` })),
    t((a, b, g) => ({ q: `A rectangular floor is ${a} feet by ${b} feet. What is the largest square tile, with sides a whole number of feet, that covers it exactly with no cutting?`, a: `${g} feet by ${g} feet` })),
    t((a, b, g) => ({ q: `A club has ${a} girls and ${b} boys. They split into teams that each have the same number of girls and the same number of boys, with everyone on a team. What is the greatest number of teams?`, a: `${g} teams (${a / g} girls and ${b / g} boys on each)` })),
    t((a, b, g) => ({ q: `A farmer plants ${a} carrot seedlings and ${b} bean seedlings in rows. Every row has the same number of plants, and only one kind of plant. What is the greatest number of plants in a row?`, a: `${g} plants (${a / g} rows of carrots and ${b / g} rows of beans)` })),
    t((a, b, g) => ({ q: `A shop has ${a} red candles and ${b} white candles. What is the greatest number of identical gift boxes it can fill with none left over?`, a: `${g} gift boxes (${a / g} red and ${b / g} white in each)` })),
  ]))];
}

function gcfAndLcmProblems() {
  const r = rng("gcf-and-lcm");
  const two = () => { const a = r.int(4, 15), b = r.int(4, 15); return a === b || a % b === 0 || b % a === 0 ? null : [a, b]; };
  return [
    part("Find both", 2, "line", unique(12, () => {
      const a = r.int(4, 30), b = r.int(4, 30);
      if (a === b || gcd(a, b) === 1) return null;
      const [x, y] = [Math.min(a, b), Math.max(a, b)];
      return x === 12 && y === 18 ? null : { q: `Find the GCF and LCM of ${x} and ${y}.`, a: `GCF = ${gcd(x, y)}, LCM = ${lcm(x, y)}`, prompt: `${x} and ${y}` };
    })),
    part("GCF or LCM? Decide, then solve", 1, "work", mix(6, [
      () => { const p = two(); return p && { q: `Bus A leaves every ${p[0]} minutes and Bus B leaves every ${p[1]} minutes. They just left together. In how many minutes will they next leave together?`, a: `${lcm(p[0], p[1])} minutes (LCM)` }; },
      () => { const p = sharedPair(r, 2, 8); return p && { q: `You have ${p.a} apples and ${p.b} oranges to put into identical bags, using all the fruit. What is the greatest number of bags you can fill?`, a: `${p.g} bags (GCF)` }; },
      () => { const p = two(); return p && { q: `One light blinks every ${p[0]} seconds and another blinks every ${p[1]} seconds. They just blinked together. In how many seconds will they next blink together?`, a: `${lcm(p[0], p[1])} seconds (LCM)` }; },
      () => { const p = sharedPair(r, 3, 12); return p && { q: `Two ropes are ${p.a} feet and ${p.b} feet long. You cut them into equal pieces with none left over. What is the longest each piece can be?`, a: `${p.g} feet (GCF)` }; },
    ])),
  ];
}

function gcfDistributiveProblems() {
  const r = rng("gcf-distributive-property");
  const make = () => {
    const g = r.int(2, 12), m = r.int(1, 12), n = r.int(1, 12);
    return m === n || gcd(m, n) !== 1 || g * m > 100 || g * n > 100 ? null : { g, m, n, a: g * m, b: g * n };
  };
  return [
    part("Rewrite the sum as a product", 2, "line", unique(12, () => { const t = make(); return !t || (t.a === 36 && t.b === 8) ? null : { q: `Use the GCF to rewrite ${t.a} + ${t.b} as a product.`, a: `${t.g}(${t.m} + ${t.n})`, prompt: `${t.a} + ${t.b} = ?` }; })),
    part("Now with a letter", 2, "line", unique(8, () => { const t = make(); return t && { q: `Factor out the GCF: ${t.a}x + ${t.b}`, a: `${t.g}(${t.m === 1 ? "" : t.m}x + ${t.n})`, prompt: `${t.a}x + ${t.b} = ?` }; })),
  ];
}

// -- Problem sets: grade 3 ------------------------------------------------------

function multiplicationProblems() {
  const r = rng("grade-3-multiplication");
  const seen = new Set<string>(["4×5"]);
  const fresh = (a: number, b: number) => { const k = `${Math.min(a, b)}×${Math.max(a, b)}`; if (seen.has(k)) return false; seen.add(k); return true; };
  return [
    part("Count the rows, then multiply", 3, "none", unique(3, () => { const rows = r.int(2, 5), cols = r.int(3, 8); return fresh(rows, cols) ? { q: `${rows} × ${cols} = ?`, a: String(rows * cols), art: { kind: "array", rows, cols } } : null; })),
    part("Times tables", 4, "none", unique(12, () => { const a = r.int(2, 10), b = r.int(2, 10); return fresh(a, b) ? { q: `${a} × ${b} = ?`, a: String(a * b) } : null; })),
    part("Word problems", 1, "work", mix(5, [
      () => { const a = r.int(3, 9), b = r.int(3, 10); return { q: `There are ${a} bags with ${b} apples in each. How many apples are there in all?`, a: `${a * b} apples` }; },
      () => { const a = r.int(4, 9), b = r.int(3, 8); return { q: `A classroom has ${a} rows of desks with ${b} desks in each row. How many desks are there?`, a: `${a * b} desks` }; },
      () => { const a = r.int(3, 9); return { q: `A spider has 8 legs. How many legs do ${a} spiders have?`, a: `${a * 8} legs` }; },
      () => { const a = r.int(3, 9), b = r.int(2, 9); return { q: `Tickets cost $${b} each. How much do ${a} tickets cost?`, a: `$${a * b}` }; },
      () => { const a = r.int(2, 5), b = r.int(4, 9), c = r.int(2, 9); return { q: `Zoe fills ${a} pages with ${b} stickers each. She has ${c} stickers left over. How many stickers did she start with?`, a: `${a * b + c} stickers` }; },
    ])),
  ];
}

function divisionProblems() {
  const r = rng("grade-3-division");
  const seen = new Set<string>(["24÷6"]);
  const fresh = (n: number, d: number) => { const k = `${n}÷${d}`; if (seen.has(k)) return false; seen.add(k); return true; };
  return [
    part("Divide", 4, "none", unique(12, () => { const a = r.int(2, 10), b = r.int(2, 10); return fresh(a * b, a) ? { q: `${a * b} ÷ ${a} = ?`, a: String(b) } : null; })),
    part("Use a times table to find the missing number", 4, "none", unique(4, () => { const a = r.int(3, 9), b = r.int(3, 9); return fresh(a * b, a) ? { q: `? × ${a} = ${a * b}`, a: String(b) } : null; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const a = r.int(3, 9), b = r.int(3, 9); return { q: `${a * b} cookies are shared equally among ${a} friends. How many cookies does each friend get?`, a: `${b} cookies` }; },
      () => { const a = r.int(3, 8), b = r.int(3, 9); return { q: `A coach puts ${a * b} players into teams of ${a}. How many teams are there?`, a: `${b} teams` }; },
      () => { const a = r.int(3, 9), b = r.int(2, 9); return { q: `${a} identical books cost $${a * b}. How much does one book cost?`, a: `$${b}` }; },
      () => { const a = r.int(4, 8), b = r.int(3, 9); return { q: `A ${a * b}-inch strip of paper is cut into ${a} equal pieces. How long is each piece?`, a: `${b} inches` }; },
    ])),
  ];
}

const PART_NAMES: Record<number, string> = { 2: "halves", 3: "thirds", 4: "fourths", 6: "sixths", 8: "eighths" };
function grade3FractionProblems() {
  const r = rng("grade-3-fractions");
  const dens = [2, 3, 4, 6, 8] as const;
  return [
    part("What fraction is shaded?", 3, "line", unique(6, () => { const d = r.pick(dens), n = r.int(1, d - 1); return { q: `A bar is cut into ${d} equal parts and ${n} ${n === 1 ? "is" : "are"} shaded. What fraction is shaded?`, a: `${n}/${d}`, art: { kind: "bars", bars: [[n, d]] }, prompt: "" }; })),
    part("What fraction is at the dot?", 2, "line", unique(4, () => { const d = r.pick([3, 4, 6, 8] as const), n = r.int(1, d - 1); return { q: `A number line from 0 to 1 is split into ${PART_NAMES[d]}. What fraction is ${n} jump${n === 1 ? "" : "s"} from 0?`, a: `${n}/${d}`, art: { kind: "line", from: 0, to: 1, parts: d, mark: n, labels: "ends" }, prompt: "" }; })),
    part("Which is greater?", 2, "none", unique(6, () => {
      const same = r.int(0, 1), d1 = r.pick(dens), d2 = same ? d1 : r.pick(dens);
      const n1 = r.int(1, d1 - 1), n2 = same ? r.int(1, d1 - 1) : n1;
      if ((d1 === d2 && n1 === n2) || n2 >= d2 || (n1 === 1 && d1 === 3 && d2 === 6)) return null;
      const win = n1 * d2 > n2 * d1 ? `${n1}/${d1}` : `${n2}/${d2}`;
      return { q: `Which is greater: ${n1}/${d1} or ${n2}/${d2}?`, a: win, art: { kind: "bars", bars: [[n1, d1], [n2, d2]] }, prompt: `Circle the greater one: ${n1}/${d1} or ${n2}/${d2}` };
    })),
    part("Think it through", 1, "line", mix(4, [
      () => { const d = r.pick(dens); return { q: `How many ${PART_NAMES[d]} make one whole?`, a: String(d) }; },
      () => { const d = r.pick([4, 6, 8] as const), n = r.int(1, d - 1); return { q: `A pizza has ${d} equal slices. You eat ${n}. What fraction of the pizza is left?`, a: `${d - n}/${d}` }; },
      () => { const d = r.pick([4, 6, 8] as const); return { q: `What fraction with ${d} on the bottom is the same as 1/2?`, a: `${d / 2}/${d}` }; },
      () => { const [d1, d2] = r.pick([[3, 8], [4, 6], [2, 6], [3, 4]] as const); return { q: `Two same-size cakes are cut into ${PART_NAMES[d1]} and ${PART_NAMES[d2]}. Which cake has the bigger pieces?`, a: `the one cut into ${PART_NAMES[d1]}` }; },
    ])),
  ];
}

function areaPerimeterProblems() {
  const r = rng("grade-3-area-perimeter");
  const rect = () => { const l = r.int(3, 10), w = r.int(2, 7); return l <= w || (l === 6 && w === 4) ? null : { l, w }; };
  return [
    part("Count the squares to find the area", 2, "line", unique(4, () => { const s = rect(); return s && { q: `A rectangle is ${s.l} squares long and ${s.w} squares wide. What is its area?`, a: `${s.l * s.w} square units`, art: { kind: "rect", ...s, grid: true }, prompt: "" }; })),
    part("Find the area and the perimeter", 2, "work", unique(6, () => { const s = rect(); return s && { q: `A rectangle is ${s.l} units long and ${s.w} units wide. What are its area and perimeter?`, a: `area ${s.l * s.w} square units, perimeter ${2 * (s.l + s.w)} units`, art: { kind: "rect", ...s }, prompt: "" }; })),
    part("Find the missing side", 1, "line", [
      ...unique(2, () => { const s = rect(); return s && { q: `A rectangle has an area of ${s.l * s.w} square units. It is ${s.l} units long. How wide is it?`, a: `${s.w} units` }; }),
      ...unique(2, () => { const s = rect(); return s && { q: `A rectangle has a perimeter of ${2 * (s.l + s.w)} units. It is ${s.l} units long. How wide is it?`, a: `${s.w} units` }; }),
    ]),
    part("Word problems: area or perimeter?", 1, "work", mix(4, [
      () => { const s = rect(); return s && { q: `A garden is ${s.l} feet by ${s.w} feet. How much fence goes all the way around it?`, a: `${2 * (s.l + s.w)} feet` }; },
      () => { const s = rect(); return s && { q: `A floor is ${s.l} feet by ${s.w} feet. How many 1-foot square tiles cover it?`, a: `${s.l * s.w} tiles` }; },
      () => { const n = r.int(4, 10); return { q: `A square picture has sides ${n} inches long. How much ribbon goes around its edge?`, a: `${4 * n} inches` }; },
      () => { const s = rect(); return s && { q: `A wall is ${s.l} feet by ${s.w} feet. How many square feet of paint does it need?`, a: `${s.l * s.w} square feet` }; },
    ])),
  ];
}

/** Round half up (to the nearest ten or hundred), the way grade 3 teaches it. */
export const roundTo = (n: number, place: number) => Math.floor(n / place + 0.5) * place;

function roundingProblems() {
  const r = rng("grade-3-rounding");
  const make = (unit: "ten" | "hundred", lo: number, hi: number) => () => { const place = unit === "ten" ? 10 : 100, n = r.int(lo, hi); return n % 10 === 0 || n === 347 ? null : { q: `Round ${n} to the nearest ${unit}.`, a: String(roundTo(n, place)), prompt: `${n} → ?` }; };
  return [
    part("Round to the nearest ten. Use the number line", 2, "line", unique(4, () => { const t = r.int(2, 9) * 10, k = r.int(1, 9); return { q: `Round ${t + k} to the nearest ten.`, a: String(roundTo(t + k, 10)), art: { kind: "line", from: t, to: t + 10, parts: 10, mark: k, labels: "ends" }, prompt: `Round ${t + k}.` }; })),
    part("Round to the nearest ten", 4, "none", unique(6, make("ten", 111, 999))),
    part("Round to the nearest hundred", 4, "none", unique(6, make("hundred", 111, 999))),
    part("Think it through", 1, "line", mix(4, [
      () => { const n = r.int(120, 980); return n % 10 ? { q: `There are ${n} people at a game. About how many is that, to the nearest hundred?`, a: `about ${roundTo(n, 100)} people` } : null; },
      () => { const t = r.int(12, 60) * 10; return { q: `What is the smallest whole number that rounds to ${t} when you round to the nearest ten?`, a: String(t - 5) }; },
      () => { const a = r.int(111, 489), b = r.int(111, 489); return a % 100 === 50 || b % 100 === 50 ? null : { q: `Round both numbers to the nearest hundred, then add: ${a} + ${b}`, a: `about ${roundTo(a, 100) + roundTo(b, 100)}` }; },
      () => { const t = r.int(12, 60) * 10; return { q: `What is the greatest whole number that rounds to ${t} when you round to the nearest ten?`, a: String(t + 4) }; },
    ])),
  ];
}

const column = (a: number, op: "+" | "−", b: number): WorksheetProblem => ({ q: `${a} ${op} ${b} = ?`, a: String(op === "+" ? a + b : a - b), art: { kind: "stack", top: String(a), bottom: String(b), op }, prompt: "" });
function addSubtractProblems() {
  const r = rng("grade-3-addition-subtraction");
  return [
    part("Add", 4, "work", unique(8, () => { const a = r.int(125, 799), b = r.int(118, 799); return a + b > 1000 || a % 10 === 0 ? null : column(a, "+", b); })),
    part("Subtract", 4, "work", unique(8, () => { const a = r.int(300, 999), b = r.int(118, 899); return a - b < 20 || (a === 503 && b === 268) ? null : column(a, "−", b); })),
    part("Word problems", 1, "work", mix(4, [
      () => { const a = r.int(250, 600), b = r.int(120, 380); return { q: `A library has ${a} story books and ${b} science books. How many books is that?`, a: `${a + b} books` }; },
      () => { const a = r.int(400, 900), b = r.int(120, 380); return { q: `There were ${a} people at a game. ${b} went home early. How many stayed?`, a: `${a - b} people` }; },
      () => { const a = r.int(500, 950), b = r.int(150, 450); return { q: `A tower is ${a} feet tall. A tree is ${b} feet tall. How much taller is the tower?`, a: `${a - b} feet` }; },
      () => { const a = r.int(120, 300), b = r.int(120, 300), c = r.int(110, 300); return { q: `A family drives ${a} miles, then ${b} miles, then ${c} miles. How far do they drive in all?`, a: `${a + b + c} miles` }; },
    ])),
  ];
}

// -- Problem sets: grade 6 ------------------------------------------------------

function ratioProblems() {
  const r = rng("grade-6-ratios");
  const co = (aMax: number, bMax: number) => { const a = r.int(1, aMax), b = r.int(2, bMax); return gcd(a, b) !== 1 || a === b ? null : [a, b]; };
  return [
    part("Write in simplest form", 3, "none", unique(6, () => { const p = co(7, 9), g = r.int(2, 9); return p && { q: `Write the ratio ${p[0] * g}:${p[1] * g} in simplest form.`, a: `${p[0]}:${p[1]}`, prompt: `${p[0] * g}:${p[1] * g} = ?` }; })),
    part("Find the missing number", 3, "none", unique(6, () => { const p = co(9, 9), k = r.int(2, 8); return p && !(p[0] === 3 && p[1] === 4) ? { q: `Find the missing number: ${p[0]}:${p[1]} = ?:${p[1] * k}`, a: String(p[0] * k), prompt: `${p[0]}:${p[1]} = ?:${p[1] * k}` } : null; })),
    part("Unit rates", 1, "line", mix(4, [
      () => { const n = r.int(3, 9), each = r.int(2, 12); return { q: `${n} notebooks cost $${n * each}. How much does 1 notebook cost?`, a: `$${each}` }; },
      () => { const h = r.int(2, 6), v = r.int(9, 16); return { q: `Priya bikes ${h * v} miles in ${h} hours. How many miles is that per hour?`, a: `${v} miles per hour` }; },
      () => { const m = r.int(3, 8), w = r.int(12, 30); return { q: `A printer prints ${m * w} pages in ${m} minutes. How many pages does it print per minute?`, a: `${w} pages per minute` }; },
      () => { const c = r.int(4, 9), e = r.int(6, 14); return { q: `${c} cartons hold ${c * e} eggs. How many eggs are in 1 carton?`, a: `${e} eggs` }; },
    ])),
    part("Word problems", 1, "work", mix(4, [
      () => { const p = co(5, 7), k = r.int(2, 6); return p && { q: `The ratio of red marbles to blue marbles is ${p[0]}:${p[1]}. There are ${p[1] * k} blue marbles. How many red marbles are there?`, a: `${p[0] * k} red marbles` }; },
      () => { const p = co(4, 5), k = r.int(3, 8); return p && { q: `A pancake recipe uses ${p[0]} cups of milk for every ${p[1]} cups of flour. How much milk goes with ${p[1] * k} cups of flour?`, a: `${p[0] * k} cups` }; },
      () => { const p = co(5, 7), k = r.int(2, 5); return p && { q: `At a shelter the ratio of dogs to cats is ${p[0]}:${p[1]}. There are ${(p[0] + p[1]) * k} dogs and cats in all. How many are dogs?`, a: `${p[0] * k} dogs` }; },
      () => { const p = co(5, 6), k = r.int(3, 6); return p && { q: `A team wins ${p[0]} games for every ${p[1]} it loses. It has lost ${p[1] * k} games. How many has it won?`, a: `${p[0] * k} games` }; },
    ])),
  ];
}

function fractionDecimalProblems() {
  const r = rng("grade-6-fractions-decimals");
  const f = (max = 9) => { const b = r.int(2, max), a = r.int(1, b - 1); return gcd(a, b) === 1 ? [a, b] : null; };
  return [
    part("Fraction to decimal", 4, "none", unique(4, () => { const d = r.pick([2, 4, 5, 8, 20, 25] as const), n = r.int(1, d - 1); return gcd(n, d) !== 1 ? null : { q: `Write ${n}/${d} as a decimal.`, a: String(n / d), prompt: `${n}/${d} = ?` }; })),
    part("Decimal to fraction in simplest form", 4, "none", unique(4, () => { const h = r.int(2, 98); return h % 10 === 0 || gcd(h, 100) === 1 ? null : { q: `Write 0.${String(h).padStart(2, "0")} as a fraction in simplest form.`, a: frac(h, 100), prompt: `0.${String(h).padStart(2, "0")} = ?` }; })),
    part("Multiply and divide fractions", 4, "work", [
      ...unique(4, () => { const p = f(), s = f(); return !p || !s ? null : { q: `${p[0]}/${p[1]} × ${s[0]}/${s[1]} = ?`, a: frac(p[0] * s[0], p[1] * s[1]) }; }),
      ...unique(4, () => { const p = f(), s = f(); return !p || !s || (p[1] === 3 && s[1] === 5) ? null : { q: `${p[0]}/${p[1]} ÷ ${s[0]}/${s[1]} = ?`, a: fracWithMixed(p[0] * s[1], p[1] * s[0]) }; }),
    ]),
    part("Word problems", 1, "work", mix(4, [
      () => { const s = f(6), k = r.int(2, 6); return s && { q: `A ribbon is ${s[0] * k} feet long. Each bow uses ${s[0]}/${s[1]} foot. How many bows can you make?`, a: `${k * s[1]} bows` }; },
      () => { const s = f(6), k = r.int(3, 9); return s && { q: `${s[0]}/${s[1]} of the ${s[1] * k} students in a club play chess. How many play chess?`, a: `${s[0] * k} students` }; },
      () => { const s = f(5), t = r.pick([2, 3, 4]); return s && { q: `A recipe needs ${s[0]}/${s[1]} cup of sugar. You make 1/${t} of the recipe. How much sugar do you need?`, a: `${frac(s[0], s[1] * t)} cup` }; },
      () => { const d = r.pick([4, 5, 8] as const), n = r.int(1, d - 1); return gcd(n, d) > 1 ? null : { q: `A bottle is ${n}/${d} full. Write how full it is as a decimal.`, a: String(n / d) }; },
    ])),
  ];
}

function percentProblems() {
  const r = rng("grade-6-percents");
  const P = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80] as const;
  const money = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
  return [
    part("Percent, fraction, decimal", 3, "none", [
      ...unique(3, () => { const p = r.pick(P); return { q: `Write ${p}% as a fraction in simplest form.`, a: frac(p, 100), prompt: `${p}% as a fraction = ?` }; }),
      ...unique(3, () => { const p = r.pick(P); return { q: `Write ${p}% as a decimal.`, a: String(p / 100), prompt: `${p}% as a decimal = ?` }; }),
    ]),
    part("Percent of a number", 2, "line", unique(6, () => { const p = r.pick(P), n = 20 * r.int(1, 15); return p === 30 && n === 80 ? null : { q: `What is ${p}% of ${n}?`, a: String((p * n) / 100) }; })),
    part("Find the whole", 2, "line", unique(4, () => { const p = r.pick(P), n = 20 * r.int(1, 10); return { q: `${(p * n) / 100} is ${p}% of what number?`, a: String(n) }; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const p = r.pick([10, 20, 25, 30, 40]), n = 20 * r.int(1, 10); return { q: `A jacket costs $${n}. It is ${p}% off. How many dollars do you save?`, a: money(p * n) }; },
      () => { const p = r.pick([60, 70, 75, 80, 90]), n = 20 * r.int(1, 4); return { q: `A test has ${n} questions. You get ${p}% right. How many questions did you get right?`, a: `${(p * n) / 100} questions` }; },
      () => { const n = r.pick([20, 25, 50]), k = r.int(3, n - 3); return { q: `${k} of the ${n} students in a class ride the bus. What percent is that?`, a: `${(k * 100) / n}%` }; },
      () => { const p = r.pick([20, 25, 40, 50]), n = 20 * r.int(2, 12); return { q: `A tank holds ${n} liters and is ${p}% full. How many liters are in it?`, a: `${(p * n) / 100} liters` }; },
    ])),
  ];
}

function orderOfOperationsProblems() {
  const r = rng("grade-6-order-of-operations");
  const ev = (e: string, v: number) => ({ q: `Evaluate: ${e}`, a: String(v), prompt: `${e} = ?` });
  const divisorsOfSquare = (s: number) => Array.from({ length: 19 }, (_, i) => i + 2).filter((c) => (s * s) % c === 0);
  return [
    part("Exponents", 4, "none", unique(4, () => { const b = r.int(2, 9), e = r.int(2, 4); return b ** e > 1000 ? null : ev(`${b}${sup(e)}`, b ** e); })),
    part("No brackets", 2, "work", mix(8, [
      () => { const a = r.int(1, 20), b = r.int(2, 9), c = r.int(2, 9); return ev(`${a} + ${b} × ${c}`, a + b * c); },
      () => { const a = r.int(1, 20), b = r.int(2, 9); return ev(`${a} + ${b}²`, a + b * b); },
      () => { const b = r.int(2, 9), k = r.int(2, 9), c = r.int(2, 9), d = r.int(2, 9); return ev(`${b * k} ÷ ${b} + ${c} × ${d}`, k + c * d); },
      () => { const a = r.int(4, 12), b = r.int(2, 6), c = r.int(2, 6); return a * a > b * c ? ev(`${a}² − ${b} × ${c}`, a * a - b * c) : null; },
    ])),
    part("With brackets", 2, "work", mix(8, [
      () => { const a = r.int(1, 9), b = r.int(1, 9), c = r.int(2, 9); return ev(`(${a} + ${b}) × ${c}`, (a + b) * c); },
      () => { const s = r.int(3, 12), a = r.int(1, s - 1), c = r.pick(divisorsOfSquare(s)); return ev(`(${a} + ${s - a})² ÷ ${c}`, (s * s) / c); },
      () => { const a = r.int(2, 6), b = r.int(5, 15), c = r.int(1, 4), d = r.int(1, 20); return ev(`${a} × (${b} − ${c}) + ${d}`, a * (b - c) + d); },
      () => { const a = r.int(2, 5), b = r.int(2, 4), c = r.int(1, 5); return ev(`${a} × (${b}² + ${c})`, a * (b * b + c)); },
    ])),
  ];
}

function oneStepEquationProblems() {
  const r = rng("grade-6-one-step-equations");
  const v = () => r.pick(["x", "y", "n", "m"] as const);
  return [
    part("Adding and subtracting", 2, "work", mix(8, [
      () => { const l = v(), s = r.int(1, 50), a = r.int(2, 40); return a === 9 && s === 14 ? null : { q: `Solve: ${l} + ${a} = ${s + a}`, a: `${l} = ${s}` }; },
      () => { const l = v(), s = r.int(1, 50), a = r.int(2, 40); return { q: `Solve: ${l} − ${a} = ${s}`, a: `${l} = ${s + a}` }; },
    ])),
    part("Multiplying and dividing", 2, "work", mix(8, [
      () => { const l = v(), s = r.int(2, 12), a = r.int(2, 12); return { q: `Solve: ${a}${l} = ${a * s}`, a: `${l} = ${s}` }; },
      () => { const l = v(), b = r.int(2, 12), a = r.int(2, 9); return { q: `Solve: ${l} ÷ ${a} = ${b}`, a: `${l} = ${a * b}` }; },
    ])),
    part("Write an equation, then solve it", 1, "work", mix(4, [
      () => { const a = r.int(8, 30), s = r.int(6, 40); return { q: `Dev had some cards. He got ${a} more and now has ${a + s}. How many did he start with?`, a: `${s} cards` }; },
      () => { const k = r.int(3, 9), s = r.int(4, 15); return { q: `${k} identical tickets cost $${k * s}. How much is one ticket?`, a: `$${s}` }; },
      () => { const a = r.int(7, 25), s = r.int(6, 40); return { q: `After spending $${a}, Lin has $${s} left. How much did Lin start with?`, a: `$${a + s}` }; },
      () => { const k = r.int(3, 8), s = r.int(4, 12); return { q: `A rope is cut into ${k} equal pieces. Each piece is ${s} feet long. How long was the rope?`, a: `${k * s} feet` }; },
    ])),
  ];
}

function integerProblems() {
  const r = rng("grade-6-integers");
  return [
    part("What number is at the dot?", 1, "none", unique(3, () => { const n = r.int(-9, -1); return { q: `A number line goes from −10 to 10. What number is ${-n} step${n === -1 ? "" : "s"} to the left of 0?`, a: signed(n), art: { kind: "line", from: -10, to: 10, parts: 20, mark: n + 10, labels: "ends" }, prompt: "" }; })),
    part("Absolute value and opposites", 3, "none", [
      ...mix(3, [[-30, -2], [2, 30]].map(([lo, hi]) => () => { const n = r.int(lo, hi); return { q: `What is |${signed(n)}|?`, a: String(Math.abs(n)), prompt: `|${signed(n)}| = ?` }; })),
      ...mix(3, [[-25, -1], [1, 25]].map(([lo, hi]) => () => { const n = r.int(lo, hi); return { q: `What is the opposite of ${signed(n)}?`, a: signed(-n), prompt: `opposite of ${signed(n)} = ?` }; })),
    ]),
    part("Which is greater?", 3, "none", unique(6, () => { const a = r.int(-20, 20), b = r.int(-20, 20); return a === b || (a >= 0 && b >= 0) || (a === -8 && b === -3) ? null : { q: `Which is greater: ${signed(a)} or ${signed(b)}?`, a: signed(Math.max(a, b)), prompt: `${signed(a)}   or   ${signed(b)}` }; })),
    part("Put in order from least to greatest", 2, "line", unique(4, () => {
      const xs = sample(r, 4, -15, 15), sorted = [...xs].sort((x, y) => x - y);
      return xs.every((x, j) => x === sorted[j]) || xs.every((x) => x >= 0) ? null : { q: `Put in order from least to greatest: ${xs.map(signed).join(", ")}`, a: sorted.map(signed).join(", "), prompt: xs.map(signed).join(", ") };
    })),
    part("Out in the world", 1, "line", mix(3, [
      () => { const [a, b] = sample(r, 2, -15, 5); return { q: `Which temperature is colder: ${signed(a)}°F or ${signed(b)}°F?`, a: `${signed(Math.min(a, b))}°F` }; },
      () => { const n = r.int(5, 60); return { q: `A diver is ${n} feet below the surface. Write that as a negative or positive number.`, a: signed(-n) }; },
      () => { const n = r.int(3, 40); return { q: `Your balance is ${signed(-n)} dollars. How many dollars do you owe?`, a: `$${n}` }; },
    ])),
  ];
}

// -- The worksheets ------------------------------------------------------------

const ORIGINALS: WorksheetInput[] = [
  {
    slug: "gcf",
    group: "factors",
    updated: "2026-12-22",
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
    make: gcfProblems,
  },
  {
    slug: "lcm",
    group: "factors",
    updated: "2026-12-22",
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
    make: lcmProblems,
  },
  {
    slug: "prime-factorization",
    group: "factors",
    updated: "2026-12-22",
    title: "Prime Factorization Worksheet with Answers | BasicsTutor",
    h1: "Prime Factorization Worksheet",
    description: "Free printable prime factorization worksheet: 20 problems on writing numbers as products of primes, with exponents, a factor-tree method and an answer key.",
    grade: "Grades 5-7",
    shortAnswer: "Prime factorization writes a number as a product of prime numbers only. Every whole number above 1 has exactly one prime factorization, for example 60 = 2² × 3 × 5.",
    steps: [
      "Divide by the smallest prime that goes in (2, then 3, then 5, and so on).",
      "Keep dividing the result the same way until you reach 1.",
      "Write the primes you used, grouping repeats with exponents: 2 × 2 × 3 = 2² × 3.",
    ],
    example: { q: "Write the prime factorization of 90.", work: ["90 ÷ 2 = 45", "45 ÷ 3 = 15", "15 ÷ 3 = 5", "5 ÷ 5 = 1", "Primes used: 2, 3, 3, 5"], a: "2 × 3² × 5" },
    lessons: [PRIMES_LESSON],
    make: primeFactorProblems,
  },
  {
    slug: "grade-6-ratios",
    group: "grade-6",
    updated: "2026-12-22",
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
    make: ratioProblems,
  },
  {
    slug: "grade-6-fractions-decimals",
    group: "grade-6",
    updated: "2026-12-22",
    title: "Grade 6 Fractions and Decimals Worksheet | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Fractions and Decimals",
    description: "Free printable grade 6 math worksheet: convert fractions and decimals, multiply and divide fractions. 20 problems with an answer key.",
    grade: "Grade 6",
    shortAnswer: "A fraction and a decimal are two ways to write the same part of a whole: 3/4 = 0.75. To add fractions, make the bottoms match; to multiply, multiply straight across; to divide, flip the second fraction and multiply.",
    steps: [
      "Fraction to decimal: divide the top by the bottom.",
      "Decimal to fraction: write it over 10, 100 or 1000, then simplify.",
      "Adding: use a common denominator. Multiplying: top × top, bottom × bottom. Dividing: multiply by the reciprocal. Always simplify.",
    ],
    example: { q: "2/3 ÷ 4/5 = ?", work: ["Flip 4/5 to 5/4", "2/3 × 5/4 = 10/12", "Simplify by 2"], a: "5/6" },
    lessons: [],
    make: fractionDecimalProblems,
  },
  {
    slug: "grade-3-multiplication",
    group: "grade-3",
    updated: "2026-12-22",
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
    make: multiplicationProblems,
  },
  {
    slug: "grade-3-fractions",
    group: "grade-3",
    updated: "2026-12-22",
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
    make: grade3FractionProblems,
  },
  {
    slug: "gcf-word-problems",
    group: "factors",
    updated: "2026-12-22",
    title: "GCF Word Problems Worksheet with Answers | BasicsTutor",
    h1: "GCF Word Problems Worksheet",
    description: "Free printable GCF word problems worksheet: 10 real-life greatest common factor problems (kits, bouquets, ribbons, tiles) with an answer key PDF.",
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
    make: gcfWordProblems,
  },
  {
    slug: "gcf-and-lcm",
    group: "factors",
    updated: "2026-12-22",
    title: "GCF and LCM Worksheet with Answers (PDF) | BasicsTutor",
    h1: "GCF and LCM Worksheet",
    description: "Free printable GCF and LCM worksheet: find both for 12 number pairs, then decide GCF or LCM in 6 word problems. Answer key included, print or save as PDF.",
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
    make: gcfAndLcmProblems,
  },
  {
    slug: "gcf-distributive-property",
    group: "factors",
    updated: "2026-12-22",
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
    make: gcfDistributiveProblems,
  },
  {
    slug: "grade-6-percents",
    group: "grade-6",
    updated: "2026-12-22",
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
    make: percentProblems,
  },
  {
    slug: "grade-6-order-of-operations",
    group: "grade-6",
    updated: "2026-12-22",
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
    make: orderOfOperationsProblems,
  },
  {
    slug: "grade-6-one-step-equations",
    group: "grade-6",
    updated: "2026-12-22",
    title: "Grade 6 One-Step Equations Worksheet | BasicsTutor",
    h1: "Grade 6 Math Worksheet: One-Step Equations",
    description: "Free printable grade 6 one-step equations worksheet: 20 problems using addition, subtraction, multiplication and division. Answer key included.",
    grade: "Grade 6",
    shortAnswer: "An equation is a balance: both sides are equal. To solve a one-step equation, undo what was done to the letter by doing the opposite to both sides. Undo + with −, − with +, × with ÷ and ÷ with ×.",
    steps: [
      "Look at what is being done to the letter (added, subtracted, multiplied or divided).",
      "Do the opposite to both sides of the equation.",
      "Check by putting your answer back in: both sides should match.",
    ],
    example: { q: "Solve: x + 9 = 23", work: ["9 is added to x, so subtract 9 from both sides", "x = 23 − 9", "Check: 14 + 9 = 23"], a: "x = 14" },
    lessons: [],
    make: oneStepEquationProblems,
  },
  {
    slug: "grade-6-integers",
    group: "grade-6",
    updated: "2026-12-22",
    title: "Grade 6 Integers and Absolute Value Worksheet | BasicsTutor",
    h1: "Grade 6 Math Worksheet: Integers and Absolute Value",
    description: "Free printable grade 6 integers worksheet: absolute value, opposites, comparing and ordering negative numbers, temperatures. 22 problems, answer key.",
    grade: "Grade 6",
    shortAnswer: "Integers are whole numbers and their negatives: …, −2, −1, 0, 1, 2, …. On a number line, numbers to the right are greater, so −2 is greater than −5. Absolute value is the distance from 0, so |−7| = 7.",
    steps: [
      "Picture a number line with 0 in the middle, negatives to the left and positives to the right.",
      "The number farther right is greater. Any positive is greater than any negative.",
      "Absolute value is how far a number is from 0, so it is never negative. The opposite of a number is the same distance from 0 on the other side.",
    ],
    example: { q: "Which is greater: −8 or −3?", work: ["On a number line, −3 is to the right of −8", "−3 is closer to 0 on the negative side"], a: "−3" },
    lessons: [],
    make: integerProblems,
  },
  {
    slug: "grade-3-division",
    group: "grade-3",
    updated: "2026-12-22",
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
    make: divisionProblems,
  },
  {
    slug: "grade-3-area-perimeter",
    group: "grade-3",
    updated: "2026-12-22",
    title: "Grade 3 Area and Perimeter Worksheet | BasicsTutor",
    h1: "Grade 3 Math Worksheet: Area and Perimeter",
    description: "Free printable grade 3 area and perimeter worksheet: rectangles, squares and missing sides. 18 problems with an answer key, print or save as PDF.",
    grade: "Grade 3",
    shortAnswer: "Area is how many unit squares cover a shape; for a rectangle it is length × width. Perimeter is the distance all the way around; for a rectangle it is length + width + length + width.",
    steps: [
      "Area: multiply the length by the width. Write the answer in square units.",
      "Perimeter: add all four sides. A rectangle has two lengths and two widths.",
      "Missing side: if you know the area and one side, divide the area by that side.",
    ],
    example: { q: "A rectangle is 6 units long and 4 units wide. What are its area and perimeter?", work: ["Area = 6 × 4 = 24 square units", "Perimeter = 6 + 4 + 6 + 4 = 20 units"], a: "Area 24 square units, perimeter 20 units" },
    lessons: [],
    make: areaPerimeterProblems,
  },
  {
    slug: "grade-3-rounding",
    group: "grade-3",
    updated: "2026-12-22",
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
    make: roundingProblems,
  },
  {
    slug: "grade-3-addition-subtraction",
    group: "grade-3",
    updated: "2026-12-22",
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
    make: addSubtractProblems,
  },
];

const groupOrder = (w: WorksheetInput) => WORKSHEET_GROUPS.findIndex((g) => g.id === w.group);
const build = (w: WorksheetInput): Worksheet => { const parts = buildParts(w); return { ...w, parts, problems: parts.flatMap((p) => p.problems) }; };
/** Every worksheet, grouped by hub section (stable within a section). */
export const WORKSHEETS: Worksheet[] = [...EARLY, ...ORIGINALS, ...GRADES_4_5, ...GRADES_7_8].sort((a, b) => groupOrder(a) - groupOrder(b)).map(build);

/** The same worksheet with different numbers (version 1, 2, 3...). */
export const remake = (w: Worksheet, version: number): Worksheet => withVersion(version, () => build(w));

/** Worksheets to link from one page: its own section first, then the nearest grades. */
export function relatedWorksheets(w: Worksheet): Worksheet[] {
  const away = (o: Worksheet) => Math.abs(groupOrder(o) - groupOrder(w));
  return WORKSHEETS.filter((o) => o.slug !== w.slug).sort((a, b) => away(a) - away(b));
}

/** How many of them a page lists. */
export const RELATED_WORKSHEETS = 12;

/** Just the topic, for lists already under a grade heading: "Grade 3 Math Worksheet: Division" -> "Division". */
export const worksheetTopic = (w: Worksheet): string =>
  w.h1.replace(/^(Kindergarten|Grade \d+) (Math )?Worksheet: /, "").replace(/ Worksheet$/, "");

export const WORKSHEET_BY_SLUG: Record<string, Worksheet> = Object.fromEntries(WORKSHEETS.map((w) => [w.slug, w]));

export const WORKSHEETS_HUB = {
  title: "Free Math Worksheets with Answer Keys (PDF) | BasicsTutor",
  h1: "Free math worksheets",
  description: "Free math worksheets for kindergarten to grade 8. Print them with an answer key or play online and collect cards. Counting, fractions, algebra and more.",
  intro: "Kindergarten to grade 8, each with a worked example and an answer key. Print it, or play it online and win a card.",
};
