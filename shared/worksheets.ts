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

export interface Worksheet {
  slug: string;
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

/** "2² × 3 × 5" */
export function primeFactorization(n: number): string {
  const parts: string[] = [];
  const sup = (e: number) => (e === 1 ? "" : String(e).split("").map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]).join(""));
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

// -- The worksheets ------------------------------------------------------------

export const WORKSHEETS: Worksheet[] = [
  {
    slug: "gcf",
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
];

export const WORKSHEET_BY_SLUG: Record<string, Worksheet> = Object.fromEntries(WORKSHEETS.map((w) => [w.slug, w]));

export const WORKSHEETS_HUB = {
  title: "Free Math Worksheets with Answers (Printable) | BasicsTutor",
  h1: "Free printable math worksheets",
  description: "Free printable math worksheets with answer keys: GCF, LCM, prime factorization, grade 6 ratios and fractions, grade 3 multiplication and fractions.",
  intro: "Each worksheet has a short explanation, a worked example, 20 problems and an answer key on its own page. Print it or save it as a PDF. Stuck on a problem? Homework help walks you through it one step at a time.",
};
