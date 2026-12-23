/**
 * Turns a worksheet into a ten-question game, and checks the answers.
 * Every question comes from the same generators as the printed sheet, so the
 * game never asks anything the answer key doesn't cover. No AI, no server.
 * Used by client/src/components/WorksheetGame.tsx.
 */
import { gcd, rng, type R, type WorksheetProblem } from "./core";
import type { Worksheet } from "../worksheets";

export const ROUND = 10;

export type PlayQuestion = WorksheetProblem & (
  | { kind: "choice"; choices: string[]; right: string }
  | { kind: "type"; form: "number" | "time" | "pair" | "ratio" | "remainder"; before: string; after: string }
);

/** What to say when a typed answer can't be read. */
export const TYPE_LIKE = { time: "Type the time like 3:30", pair: "Type it like 2, 5", ratio: "Type it like 2:3", remainder: "Type it like 12 R 3", number: "Type a number" } as const;

/** How many of the ten earns each star. One star wins the card. */
export function starsFor(score: number): 0 | 1 | 2 | 3 {
  return score >= 10 ? 3 : score >= 9 ? 2 : score >= 7 ? 1 : 0;
}

// -- Reading numbers -----------------------------------------------------------

const plain = (s: string) => s.replace(/[−–]/g, "-").replace(/,(?=\d{3}(\D|$))/g, "").trim();

/** "1 1/2", "3/2", "$4.50" or "-7" as a number; NaN when it isn't one. */
export function toNumber(s: string): number {
  const m = plain(s).replace(/\s*([/:])\s*/g, "$1").match(/^(-?)\s*\$?\s*(?:(\d+)\s+)?(\d*\.?\d+)(?:\/(\d+))?$/);
  if (!m || (m[2] && !m[4])) return NaN;
  const v = (Number(m[2] ?? 0) + Number(m[3]) / Number(m[4] ?? 1)) * (m[1] ? -1 : 1);
  return Number.isFinite(v) ? v : NaN;
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const NUM = String.raw`[−-]?(?:\d+ \d+\/\d+|\d+\/\d+|[\d,]*\.?\d+)`;
/** An answer that is one number, with or without a unit: "about 5 times", "$1.88 per pound", "x = −4", "3/2 = 1 1/2". */
const ONE_NUMBER = new RegExp(String.raw`^(about |[a-z] = )?(\$)?(${NUM})(?: = ${NUM})?([¢%°]?(?: [a-zA-Z]+)*)$`);
/** Drops a note after the answer: "9 kits (2 pencils in each)" -> "9 kits". */
const bare = (a: string) => a.replace(/ \([^)]*\)$/, "").replace(/^(\d+ (feet|units)) by \1$/, "$1");

// -- Choices ---------------------------------------------------------------------

function shuffle<T>(r: R, xs: T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = r.int(0, i); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** The two or more things a question asks you to choose between, or null. */
function fixedChoices(p: WorksheetProblem): string[] | null {
  if (/^Which group has/.test(p.q)) return ["A", "B"];
  if (/odd or even\?$/.test(p.q)) return ["odd", "even"];
  if (/prime or composite\?$/.test(p.q)) return ["prime", "composite"];
  if (/^True or false/.test(p.q)) return ["true", "false"];
  if (/acute, right or obtuse\?$/.test(p.q)) return ["acute", "right", "obtuse"];
  if (/^Compare /.test(p.q)) return ["<", "=", ">"];
  if (/^How many solutions/.test(p.q)) return ["none", "one", "every number"];
  if (/Is it a right triangle\?$/.test(p.q)) return ["yes", "no"];
  const m = p.q.match(/^Which (?:number |temperature )?is (?:greater|colder): (.+) or (.+)\?$/);
  return m && [m[1], m[2]];
}

/** What an answer looks like with its numbers taken out, so wrong choices match its shape. */
const shapeOf = (a: string) => a.replace(/^[a-z ]+$/, "words").replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, "").replace(/−/g, "").replace(/\d+(\.\d+)?(\/\d+)?/g, "#").replace(/# × #( × #)*/g, "#").replace(/#(, #)+/g, "#").replace(/ [+] /g, " ± ");

const UP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const fromUp = (s: string) => Number(Array.from(s).map((c) => (c === "⁻" ? "-" : UP.indexOf(c))).join(""));
const toUp = (n: number) => Array.from(String(n)).map((c) => (c === "-" ? "⁻" : UP[Number(c)])).join("");

/** Three wrong answers that look like the right one, or null when we can't make fair ones. */
function wrongAnswers(r: R, p: WorksheetProblem, others: WorksheetProblem[]): string[] | null {
  const a = p.a;
  const keep = (xs: string[]) => { const out = Array.from(new Set(xs)).filter((x) => x !== a); return out.length >= 3 ? out.slice(0, 3) : null; };
  // Powers: the usual mistakes are in the exponent.
  if (/single power|scientific notation/.test(p.q)) {
    const m = a.match(/^(.*?)([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/);
    if (!m) return null;
    const e = fromUp(m[2]);
    const given = (p.q.match(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g) ?? []).map(fromUp);
    const guesses = given.length === 2 ? [given[0] * given[1], given[0] + given[1], Math.abs(given[0] - given[1])] : [-e];
    return keep([...guesses, e + 1, e - 1, e + 2].filter((n) => n > 1 || (n < 0 && e < 0) || /scientific/.test(p.q)).map((n) => m[1] + toUp(n)));
  }
  if (/in order/.test(p.q)) {
    const xs = a.split(", ");
    const byAbs = [...xs].sort((x, y) => Math.abs(toNumber(x)) - Math.abs(toNumber(y)));
    const swap = [...xs]; [swap[0], swap[1]] = [swap[1], swap[0]];
    const swap2 = [...xs]; [swap2[1], swap2[2]] = [swap2[2], swap2[1]];
    return keep([byAbs, [...xs].reverse(), swap, swap2].map((x) => x.join(", ")));
  }
  // Change one number: "4(2x + 7)" -> "4(2x + 8)", "30 and 7" -> "29 and 7".
  if (/^\d+\(|^\d+ and \d+$|^\d+ \w+, \d+ \w+$|^\([−\d]+, [−\d]+\)$/.test(a)) {
    const spots = Array.from(a.matchAll(/\d+/g));
    return keep(Array.from({ length: 12 }, () => {
      const s = r.pick(spots), n = Number(s[0]) + r.pick([1, -1, 2] as const);
      return n < 1 ? a : a.slice(0, s.index) + n + a.slice(s.index! + s[0].length);
    }).filter((x) => !/−0|(^|\D)1x/.test(x)));
  }
  const change = a.match(/^(\d+)% (increase|decrease)$/);
  if (change) {
    const n = Number(change[1]), off = r.pick([5, 10] as const), other = change[2] === "increase" ? "decrease" : "increase";
    return [`${n}% ${other}`, `${n + off}% ${change[2]}`, `${n + off}% ${other}`];
  }
  const alike = shuffle(r, others.map((o) => o.a)).filter((x) => shapeOf(x) === shapeOf(a));
  return keep(alike);
}

/** A problem as a game question, or null if it needs a person to mark it. */
export function toQuestion(r: R, p: WorksheetProblem, others: WorksheetProblem[]): PlayQuestion | null {
  const fixed = fixedChoices(p);
  if (fixed) {
    const right = /^Compare/.test(p.q) ? fixed.find((c) => p.a.includes(` ${c} `)) : fixed.find((c) => c === p.a || p.a.startsWith(`${c} `));
    return right ? { ...p, kind: "choice", choices: fixed, right } : null;
  }
  const a = bare(p.a);
  const type = (form: "number" | "time" | "pair" | "ratio" | "remainder", before = "", after = ""): PlayQuestion => ({ ...p, kind: "type", form, before, after });
  if (/^\d+:\d\d$/.test(a) && /time/.test(p.q)) return type("time");
  if (/^\d+:\d+$/.test(a)) return type("ratio");
  if (/^\d+ R \d+$/.test(a)) return type("remainder");
  if (/^\(\d+, \d+\)$/.test(a) && !/^Solve/.test(p.q)) return type("pair");
  const m = a.match(ONE_NUMBER);
  if (m && !/(increase|decrease)$/.test(a)) return type("number", (m[1] ?? "") + (m[2] ?? ""), m[4].trim());
  if (/^No\.|^the one/.test(a) || a.length > 60) return null;
  const wrong = wrongAnswers(r, p, others);
  return wrong && { ...p, kind: "choice", choices: shuffle(r, [p.a, ...wrong]), right: p.a };
}

/** Ten questions (or `size`) from a sheet, easy to hard, with every section represented. `more` tops up short sheets. */
export function makeRound(w: Worksheet, version: number, more: () => Worksheet, size = ROUND): PlayQuestion[] {
  const r = rng(`play-${w.slug}-${version}`);
  const read = (s: Worksheet) => s.parts.map((p) => shuffle(r, p.problems).map((x) => toQuestion(r, x, p.problems)).filter((x): x is PlayQuestion => !!x));
  const first = read(w), extra = read(more());
  const queues = first.map((xs, i) => [...xs, ...extra[i]]);
  const taken: PlayQuestion[][] = queues.map(() => []);
  const seen = new Set<string>();
  for (let n = 0; n < size && queues.some((q) => q.length);) {
    for (let i = 0; i < queues.length && n < size; i++) {
      let next = queues[i].shift();
      while (next && seen.has(next.q)) next = queues[i].shift();
      if (next) { seen.add(next.q); taken[i].push(next); n++; }
    }
  }
  return taken.flat();
}

// -- Marking -----------------------------------------------------------------------

const two = (s: string) => (plain(s).match(/-?\d+/g) ?? []).map(Number);

/** "simplify": the right amount, but the question wants it in simplest form. "unreadable": not an answer yet. */
export function mark(q: PlayQuestion, input: string): "right" | "wrong" | "simplify" | "unreadable" {
  if (q.kind === "choice") return input === q.right ? "right" : "wrong";
  const want = bare(q.a), got = bare(input.trim());
  if (!got) return "unreadable";
  if (q.form !== "number") {
    const g = two(got), a = two(want);
    if (g.length !== 2) return q.form === "remainder" && g.length === 1 ? "wrong" : "unreadable";
    if (g[0] === a[0] && g[1] === a[1]) return "right";
    return q.form === "ratio" && g[0] * a[1] === g[1] * a[0] ? "simplify" : "wrong";
  }
  // Take off a unit or "x =" the reader typed as well.
  const cleaned = plain(got).toLowerCase().replace(/^about\s+/, "").replace(/^[a-z]\s*=\s*/, "").replace(/\s*(¢|%|°|[a-z][a-z .]*[a-z²³]?)$/, "");
  let v = toNumber(cleaned);
  if (Number.isNaN(v)) return "unreadable";
  if (q.after.startsWith("¢") && cleaned.includes("$")) v *= 100;
  const m = want.match(ONE_NUMBER)!;
  if (!near(v, toNumber(m[3]))) return "wrong";
  const f = cleaned.match(/^-?(\d+)\/(\d+)$/);
  return /simplest form/.test(q.q) && (!f || gcd(Number(f[1]), Number(f[2])) !== 1) ? "simplify" : "right";
}

/** The symbols a round's keypad needs besides the digits. */
export function keysFor(qs: PlayQuestion[]): string[] {
  const typed = qs.filter((q) => q.kind === "type");
  const has = (test: (q: PlayQuestion) => boolean) => typed.some(test);
  const form = (f: string) => has((q) => q.kind === "type" && q.form === f);
  const number = (re: RegExp) => has((q) => q.kind === "type" && q.form === "number" && re.test(bare(q.a)));
  return [
    ...(number(/−/) ? ["−"] : []), ...(number(/\d\.\d/) ? ["."] : []), ...(number(/\//) ? ["/"] : []),
    ...(form("time") || form("ratio") ? [":"] : []), ...(form("pair") ? [","] : []), ...(form("remainder") ? ["R"] : []),
  ];
}
