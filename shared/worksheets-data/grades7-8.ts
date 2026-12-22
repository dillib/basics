/** Grade 7 and grade 8 worksheets. */
import { comma, frac, gcd, mix, money, part, rng, sheet, signed, sup, unique, type R, type WorksheetInput, type WorksheetProblem } from "./core";

const nz = (r: R, lo: number, hi: number) => { let n = 0; while (!n) n = r.int(lo, hi); return n; };
const neg = (n: number) => (n < 0 ? `(${signed(n)})` : String(n));
/** "+ 5" or "− 5" */
const plus = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);
const coef = (k: number) => (k === 1 ? "" : k === -1 ? "−" : signed(k));

// -- Grade 7 --

function integerOps() {
  const r = rng("g7-integers");
  const make = (op: "+" | "−" | "×" | "÷") => () => {
    let a = nz(r, -15, 15), b = nz(r, -12, 12);
    if (a > 0 && b > 0) return null;
    if (op === "×" || op === "÷") { a = nz(r, -12, 12); b = nz(r, -9, 9); if ((a > 0 && b > 0) || Math.abs(b) === 1) return null; }
    const [x, y, ans] = op === "+" ? [a, b, a + b] : op === "−" ? [a, b, a - b] : op === "×" ? [a, b, a * b] : [a * b, b, a];
    return x === -7 && y === -4 ? null : { q: `${signed(x)} ${op} ${neg(y)} = ?`, a: signed(ans) };
  };
  return [
    part("Add", 3, "none", unique(6, make("+"))),
    part("Subtract", 3, "none", unique(6, make("−"))),
    part("Multiply and divide", 4, "none", [...unique(4, make("×")), ...unique(4, make("÷"))]),
  ];
}

function twoStep() {
  const r = rng("g7-two-step");
  return [
    part("Undo two steps", 2, "work", unique(8, () => { const k = r.int(2, 9), x = nz(r, -9, 12), b = nz(r, -15, 15); return k === 3 && b === 5 ? null : { q: `Solve: ${k}x ${plus(b)} = ${signed(k * x + b)}`, a: `x = ${signed(x)}` }; })),
    part("With division", 2, "work", unique(6, () => { const k = r.int(2, 8), m = nz(r, -8, 9), b = nz(r, -12, 12); return { q: `Solve: x ÷ ${k} ${plus(b)} = ${signed(m + b)}`, a: `x = ${signed(k * m)}` }; })),
    part("With brackets", 2, "work", unique(4, () => { const k = r.int(2, 7), x = nz(r, -6, 10), b = nz(r, -8, 8); return x + b === 0 ? null : { q: `Solve: ${k}(x ${plus(b)}) = ${signed(k * (x + b))}`, a: `x = ${signed(x)}` }; })),
    part("Write an equation, then solve it", 1, "work", mix(2, [
      () => { const f = r.int(3, 9), k = r.int(2, 6), n = r.int(3, 9); return { q: `A taxi charges $${f} plus $${k} per mile. A ride costs $${f + k * n}. How many miles was it?`, a: `${n} miles` }; },
      () => { const w = r.int(5, 20), k = r.int(6, 15), n = r.int(4, 12); return { q: `You have $${w} and save $${k} every week. After how many weeks will you have $${w + k * n}?`, a: `${n} weeks` }; },
    ])),
  ];
}

function percentChange() {
  const r = rng("g7-percents");
  const P = [5, 10, 15, 20, 25, 30, 40, 50] as const;
  return [
    part("Raise or lower by a percent", 2, "work", unique(6, () => { const p = r.pick(P), n = r.int(2, 15) * 20, up = r.int(0, 1); return n === 80 && p === 15 ? null : { q: `${up ? "Increase" : "Decrease"} ${n} by ${p}%.`, a: String(n + ((up ? 1 : -1) * n * p) / 100) }; })),
    part("What was the percent change?", 2, "work", unique(6, () => { const p = r.pick(P), n = r.int(1, 12) * 20, up = r.int(0, 1); return { q: `A value goes from ${n} to ${n + ((up ? 1 : -1) * n * p) / 100}. What is the percent change?`, a: `${p}% ${up ? "increase" : "decrease"}` }; })),
    part("Tax, tips, discounts and interest", 1, "work", mix(6, [
      () => { const p = r.pick([15, 18, 20]), n = r.int(3, 12) * 5; return { q: `A meal costs $${n}. You leave a ${p}% tip. How much do you pay in all?`, a: money(n * 100 + n * p) }; },
      () => { const p = r.pick([10, 20, 25, 30, 40]), n = r.int(3, 15) * 10; return { q: `A coat costs $${n} and is ${p}% off. What is the sale price?`, a: money(n * 100 - n * p) }; },
      () => { const p = r.pick([5, 6, 8]), n = r.int(2, 12) * 25; return { q: `A game costs $${n} plus ${p}% sales tax. What is the total?`, a: money(n * 100 + n * p) }; },
      () => { const p = r.int(2, 6), n = r.int(2, 12) * 100, t = r.int(2, 5); return { q: `You put $${comma(n)} in the bank at ${p}% simple interest a year. How much interest do you earn in ${t} years?`, a: `$${comma((n * p * t) / 100)}` }; },
    ])),
  ];
}

function circles() {
  const r = rng("g7-circles");
  const pi = (hundredths: number) => String(hundredths / 100); // 3.14 × whole number stays exact in hundredths
  const both = (of: "circumference" | "area") => () => {
    const useD = r.int(0, 1), rad = r.int(2, 12);
    if (rad === 5) return null;
    const given = useD ? 2 * rad : rad, name = useD ? "diameter" : "radius";
    return { q: `A circle has a ${name} of ${given} cm. What is its ${of}? Use π ≈ 3.14.`, a: of === "area" ? `${pi(314 * rad * rad)} square cm` : `${pi(314 * 2 * rad)} cm`, art: { kind: "circle" as const, label: `${given} cm`, of: name as "radius" | "diameter" }, prompt: "" };
  };
  return [
    part("Find the circumference (use π ≈ 3.14)", 3, "line", unique(6, both("circumference"))),
    part("Find the area (use π ≈ 3.14)", 3, "line", unique(6, both("area"))),
    part("Word problems (use π ≈ 3.14)", 1, "work", mix(4, [
      () => { const d = r.int(4, 14) * 2; return { q: `A round pool is ${d} feet across. How long is the edge of the pool? Use π ≈ 3.14.`, a: `${pi(314 * d)} feet` }; },
      () => { const d = r.int(3, 9) * 2; return { q: `A pizza is ${d} inches across. What is its area? Use π ≈ 3.14.`, a: `${pi((314 * d * d) / 4)} square inches` }; },
      () => { const d = r.int(12, 30); return { q: `A bike wheel is ${d} inches across. How far does the bike roll in one full turn of the wheel? Use π ≈ 3.14.`, a: `${pi(314 * d)} inches` }; },
      () => { const rad = r.int(3, 11); return { q: `A sprinkler waters everything within ${rad} meters. What area does it water? Use π ≈ 3.14.`, a: `${pi(314 * rad * rad)} square meters` }; },
    ])),
  ];
}

function probability() {
  const r = rng("g7-probability");
  const bag = () => ({ red: r.int(1, 7), blue: r.int(1, 7), green: r.int(1, 7) });
  return [
    part("Marbles in a bag", 1, "line", mix(6, [
      () => { const b = bag(), t = b.red + b.blue + b.green; return { q: `A bag of marbles has ${b.red} red, ${b.blue} blue and ${b.green} green. What is the probability of picking a red marble?`, a: frac(b.red, t) }; },
      () => { const b = bag(), t = b.red + b.blue + b.green; return { q: `A bag of marbles has ${b.red} red, ${b.blue} blue and ${b.green} green. What is the probability of not picking a blue marble?`, a: frac(b.red + b.green, t) }; },
      () => { const b = bag(), t = b.red + b.blue + b.green; return { q: `A bag of marbles has ${b.red} red, ${b.blue} blue and ${b.green} green. What is the probability of picking red or green?`, a: frac(b.red + b.green, t) }; },
    ])),
    part("Roll one number cube (1 to 6)", 2, "line", [
      { q: "You roll a number cube. What is the probability of rolling a 4?", a: "1/6", prompt: "P(rolling a 4)" },
      { q: "You roll a number cube. What is the probability of rolling an even number?", a: "1/2", prompt: "P(an even number)" },
      { q: "You roll a number cube. What is the probability of rolling less than 3?", a: "1/3", prompt: "P(less than 3)" },
      { q: "You roll a number cube. What is the probability of rolling a prime number?", a: "1/2", prompt: "P(a prime number)" },
      { q: "You roll a number cube. What is the probability of rolling a 7?", a: "0", prompt: "P(a 7)" },
      { q: "You roll a number cube. What is the probability of not rolling a 6?", a: "5/6", prompt: "P(not a 6)" },
    ]),
    part("Predict", 1, "work", mix(4, [
      () => { const d = r.pick([4, 5, 8]), k = r.int(5, 20); return { q: `A spinner has ${d} equal parts and one is gold. If you spin ${d * k} times, about how many times should it land on gold?`, a: `about ${k} times` }; },
      () => { const n = r.int(6, 20) * 6; return { q: `You roll a number cube ${n} times. About how many times should you get a 5?`, a: `about ${n / 6} times` }; },
      () => { const p = r.pick([10, 20, 30, 40, 60, 70]); return { q: `The chance of rain is ${p}%. What is the chance it does not rain?`, a: `${100 - p}%` }; },
      () => { const n = r.int(10, 40) * 2; return { q: `You flip a fair coin ${n} times. About how many heads should you get?`, a: `about ${n / 2} heads` }; },
    ])),
  ];
}

function proportions() {
  const r = rng("g7-proportions");
  return [
    part("Solve the proportion", 3, "none", unique(6, () => { const b = r.int(2, 9), a = r.int(1, 9), k = r.int(2, 9); return gcd(a, b) > 1 || a === b || (a === 3 && b === 5) ? null : { q: `${a}/${b} = x/${b * k}. What is x?`, a: String(a * k), prompt: `${a}/${b} = x/${b * k},  x = ?` }; })),
    part("Find the unit rate", 1, "line", mix(6, [
      () => { const k = r.int(3, 12), c = r.int(35, 295); return { q: `${k} pounds of apples cost ${money(c * k)}. What is the price per pound?`, a: `${money(c)} per pound` }; },
      () => { const h = r.int(2, 6), v = r.int(42, 68); return { q: `A car goes ${h * v} miles in ${h} hours. What is its speed in miles per hour?`, a: `${v} miles per hour` }; },
      () => { const m = r.int(3, 9), w = r.int(32, 75); return { q: `Nia types ${m * w} words in ${m} minutes. How many words is that per minute?`, a: `${w} words per minute` }; },
    ])),
    part("Use the proportion", 1, "work", mix(4, [
      () => { const c = r.int(5, 25), k = r.int(3, 9); return { q: `On a map, 1 inch stands for ${c} miles. Two towns are ${k} inches apart on the map. How far apart are they really?`, a: `${c * k} miles` }; },
      () => { const a = r.int(2, 5), b = r.int(3, 8), k = r.int(3, 7); return gcd(a, b) > 1 ? null : { q: `A paint mix uses ${a} cups of blue for every ${b} cups of white. How much blue goes with ${b * k} cups of white?`, a: `${a * k} cups` }; },
      () => { const k = r.int(2, 5), c = r.int(3, 9), n = r.int(6, 12); return { q: `${k} tickets cost $${k * c}. How much do ${n} tickets cost at the same price?`, a: `$${n * c}` }; },
      () => { const h = r.int(4, 6), s = r.int(2, 4), k = r.int(4, 12); return { q: `A ${h}-foot post casts a ${s}-foot shadow. At the same time a tree casts a ${s * k}-foot shadow. How tall is the tree?`, a: `${h * k} feet` }; },
    ])),
  ];
}

// -- Grade 8 --

function exponents() {
  const r = rng("g8-exponents");
  const base = () => r.pick(["x", "y", "2", "3", "5", "7", "10"] as const);
  return [
    part("Multiply: add the exponents", 3, "none", unique(6, () => { const b = base(), m = r.int(2, 9), n = r.int(2, 9); return { q: `Write ${b}${sup(m)} × ${b}${sup(n)} as a single power.`, a: `${b}${sup(m + n)}`, prompt: `${b}${sup(m)} × ${b}${sup(n)} = ?` }; })),
    part("Divide: subtract the exponents", 3, "none", unique(6, () => { const b = base(), n = r.int(2, 7), m = n + r.int(2, 6); return { q: `Write ${b}${sup(m)} ÷ ${b}${sup(n)} as a single power.`, a: `${b}${sup(m - n)}`, prompt: `${b}${sup(m)} ÷ ${b}${sup(n)} = ?` }; })),
    part("A power of a power: multiply", 4, "none", unique(4, () => { const b = base(), m = r.int(2, 5), n = r.int(2, 5); return { q: `Write (${b}${sup(m)})${sup(n)} as a single power.`, a: `${b}${sup(m * n)}`, prompt: `(${b}${sup(m)})${sup(n)} = ?` }; })),
    part("Zero and negative exponents", 4, "none", [
      ...unique(1, () => { const b = r.int(2, 20); return { q: `Evaluate ${b}⁰.`, a: "1", prompt: `${b}⁰ = ?` }; }),
      ...unique(3, () => { const b = r.int(2, 6), e = r.int(1, 3); return b ** e > 125 ? null : { q: `Write ${b}${e === 1 ? "⁻¹" : sup(-e)} as a fraction.`, a: `1/${b ** e}`, prompt: `${b}${e === 1 ? "⁻¹" : sup(-e)} = ?` }; }),
    ]),
  ];
}

function scientific() {
  const r = rng("g8-scientific-notation");
  const pow = (e: number) => (e === 1 ? "10" : `10${sup(e)}`);
  const plain = (d: number, e: number) => (e > 0 ? comma(d * 10 ** (e - 1)) : `0.${"0".repeat(-e - 1)}${d}`); // d = two digits, value d/10 × 10^e
  const pick = () => { const d = r.int(11, 99), e = r.int(0, 1) ? r.int(3, 8) : -r.int(2, 6); return d % 10 ? { d, e } : null; };
  return [
    part("Write in scientific notation", 2, "line", unique(6, () => { const t = pick(); return !t || (t.d === 47 && t.e === 5) ? null : { q: `Write ${plain(t.d, t.e)} in scientific notation.`, a: `${t.d / 10} × ${pow(t.e)}`, prompt: plain(t.d, t.e) }; })),
    part("Write as an ordinary number", 2, "line", unique(6, () => { const t = pick(); return t && { q: `Write ${t.d / 10} × ${pow(t.e)} as an ordinary number.`, a: plain(t.d, t.e), prompt: `${t.d / 10} × ${pow(t.e)}` }; })),
    part("Which is greater?", 2, "none", unique(4, () => { const s = pick(), t = pick(); if (!s || !t || s.e === t.e) return null; const [x, y] = [`${s.d / 10} × ${pow(s.e)}`, `${t.d / 10} × ${pow(t.e)}`]; return { q: `Which is greater: ${x} or ${y}?`, a: s.e > t.e ? x : y, prompt: `${x}   or   ${y}` }; })),
    part("Multiply", 2, "work", unique(4, () => { const a = r.int(2, 4), b = r.int(2, 4), m = r.int(2, 6), n = r.int(2, 6); return a * b >= 10 ? null : { q: `Multiply (${a} × ${pow(m)}) × (${b} × ${pow(n)}). Give the answer in scientific notation.`, a: `${a * b} × ${pow(m + n)}`, prompt: `(${a} × ${pow(m)}) × (${b} × ${pow(n)})` }; })),
  ];
}

function multiStep() {
  const r = rng("g8-equations");
  return [
    part("x on both sides", 2, "work", unique(8, () => { const x = nz(r, -8, 10), b = r.int(1, 6), a = b + r.int(1, 6), c = nz(r, -12, 12), d = (a - b) * x + c; return !d || (a === 5 && b === 2) ? null : { q: `Solve: ${coef(a)}x ${plus(c)} = ${coef(b)}x ${plus(d)}`, a: `x = ${signed(x)}` }; })),
    part("Clear the brackets first", 2, "work", unique(6, () => { const x = nz(r, -6, 9), k = r.int(2, 6), c = nz(r, -7, 7), b = r.int(1, 7), d = k * (x + c) - b * x; return b === k || !d ? null : { q: `Solve: ${k}(x ${plus(c)}) = ${coef(b)}x ${plus(d)}`, a: `x = ${signed(x)}` }; })),
    part("One, none or every number?", 1, "work", [
      ...unique(1, () => { const a = r.int(2, 9), c = r.int(1, 9), d = r.int(1, 9); return c === d ? null : { q: `How many solutions does ${a}x + ${c} = ${a}x + ${d} have?`, a: "none (the x terms cancel and leave something false)" }; }),
      ...unique(1, () => { const k = r.int(2, 6), c = r.int(1, 9); return { q: `How many solutions does ${k}(x + ${c}) = ${k}x + ${k * c} have?`, a: "every number works (both sides are the same)" }; }),
    ]),
    part("Word problems", 1, "work", mix(2, [
      () => { const x = r.int(3, 12), k1 = r.int(5, 9), k2 = r.int(2, 4), f2 = (k1 - k2) * x; return { q: `Gym A charges $${k1} a visit. Gym B charges $${f2} to join plus $${k2} a visit. After how many visits do they cost the same?`, a: `${x} visits` }; },
      () => { const x = r.int(4, 15), k = r.int(3, 8); return { q: `A number times ${k} is the same as the number plus ${(k - 1) * x}. What is the number?`, a: String(x) }; },
    ])),
  ];
}

function slope() {
  const r = rng("g8-slope");
  const S: [number, number][] = [[1, 2], [2, 1], [1, 1], [3, 2], [-1, 1], [-1, 2], [-2, 1], [2, 3], [3, 1], [-3, 2]];
  const line = (m: string, b: number) => `y = ${m === "1" ? "" : m === "−1" ? "−" : m.includes("/") ? `(${m})` : m}x ${plus(b)}`;
  const text = (n: number, d: number) => (n < 0 ? `−${frac(-n, d)}` : frac(n, d));
  return [
    part("Find the slope of the line", 3, "line", unique(6, () => {
      const [n, d] = r.pick(S), x = r.int(0, 3), y = n > 0 ? r.int(0, 3) : r.int(5, 8);
      const p: [number, number][] = [[x, y], [x + 2 * d, y + 2 * n]];
      return p[1][1] < 0 || p[1][1] > 10 || p[1][0] > 10 ? null : { q: `What is the slope of the line through (${p[0].join(", ")}) and (${p[1].join(", ")})?`, a: text(n, d), art: { kind: "plane", points: p, line: true, lo: 0, hi: 10 }, prompt: "" };
    })),
    part("Slope from two points", 2, "work", unique(6, () => { const [n, d] = r.pick(S), k = r.int(1, 3), x = nz(r, -6, 5), y = nz(r, -6, 6); return { q: `Find the slope between (${signed(x)}, ${signed(y)}) and (${signed(x + d * k)}, ${signed(y + n * k)}).`, a: text(n, d) }; })),
    part("Slope and y-intercept from an equation", 2, "line", unique(4, () => { const [n, d] = r.pick(S), b = nz(r, -9, 9), m = text(n, d); return { q: `What are the slope and y-intercept of ${line(m, b)}?`, a: `slope ${m}, y-intercept ${signed(b)}`, prompt: line(m, b) }; })),
    part("Write the equation", 1, "line", unique(4, () => { const [n, d] = r.pick(S), b = nz(r, -9, 9), m = text(n, d); return { q: `Write the equation of the line with slope ${m} and y-intercept ${signed(b)}.`, a: line(m, b) }; })),
  ];
}

const TRIPLES: [number, number, number][] = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 15, 17], [12, 16, 20], [7, 24, 25], [15, 20, 25], [10, 24, 26], [20, 21, 29], [18, 24, 30], [9, 40, 41]];
function pythagoras() {
  const r = rng("g8-pythagorean");
  const t = () => { const [a, b, c] = r.pick(TRIPLES.slice(1)); return r.int(0, 1) ? [a, b, c] : [b, a, c]; };
  return [
    part("Find the longest side", 3, "line", unique(6, () => { const [a, b, c] = t(); return { q: `A right triangle has short sides ${a} and ${b}. How long is the longest side?`, a: String(c), art: { kind: "right", a: String(a), b: String(b), c: "?" }, prompt: "" }; })),
    part("Find the missing short side", 3, "line", unique(6, () => { const [a, b, c] = t(); return { q: `A right triangle has one short side of ${b} and a longest side of ${c}. How long is the other short side?`, a: String(a), art: { kind: "right", a: "?", b: String(b), c: String(c) }, prompt: "" }; })),
    part("Is it a right triangle?", 2, "work", mix(4, [0, 1].map((off) => () => { const [a, b, c] = r.pick(TRIPLES); return { q: `A triangle has sides ${a}, ${b} and ${c + off}. Is it a right triangle?`, a: off ? "no" : "yes" }; }))),
    part("Word problems", 1, "work", mix(4, [
      () => { const [a, b, c] = t(); return { q: `A ladder's foot is ${Math.min(a, b)} feet from a wall and its top touches the wall ${Math.max(a, b)} feet up. How long is the ladder?`, a: `${c} feet` }; },
      () => { const [a, b, c] = t(); return { q: `You walk ${a} blocks north and ${b} blocks east. How far are you from the start in a straight line?`, a: `${c} blocks` }; },
      () => { const [a, b, c] = t(); return { q: `A screen is ${Math.max(a, b)} inches wide and ${Math.min(a, b)} inches tall. How long is its diagonal?`, a: `${c} inches` }; },
      () => { const [a, b, c] = t(); return { q: `A ${c}-foot wire runs from the top of a pole to a point on the ground ${Math.min(a, b)} feet from its base. How tall is the pole?`, a: `${Math.max(a, b)} feet` }; },
    ])),
  ];
}

function systems() {
  const r = rng("g8-systems");
  const xy = (x: number, y: number) => `(${signed(x)}, ${signed(y)})`;
  const term = (k: number, v: string, first = false) => (first ? `${coef(k)}${v}` : `${k < 0 ? "−" : "+"} ${Math.abs(k) === 1 ? "" : Math.abs(k)}${v}`);
  return [
    part("Substitute", 2, "work", unique(6, () => { const x = nz(r, -5, 8), k = r.int(2, 4), b = nz(r, -9, 9), y = k * x + b, a = r.int(1, 3), c = a * x + y; return x === 2 && y === 5 ? null : { q: `Solve: y = ${k}x ${plus(b)} and ${term(a, "x", true)} + y = ${signed(c)}`, a: xy(x, y) }; })),
    part("Add or subtract the equations", 2, "work", unique(6, () => { const x = nz(r, -6, 9), y = nz(r, -6, 9), a = r.int(1, 4), b = r.int(1, 4), c = r.int(1, 4); return a + c === 0 ? null : { q: `Solve: ${term(a, "x", true)} ${term(b, "y")} = ${signed(a * x + b * y)} and ${term(c, "x", true)} ${term(-b, "y")} = ${signed(c * x - b * y)}`, a: xy(x, y) }; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const a = r.int(5, 30), b = r.int(2, a - 1); return { q: `Two numbers add to ${a + b} and differ by ${a - b}. What are the two numbers?`, a: `${a} and ${b}` }; },
      () => { const a = r.int(10, 60), c = r.int(10, 60); return { q: `A show sold ${a + c} tickets for $${a * 10 + c * 6}. Adult tickets cost $10 and child tickets cost $6. How many of each were sold?`, a: `${a} adult, ${c} child` }; },
      () => { const h = r.int(3, 15), c = r.int(3, 15); return { q: `A farm has ${h + c} hens and cows with ${2 * h + 4 * c} legs in all. How many of each are there?`, a: `${h} hens, ${c} cows` }; },
      () => { const q = r.int(3, 14), d = r.int(3, 14); return { q: `A jar holds ${q + d} coins, all quarters and dimes, worth ${money(q * 25 + d * 10)}. How many of each are there?`, a: `${q} quarters, ${d} dimes` }; },
    ])),
  ];
}

export const GRADES_7_8: WorksheetInput[] = [
  sheet(7, "integer-operations", "Operations with Negative Numbers", {
    short: "Integers", make: integerOps,
    description: "Free printable grade 7 integers worksheet: add, subtract, multiply and divide negative numbers. 20 problems with a worked example and answer key.",
    shortAnswer: "Subtracting a negative is the same as adding. When you multiply or divide, two signs the same give a positive and two different signs give a negative.",
    steps: ["Adding: move right for positive, left for negative.", "Subtracting: change it to adding the opposite.", "Multiplying and dividing: same signs positive, different signs negative."],
    example: { q: "−7 − (−4) = ?", work: ["Subtracting −4 is the same as adding 4", "−7 + 4 = −3"], a: "−3" },
  }),
  sheet(7, "two-step-equations", "Two-Step Equations", {
    make: twoStep,
    description: "Free printable grade 7 two-step equations worksheet: solve equations with division, brackets and negatives, plus word problems. With answer key.",
    shortAnswer: "Undo the steps in reverse order. If x was multiplied and then had something added, subtract first and then divide.",
    steps: ["Undo the adding or subtracting first, on both sides.", "Then undo the multiplying or dividing.", "Put your answer back in to check."],
    example: { q: "Solve: 3x + 5 = 20", work: ["Subtract 5 from both sides: 3x = 15", "Divide both sides by 3"], a: "x = 5" },
  }),
  sheet(7, "percent-change", "Percent Change, Tax and Tips", {
    short: "Percent Change", make: percentChange,
    description: "Free printable grade 7 percents worksheet: percent increase and decrease, sales tax, tips, discounts and simple interest. With answer key.",
    shortAnswer: "Percent change compares how much something changed with where it started: change ÷ original × 100.",
    steps: ["Find the percent of the original amount.", "Increase: add it on. Decrease: take it off.", "For percent change: change ÷ original × 100."],
    example: { q: "Decrease 80 by 15%.", work: ["10% of 80 is 8 and 5% is 4, so 15% is 12", "80 − 12 = 68"], a: "68" },
  }),
  sheet(7, "circles", "Area and Circumference of Circles", {
    short: "Circles", make: circles,
    description: "Free printable grade 7 circles worksheet: find circumference and area from the radius or diameter, with diagrams, word problems and an answer key.",
    shortAnswer: "Circumference is the distance around: π × diameter. Area is the space inside: π × radius × radius.",
    steps: ["Check whether you have the radius or the diameter. The diameter is twice the radius.", "Circumference = π × diameter.", "Area = π × radius × radius."],
    example: { q: "A circle has a radius of 5 cm. What is its area? Use π ≈ 3.14.", work: ["Radius × radius: 5 × 5 = 25", "3.14 × 25 = 78.5"], a: "78.5 square cm" },
  }),
  sheet(7, "probability", "Probability", {
    make: probability,
    description: "Free printable grade 7 probability worksheet: marbles, number cubes and predictions, with a clear method and an answer key.",
    shortAnswer: "Probability is the number of ways you want divided by the number of ways possible. It runs from 0 (impossible) to 1 (certain).",
    steps: ["Count all the possible outcomes.", "Count the outcomes you want.", "Write wanted / possible and simplify."],
    example: { q: "A bag has 3 red and 5 blue marbles. What is the probability of picking red?", work: ["Possible: 3 + 5 = 8 marbles", "Wanted: 3 red"], a: "3/8" },
  }),
  sheet(7, "proportions", "Proportions and Unit Rates", {
    short: "Proportions", make: proportions,
    description: "Free printable grade 7 proportions worksheet: solve proportions, find unit rates and use map scales and recipes. With answer key.",
    shortAnswer: "In a proportion two ratios are equal, so both parts scale by the same number. A unit rate is the amount for exactly one.",
    steps: ["Find what one part was multiplied by.", "Multiply the other part by the same number.", "For a unit rate, divide the total by how many."],
    example: { q: "3/5 = x/35. What is x?", work: ["5 × 7 = 35", "So x = 3 × 7"], a: "21" },
  }),
  sheet(8, "exponents", "Laws of Exponents", {
    short: "Exponents", make: exponents,
    description: "Free printable grade 8 exponents worksheet: multiply and divide powers, a power of a power, zero and negative exponents. With answer key.",
    shortAnswer: "With the same base: multiplying adds the exponents, dividing subtracts them, and a power of a power multiplies them.",
    steps: ["Check the bases are the same.", "× means add exponents. ÷ means subtract. A power of a power means multiply.", "Anything (except 0) to the power 0 is 1, and a negative exponent means one over."],
    example: { q: "Write 4³ × 4² as a single power.", work: ["4³ is 4 × 4 × 4 and 4² is 4 × 4", "That's five 4s multiplied: 3 + 2 = 5"], a: "4⁵" },
  }),
  sheet(8, "scientific-notation", "Scientific Notation", {
    make: scientific,
    description: "Free printable grade 8 scientific notation worksheet: convert both ways, compare and multiply very large and very small numbers. With answer key.",
    shortAnswer: "Scientific notation writes a number as something from 1 up to 10, times a power of ten. 470,000 = 4.7 × 10⁵.",
    steps: ["Put the point after the first digit that isn't 0.", "Count how many places it moved. That's the exponent.", "Big number: positive exponent. Smaller than 1: negative exponent."],
    example: { q: "Write 470,000 in scientific notation.", work: ["Put the point after the 4: 4.7", "It moved 5 places, and the number is big"], a: "4.7 × 10⁵" },
  }),
  sheet(8, "linear-equations", "Equations with x on Both Sides", {
    short: "Linear Equations", make: multiStep,
    description: "Free printable grade 8 linear equations worksheet: x on both sides, brackets, no solution or every number, and word problems. With answer key.",
    shortAnswer: "Get all the x terms on one side and all the plain numbers on the other, then divide. Whatever you do to one side, do to the other.",
    steps: ["Multiply out any brackets.", "Move the smaller x term by subtracting it from both sides.", "Move the plain number, then divide."],
    example: { q: "Solve: 5x + 3 = 2x + 15", work: ["Subtract 2x: 3x + 3 = 15", "Subtract 3: 3x = 12", "Divide by 3"], a: "x = 4" },
  }),
  sheet(8, "slope", "Slope and Linear Graphs", {
    short: "Slope", make: slope,
    description: "Free printable grade 8 slope worksheet: find slope from a graph, from two points and from an equation, and write y = mx + b. With answer key.",
    shortAnswer: "Slope tells how steep a line is: how far it goes up for each step across. It is rise ÷ run. In y = mx + b, m is the slope and b is where the line crosses the y-axis.",
    steps: ["Pick two points on the line.", "Rise: subtract the y values. Run: subtract the x values in the same order.", "Divide rise by run. Downhill lines have a negative slope."],
    example: { q: "Find the slope between (1, 2) and (3, 8).", work: ["Rise: 8 − 2 = 6", "Run: 3 − 1 = 2", "6 ÷ 2 = 3"], a: "3" },
  }),
  sheet(8, "pythagorean-theorem", "The Pythagorean Theorem", {
    short: "Pythagorean Theorem", make: pythagoras,
    description: "Free printable grade 8 Pythagorean theorem worksheet: find missing sides from diagrams, test for right triangles and solve word problems. With answers.",
    shortAnswer: "In a right triangle, the squares of the two short sides add up to the square of the longest side: a² + b² = c².",
    steps: ["Find the longest side. It is opposite the right angle.", "Longest side missing: square the short sides, add, take the square root.", "Short side missing: subtract instead of adding."],
    example: { q: "A right triangle has short sides 3 and 4. How long is the longest side?", work: ["3² + 4² = 9 + 16 = 25", "√25 = 5"], a: "5" },
  }),
  sheet(8, "systems-of-equations", "Systems of Equations", {
    make: systems,
    description: "Free printable grade 8 systems of equations worksheet: substitution, adding equations and word problems. With a worked example and answer key.",
    shortAnswer: "A system is two equations that must both be true. Combine them to get rid of one letter, solve for the other, then put it back.",
    steps: ["If one equation says y = something, put that in the other equation.", "If a letter has opposite amounts, add the equations so it disappears.", "Solve, then put your answer back to find the other letter."],
    example: { q: "Solve: y = 2x + 1 and x + y = 7", work: ["Put 2x + 1 in for y: x + 2x + 1 = 7", "3x = 6, so x = 2", "y = 2 × 2 + 1 = 5"], a: "(2, 5)" },
  }),
];
