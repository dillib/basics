/** Grade 4 and grade 5 worksheets. */
import { comma, dec, frac, fracWithMixed, gcd, isPrime, mix, money, part, rng, sample, sheet, unique, type WorksheetInput, type WorksheetProblem } from "./core";

const stack = (a: number | string, op: string, b: number | string, ans: string): WorksheetProblem => ({ q: `${a} ${op} ${b} = ?`, a: ans, art: { kind: "stack", top: String(a), bottom: String(b), op }, prompt: "" });
const factorsOf = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);

// -- Grade 4 --

function multiDigit() {
  const r = rng("g4-multiplication");
  return [
    part("Multiply by one digit", 4, "work", [
      ...unique(4, () => { const a = r.int(23, 98), b = r.int(3, 9); return a % 10 ? stack(a, "×", b, comma(a * b)) : null; }),
      ...unique(4, () => { const a = r.int(124, 879), b = r.int(3, 9); return stack(a, "×", b, comma(a * b)); }),
    ]),
    part("Multiply by two digits", 4, "work", unique(8, () => { const a = r.int(13, 89), b = r.int(12, 68); return a % 10 === 0 || b % 10 === 0 || (a === 34 && b === 26) ? null : stack(a, "×", b, comma(a * b)); })),
    part("Word problems", 1, "work", mix(4, [
      () => { const a = r.int(14, 36), b = r.int(12, 28); return { q: `A theater has ${a} rows with ${b} seats in each row. How many seats are there?`, a: `${comma(a * b)} seats` }; },
      () => { const a = r.int(125, 365), b = r.int(3, 7); return { q: `A truck drives ${a} miles a day for ${b} days. How many miles does it drive?`, a: `${comma(a * b)} miles` }; },
      () => { const a = r.int(12, 24), b = r.int(15, 45); return { q: `A school buys ${a} boxes of markers. Each box has ${b} markers. How many markers is that?`, a: `${comma(a * b)} markers` }; },
      () => { const a = r.int(3, 6), b = r.int(18, 42), c = r.int(11, 60); return { q: `A baker fills ${a} trays with ${b} rolls each and has ${c} rolls left over. How many rolls did the baker make?`, a: `${comma(a * b + c)} rolls` }; },
    ])),
  ];
}

function longDivision() {
  const r = rng("g4-long-division");
  const div = (n: number, d: number): WorksheetProblem => ({ q: `${n} ÷ ${d} = ?`, a: n % d ? `${Math.floor(n / d)} R ${n % d}` : String(n / d), art: { kind: "longdiv", n, d }, prompt: "" });
  return [
    part("No remainder", 4, "work", unique(8, () => { const d = r.int(3, 9), k = r.int(12, 98); return d * k === 96 ? null : div(d * k, d); })),
    part("With a remainder", 4, "work", unique(8, () => { const d = r.int(3, 9), n = r.int(50, 899); return n % d && n >= d * 10 ? div(n, d) : null; })),
    part("What does the remainder mean?", 1, "work", mix(4, [
      () => { const d = r.int(4, 8), n = r.int(50, 99); return n % d ? { q: `${n} students ride in vans that hold ${d} each. How many vans are needed so everyone has a seat?`, a: `${Math.ceil(n / d)} vans` } : null; },
      () => { const d = r.int(6, 9), n = r.int(70, 160); return n % d ? { q: `A baker packs ${n} cookies into boxes of ${d}. How many full boxes can the baker make?`, a: `${Math.floor(n / d)} full boxes` } : null; },
      () => { const d = r.int(3, 8), n = r.int(60, 140); return n % d ? { q: `${n} trading cards are shared equally among ${d} friends. How many cards are left over?`, a: `${n % d} left over` } : null; },
      () => { const d = r.int(4, 9), k = r.int(13, 45); return { q: `A ribbon ${d * k} cm long is cut into ${d} equal pieces. How long is each piece?`, a: `${k} cm` }; },
    ])),
  ];
}

function equivalentFractions() {
  const r = rng("g4-equivalent-fractions");
  const base = (max = 6) => { const d = r.int(2, max), n = r.int(1, d - 1); return gcd(n, d) === 1 ? [n, d] : null; };
  return [
    part("Shade the same amount", 2, "none", unique(4, () => {
      const f = base(4), k = r.int(2, 3); if (!f) return null;
      const [n, d] = f; return { q: `${n}/${d} = ?/${d * k}`, a: String(n * k), art: { kind: "bars", bars: [[n, d], [0, d * k]] } };
    })),
    part("Find the missing number", 3, "none", unique(6, () => {
      const f = base(9), k = r.int(3, 8); if (!f) return null;
      const [n, d] = f; return n === 2 && d === 3 && k === 4 ? null : { q: `${n}/${d} = ?/${d * k}`, a: String(n * k) };
    })),
    part("Write in simplest form", 3, "none", unique(6, () => {
      const f = base(8), k = r.int(2, 6); if (!f) return null;
      const [n, d] = f; return { q: `Write ${n * k}/${d * k} in simplest form.`, a: `${n}/${d}`, prompt: `${n * k}/${d * k} = ?` };
    })),
    part("Which is greater?", 2, "none", unique(4, () => {
      const f = base(), g = base(); if (!f || !g || f[1] === g[1] || f[0] * g[1] === g[0] * f[1]) return null;
      return { q: `Which is greater: ${f[0]}/${f[1]} or ${g[0]}/${g[1]}?`, a: f[0] * g[1] > g[0] * f[1] ? `${f[0]}/${f[1]}` : `${g[0]}/${g[1]}`, art: { kind: "bars", bars: [[f[0], f[1]], [g[0], g[1]]] }, prompt: "Circle the greater fraction." };
    })),
  ];
}

const mixedNumber = (n: number, d: number) => { const w = Math.floor(n / d), rest = n % d; return !rest ? String(w) : w ? `${w} ${frac(rest, d)}` : frac(rest, d); };

function likeFractions() {
  const r = rng("g4-adding-fractions");
  const D = [3, 4, 5, 6, 8, 10, 12] as const;
  return [
    part("Add", 3, "none", unique(6, () => { const d = r.pick(D), a = r.int(1, d - 1), b = r.int(1, d - 1); return { q: `${a}/${d} + ${b}/${d} = ?`, a: fracWithMixed(a + b, d) }; })),
    part("Subtract", 3, "none", unique(6, () => { const d = r.pick(D), a = r.int(2, d), b = r.int(1, d - 1); return b >= a || a === d ? null : { q: `${a}/${d} − ${b}/${d} = ?`, a: frac(a - b, d) }; })),
    part("Mixed numbers", 2, "work", unique(4, () => { const d = r.pick(D), a = r.int(1, d - 1), b = r.int(1, d - 1), x = r.int(1, 5), y = r.int(1, 4); return gcd(a, d) > 1 || gcd(b, d) > 1 || (d === 5 && a === 3) ? null : { q: `${x} ${a}/${d} + ${y} ${b}/${d} = ?`, a: mixedNumber((x + y) * d + a + b, d) }; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const d = r.pick([6, 8, 12] as const), a = r.int(1, d / 2), b = r.int(1, d / 2 - 1); return { q: `Ana ate ${a}/${d} of a pizza and Ben ate ${b}/${d} of the same pizza. What fraction did they eat together?`, a: frac(a + b, d) }; },
      () => { const d = r.pick([5, 8, 10] as const), a = r.int(3, d - 1), b = r.int(1, a - 1); return { q: `A jug is ${a}/${d} full. You pour out ${b}/${d} of a jug. How full is it now?`, a: `${frac(a - b, d)} full` }; },
      () => { const d = r.pick([4, 5, 8] as const), k = r.int(2, 5); return { q: `A recipe uses 1/${d} cup of oil. How much oil do ${k} batches use?`, a: `${mixedNumber(k, d)} cup${k > d ? "s" : ""}` }; },
      () => { const d = r.pick([4, 8] as const), a = r.int(1, d - 1); return { q: `You have walked ${a}/${d} of a trail. What fraction is left?`, a: frac(d - a, d) }; },
    ])),
  ];
}

function decimals4() {
  const r = rng("g4-decimals");
  return [
    part("Write as a decimal", 4, "none", [
      ...sample(r, 4, 1, 9).map((n) => ({ q: `Write ${n}/10 as a decimal.`, a: dec(n * 10), prompt: `${n}/10 = ?` })),
      ...sample(r, 4, 3, 98).map((n) => ({ q: `Write ${n}/100 as a decimal.`, a: `0.${String(n).padStart(2, "0")}`, prompt: `${n}/100 = ?` })),
    ]),
    part("What decimal is at the dot?", 1, "none", sample(r, 4, 1, 9).map((n) => ({ q: `A number line from 0 to 1 is split into 10 equal parts. What decimal is ${n} part${n === 1 ? "" : "s"} from 0?`, a: dec(n * 10), art: { kind: "line" as const, from: 0, to: 1, parts: 10, mark: n, labels: "ends" as const }, prompt: "" }))),
    part("Put in <, > or =", 4, "none", [
      { q: "Compare 0.5 and 0.50 with <, > or =.", a: "0.5 = 0.50", prompt: "0.5 ◯ 0.50" },
      ...unique(7, () => { const a = r.int(1, 9), b = r.int(11, 98); return a * 10 === b ? null : { q: `Compare 0.${a} and 0.${b} with <, > or =.`, a: `0.${a} ${a * 10 > b ? ">" : "<"} 0.${b}`, prompt: `0.${a} ◯ 0.${b}` }; }),
    ]),
  ];
}

function factorsMultiples() {
  const r = rng("g4-factors-multiples");
  const ns = [12, 16, 18, 20, 28, 30, 36, 40, 42, 45, 48, 50] as const;
  return [
    part("List every factor", 2, "line", unique(6, () => { const n = r.pick(ns); return n === 18 ? null : { q: `List all the factors of ${n}.`, a: factorsOf(n).join(", ") }; })),
    part("Prime or composite?", 3, "none", unique(6, () => { const n = r.pick([11, 13, 15, 17, 21, 23, 27, 29, 31, 33, 37, 39, 41, 49, 51]); return { q: `Is ${n} prime or composite?`, a: isPrime(n) ? "prime" : `composite (${factorsOf(n)[1]} × ${n / factorsOf(n)[1]})`, prompt: `${n}: prime / composite` }; })),
    part("First five multiples", 2, "line", sample(r, 4, 3, 12).map((n) => ({ q: `Write the first five multiples of ${n}.`, a: [1, 2, 3, 4, 5].map((k) => k * n).join(", ") }))),
    part("True or false?", 2, "none", mix(4, [
      () => { const a = r.int(3, 9), k = r.int(6, 14); return { q: `True or false: ${a * k} is a multiple of ${a}.`, a: `true (${a} × ${k})` }; },
      () => { const a = r.int(3, 9), b = a * r.int(5, 12) + r.int(1, a - 1); return { q: `True or false: ${b} is a multiple of ${a}.`, a: "false" }; },
    ])),
  ];
}

function angles() {
  const r = rng("g4-angles");
  const kind = (d: number) => (d < 90 ? "acute" : d === 90 ? "right" : "obtuse");
  const degs = [35, 90, 120, 60, 150, 20];
  return [
    part("Acute, right or obtuse?", 3, "line", degs.map((deg) => ({ q: `Is a ${deg}° angle acute, right or obtuse?`, a: kind(deg), art: { kind: "angle" as const, deg }, prompt: "" }))),
    part("Find the missing angle (straight line = 180°)", 3, "line", sample(r, 6, 5, 31).map((k) => k * 5).map((d) => ({ q: `Two angles make a straight line. One is ${d}°. What is the other?`, a: `${180 - d}°`, art: { kind: "angle" as const, deg: d, of: 180 as const }, prompt: "" }))),
    part("Find the missing angle (right angle = 90°)", 3, "line", sample(r, 6, 3, 15).map((k) => k * 5).map((d) => ({ q: `Two angles make a right angle. One is ${d}°. What is the other?`, a: `${90 - d}°`, art: { kind: "angle" as const, deg: d, of: 90 as const }, prompt: "" }))),
    part("Think about it", 1, "line", [
      { q: "The hands of a clock show 3 o'clock. What kind of angle do they make?", a: "a right angle (90°)" },
      { q: "Can a triangle have two right angles? Why or why not?", a: "No. Two right angles already add to 180°, so nothing is left for the third angle." },
    ]),
  ];
}

// -- Grade 5 --

function unlikeFractions() {
  const r = rng("g5-add-subtract-fractions");
  const pair = () => { const b = r.int(2, 10), d = r.int(2, 10); if (b === d) return null; const a = r.int(1, b - 1), c = r.int(1, d - 1); return gcd(a, b) > 1 || gcd(c, d) > 1 || (b * d) / gcd(b, d) > 40 ? null : [a, b, c, d]; };
  return [
    part("Add", 3, "work", unique(6, () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; return b === 3 && d === 4 ? null : { q: `${a}/${b} + ${c}/${d} = ?`, a: fracWithMixed(a * d + c * b, b * d) }; })),
    part("Subtract", 3, "work", unique(6, () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; return a * d <= c * b ? null : { q: `${a}/${b} − ${c}/${d} = ?`, a: frac(a * d - c * b, b * d) }; })),
    part("Mixed numbers", 2, "work", unique(4, () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; const x = r.int(1, 4), y = r.int(1, 4); return { q: `${x} ${a}/${b} + ${y} ${c}/${d} = ?`, a: mixedNumber((x + y) * b * d + a * d + c * b, b * d) }; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; return { q: `Kai ran ${a}/${b} mile before school and ${c}/${d} mile after. How far did Kai run in all?`, a: `${mixedNumber(a * d + c * b, b * d)} mile${a * d + c * b > b * d ? "s" : ""}` }; },
      () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; return a * d <= c * b ? null : { q: `A board is ${a}/${b} yard long. You cut off ${c}/${d} yard. How much is left?`, a: `${frac(a * d - c * b, b * d)} yard` }; },
      () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; return a * d <= c * b ? null : { q: `One plant is ${a}/${b} foot tall and another is ${c}/${d} foot tall. How much taller is the first plant?`, a: `${frac(a * d - c * b, b * d)} foot` }; },
      () => { const p = pair(); if (!p) return null; const [a, b, c, d] = p; return a * d + c * b >= b * d ? null : { q: `A garden is ${a}/${b} tomatoes and ${c}/${d} beans. The rest is flowers. What fraction is flowers?`, a: frac(b * d - a * d - c * b, b * d) }; },
    ])),
  ];
}

function timesDivideFractions() {
  const r = rng("g5-multiply-divide-fractions");
  const f = () => { const d = r.int(2, 9), n = r.int(1, d - 1); return gcd(n, d) === 1 ? [n, d] : null; };
  return [
    part("Multiply two fractions", 3, "work", unique(6, () => { const p = f(), s = f(); return !p || !s || (p[0] === 2 && p[1] === 3) ? null : { q: `${p[0]}/${p[1]} × ${s[0]}/${s[1]} = ?`, a: frac(p[0] * s[0], p[1] * s[1]) }; })),
    part("Multiply by a whole number", 3, "none", unique(6, () => { const p = f(), k = r.int(3, 12); return !p ? null : { q: `${p[0]}/${p[1]} × ${k} = ?`, a: fracWithMixed(p[0] * k, p[1]) }; })),
    part("Divide", 4, "none", unique(4, () => { const d = r.int(2, 9), k = r.int(2, 8), way = r.int(0, 1); return way ? { q: `${k} ÷ 1/${d} = ?`, a: String(k * d) } : { q: `1/${d} ÷ ${k} = ?`, a: `1/${d * k}` }; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const p = f(); if (!p) return null; const k = r.int(2, 6) * p[1]; return { q: `A class has ${k} students. ${p[0]}/${p[1]} of them walk to school. How many students walk?`, a: `${(k * p[0]) / p[1]} students` }; },
      () => { const d = r.pick([2, 3, 4, 6]), k = r.int(3, 8); return { q: `You have ${k} pounds of rice. Each bag holds 1/${d} pound. How many bags can you fill?`, a: `${k * d} bags` }; },
      () => { const p = f(), s = f(); return !p || !s ? null : { q: `${p[0]}/${p[1]} of a yard is garden. ${s[0]}/${s[1]} of the garden is roses. What fraction of the yard is roses?`, a: frac(p[0] * s[0], p[1] * s[1]) }; },
      () => { const d = r.pick([2, 3, 4, 5]), k = r.int(2, 6); return { q: `${k} friends share 1/${d} of a cake equally. What fraction of the whole cake does each friend get?`, a: `1/${d * k}` }; },
    ])),
  ];
}

function decimals5() {
  const r = rng("g5-decimals");
  const d2 = (n: number) => (n / 100).toFixed(2);
  return [
    part("Add and subtract", 4, "work", [
      ...unique(4, () => { const a = r.int(215, 1899), b = r.int(125, 985); return a % 10 && b % 10 ? stack(d2(a), "+", d2(b), dec(a + b)) : null; }),
      ...unique(4, () => { const a = r.int(915, 2899), b = r.int(125, 885); return a % 10 && b % 10 ? stack(d2(a), "−", d2(b), dec(a - b)) : null; }),
    ]),
    part("Multiply", 4, "work", unique(4, () => { const a = r.int(12, 98), b = r.int(2, 9); return a % 10 ? { q: `${a / 10} × ${b} = ?`, a: dec(a * b * 10) } : null; })),
    part("Divide", 4, "work", unique(4, () => { const k = r.int(12, 96), d = r.int(2, 8); return k % 10 ? { q: `${dec(k * d * 10)} ÷ ${d} = ?`, a: dec(k * 10) } : null; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const a = r.int(5, 18) * 25 + 24, b = r.int(3, 9) * 10 + 105; return { q: `A sandwich costs ${money(a)} and a drink costs ${money(b)}. How much do they cost together?`, a: money(a + b) }; },
      () => { const a = r.int(325, 1785); return { q: `You pay for a ${money(a)} book with a $20 bill. How much change do you get?`, a: money(2000 - a) }; },
      () => { const a = r.int(105, 465), k = r.int(3, 8); return { q: `One notebook costs ${money(a)}. How much do ${k} notebooks cost?`, a: money(a * k) }; },
      () => { const k = r.int(3, 6), a = r.int(415, 1290); return { q: `${k} friends split a ${money(a * k)} bill equally. How much does each friend pay?`, a: money(a) }; },
    ])),
  ];
}

function volume() {
  const r = rng("g5-volume");
  const box = () => { const l = r.int(3, 10), w = r.int(2, 6), h = r.int(2, 8); return { l, w, h }; };
  return [
    part("Find the volume", 3, "line", unique(6, () => { const { l, w, h } = box(); return l === 5 && w === 3 ? null : { q: `A box is ${l} cm long, ${w} cm wide and ${h} cm tall. What is its volume?`, a: `${l * w * h} cubic cm`, art: { kind: "box", l, w, h }, prompt: "" }; })),
    part("Find the missing side", 1, "line", unique(4, () => { const { l, w, h } = box(); return { q: `A box has a volume of ${l * w * h} cubic inches. It is ${l} inches long and ${w} inches wide. How tall is it?`, a: `${h} inches` }; })),
    part("Word problems", 1, "work", mix(4, [
      () => { const { l, w, h } = box(); return { q: `A fish tank is ${l * 10} cm long, ${w * 10} cm wide and ${h * 10} cm tall. How many cubic centimeters of water fill it?`, a: `${comma(l * w * h * 1000)} cubic cm` }; },
      () => { const s = r.int(3, 9); return { q: `A cube has edges ${s} inches long. What is its volume?`, a: `${s ** 3} cubic inches` }; },
      () => { const { l, w, h } = box(); return { q: `How many 1-inch cubes fit in a box that is ${l} inches by ${w} inches by ${h} inches?`, a: `${l * w * h} cubes` }; },
      () => { const { l, w, h } = box(), h2 = r.int(2, 5); return { q: `Two boxes both have a base of ${l} feet by ${w} feet. One is ${h} feet tall and the other is ${h2} feet tall. What is their total volume?`, a: `${l * w * (h + h2)} cubic feet` }; },
    ])),
  ];
}

function coordinatePlane() {
  const r = rng("g5-coordinate-plane");
  const pts = sample(r, 6, 0, 80).map((k) => [1 + (k % 9), 1 + Math.floor(k / 9)] as [number, number]);
  return [
    part("Write the coordinates of the point", 3, "line", pts.map(([x, y]) => ({ q: `A point is ${x} right and ${y} up from (0, 0). What are its coordinates?`, a: `(${x}, ${y})`, art: { kind: "plane" as const, points: [[x, y]] as [number, number][], lo: 0, hi: 10 }, prompt: "" }))),
    part("Follow the directions", 1, "line", unique(4, () => { const x = r.int(1, 5), y = r.int(1, 5), a = r.int(1, 4), b = r.int(1, 4); return { q: `Start at (${x}, ${y}). Go right ${a} and up ${b}. Where are you?`, a: `(${x + a}, ${y + b})` }; })),
    part("How far apart?", 2, "line", unique(4, () => { const x = r.int(1, 9), [a, b] = sample(r, 2, 1, 9), flip = r.int(0, 1); return { q: `How many units apart are ${flip ? `(${x}, ${a}) and (${x}, ${b})` : `(${a}, ${x}) and (${b}, ${x})`}?`, a: `${Math.abs(a - b)}` }; })),
  ];
}

function order5() {
  const r = rng("g5-order-of-operations");
  const e = (q: string, a: number) => (Number.isInteger(a) && a > 0 ? { q: `Evaluate: ${q}`, a: String(a), prompt: `${q} = ?` } : null);
  return [
    part("Multiply and divide before you add and subtract", 3, "none", mix(6, [
      () => { const a = r.int(2, 20), b = r.int(2, 9), c = r.int(2, 9); return e(`${a} + ${b} × ${c}`, a + b * c); },
      () => { const c = r.int(2, 9), k = r.int(2, 9), a = r.int(10, 30); return e(`${a} − ${c * k} ÷ ${c}`, a - k); },
      () => { const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 9), d = r.int(2, 9); return e(`${a} × ${b} + ${c} × ${d}`, a * b + c * d); },
    ])),
    part("Brackets first", 3, "none", mix(6, [
      () => { const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 9); return e(`(${a} + ${b}) × ${c}`, (a + b) * c); },
      () => { const a = r.int(2, 9), b = r.int(8, 15), c = r.int(2, 7); return e(`${a} × (${b} − ${c})`, a * (b - c)); },
      () => { const c = r.int(2, 6), k = r.int(3, 9), a = r.int(1, c * k - 1); return e(`(${a} + ${c * k - a}) ÷ ${c}`, k); },
    ])),
    part("Two steps deep", 2, "work", mix(4, [
      () => { const a = r.int(2, 5), b = r.int(2, 9), c = r.int(2, 6), d = r.int(1, 9); return e(`${a} × [${b} + (${c} + ${d})]`, a * (b + c + d)); },
      () => { const a = r.int(20, 50), b = r.int(2, 5), c = r.int(1, 4), d = r.int(1, 4); return e(`${a} − ${b} × (${c} + ${d})`, a - b * (c + d)); },
    ])),
    part("Add brackets to make it true", 1, "line", [
      { q: "Add one pair of brackets to make this true: 3 + 4 × 2 = 14", a: "(3 + 4) × 2 = 14" },
      { q: "Add one pair of brackets to make this true: 20 − 8 ÷ 4 = 3", a: "(20 − 8) ÷ 4 = 3" },
      { q: "Add one pair of brackets to make this true: 5 × 6 − 2 = 20", a: "5 × (6 − 2) = 20" },
      { q: "Add one pair of brackets to make this true: 24 ÷ 2 + 4 = 4", a: "24 ÷ (2 + 4) = 4" },
    ]),
  ];
}

export const GRADES_4_5: WorksheetInput[] = [
  sheet(4, "multiplication", "Multi-Digit Multiplication", {
    short: "Multiplication", make: multiDigit,
    description: "Free printable grade 4 multiplication worksheet: multiply two- and three-digit numbers by one and two digits, plus word problems. With answer key.",
    shortAnswer: "Break one number into tens and ones, multiply by each part, then add. 34 × 26 is 34 × 6 plus 34 × 20.",
    steps: ["Multiply by the ones digit.", "Put a 0 in the ones place, then multiply by the tens digit.", "Add the two rows."],
    example: { q: "34 × 26 = ?", work: ["34 × 6 = 204", "34 × 20 = 680", "204 + 680 = 884"], a: "884" },
  }),
  sheet(4, "long-division", "Long Division", {
    make: longDivision,
    description: "Free printable grade 4 long division worksheet: divide by one digit with and without remainders, plus problems on what a remainder means. With answers.",
    shortAnswer: "Long division shares out a number one place at a time: divide, multiply, subtract, bring down, and repeat. Anything left at the end is the remainder.",
    steps: ["Divide the first digit (or two) by the divisor.", "Multiply, then subtract to see what is left.", "Bring down the next digit and repeat."],
    example: { q: "96 ÷ 4 = ?", work: ["4 goes into 9 twice: 2 × 4 = 8, and 9 − 8 = 1", "Bring down the 6 to make 16", "4 goes into 16 four times"], a: "24" },
  }),
  sheet(4, "equivalent-fractions", "Equivalent Fractions", {
    make: equivalentFractions,
    description: "Free printable grade 4 equivalent fractions worksheet: fraction bars, missing numbers, simplest form and comparing. 20 problems with an answer key.",
    shortAnswer: "Equivalent fractions name the same amount. Multiply or divide the top and bottom by the same number and the value stays the same: 1/2 = 2/4 = 4/8.",
    steps: ["See what the bottom was multiplied by.", "Multiply the top by the same number.", "To simplify, divide top and bottom by the biggest number that goes into both."],
    example: { q: "2/3 = ?/12", work: ["3 × 4 = 12", "So multiply the top by 4 too: 2 × 4 = 8"], a: "8" },
  }),
  sheet(4, "adding-subtracting-fractions", "Adding and Subtracting Fractions (Same Denominator)", {
    short: "Adding Fractions", make: likeFractions,
    description: "Free printable grade 4 fractions worksheet: add and subtract fractions and mixed numbers with the same denominator, plus word problems. With answers.",
    shortAnswer: "When the bottom numbers match, the pieces are the same size, so just add or subtract the tops. 2/8 + 3/8 = 5/8.",
    steps: ["Check the bottoms are the same.", "Add or subtract the tops. Keep the bottom.", "Simplify, and turn a top-heavy fraction into a mixed number."],
    example: { q: "1 3/5 + 2 4/5 = ?", work: ["Wholes: 1 + 2 = 3", "Fifths: 3/5 + 4/5 = 7/5 = 1 2/5", "3 + 1 2/5 = 4 2/5"], a: "4 2/5" },
  }),
  sheet(4, "decimals", "Tenths and Hundredths", {
    short: "Decimals", make: decimals4,
    description: "Free printable grade 4 decimals worksheet: write tenths and hundredths as decimals, read a number line and compare decimals. 20 problems with answers.",
    shortAnswer: "The first place after the decimal point is tenths and the second is hundredths. 7/10 = 0.7 and 7/100 = 0.07.",
    steps: ["Tenths: one digit after the point.", "Hundredths: two digits after the point.", "To compare, give both numbers two digits: 0.4 is 0.40."],
    example: { q: "Which is greater: 0.4 or 0.38?", work: ["0.4 = 0.40", "40 hundredths is more than 38 hundredths"], a: "0.4" },
  }),
  sheet(4, "factors-multiples", "Factors, Multiples and Primes", {
    short: "Factors and Multiples", make: factorsMultiples,
    description: "Free printable grade 4 factors and multiples worksheet: list factors, spot primes and write multiples. 20 problems with an answer key.",
    shortAnswer: "Factors divide a number evenly; multiples are what you get by counting up by it. A prime has exactly two factors: 1 and itself.",
    steps: ["Find factors in pairs: 1 × n, 2 × ?, 3 × ? and so on.", "Stop when the pairs start repeating.", "Only one pair? The number is prime."],
    example: { q: "List all the factors of 18.", work: ["1 × 18", "2 × 9", "3 × 6", "4 and 5 don't go in, and 6 is already listed"], a: "1, 2, 3, 6, 9, 18" },
  }),
  sheet(4, "angles", "Angles", {
    make: angles,
    description: "Free printable grade 4 angles worksheet: name acute, right and obtuse angles and find missing angles from diagrams. 20 problems with an answer key.",
    shortAnswer: "A right angle is 90°. Smaller is acute, bigger is obtuse. Angles that make a straight line add up to 180°.",
    steps: ["Compare the angle with a square corner (90°).", "On a straight line, subtract from 180°.", "Inside a right angle, subtract from 90°."],
    example: { q: "Two angles make a straight line. One is 112°. What is the other?", work: ["A straight line is 180°", "180 − 112 = 68"], a: "68°" },
  }),
  sheet(5, "adding-subtracting-fractions", "Adding and Subtracting Fractions (Different Denominators)", {
    short: "Adding Fractions", make: unlikeFractions,
    description: "Free printable grade 5 fractions worksheet: add and subtract fractions with different denominators, mixed numbers and word problems. With answer key.",
    shortAnswer: "You can only add pieces that are the same size. Rewrite both fractions with a common denominator, then add or subtract the tops.",
    steps: ["Find a number both bottoms divide into.", "Rewrite each fraction with that bottom.", "Add or subtract the tops, then simplify."],
    example: { q: "2/3 + 1/4 = ?", work: ["Common denominator: 12", "2/3 = 8/12 and 1/4 = 3/12", "8/12 + 3/12 = 11/12"], a: "11/12" },
  }),
  sheet(5, "multiplying-dividing-fractions", "Multiplying and Dividing Fractions", {
    short: "Multiplying Fractions", make: timesDivideFractions,
    description: "Free printable grade 5 worksheet: multiply fractions, multiply by whole numbers and divide with unit fractions, plus word problems. With answer key.",
    shortAnswer: "To multiply fractions, multiply the tops and multiply the bottoms. Dividing by 1/4 asks how many quarters fit, so 3 ÷ 1/4 = 12.",
    steps: ["Multiplying: top × top, bottom × bottom.", "Dividing: flip the second number and multiply.", "Simplify at the end."],
    example: { q: "2/3 × 3/5 = ?", work: ["Tops: 2 × 3 = 6", "Bottoms: 3 × 5 = 15", "6/15 simplifies to 2/5"], a: "2/5" },
  }),
  sheet(5, "decimals", "Decimal Operations", {
    short: "Decimals", make: decimals5,
    description: "Free printable grade 5 decimals worksheet: add, subtract, multiply and divide decimals, plus money word problems. 20 problems with an answer key.",
    shortAnswer: "To add or subtract decimals, line up the points. To multiply, ignore the point, multiply, then put it back by counting decimal places.",
    steps: ["Add and subtract: line up the decimal points.", "Multiply: count the decimal places in the question and give the answer the same number.", "Divide by a whole number: put the point straight above."],
    example: { q: "2.6 × 4 = ?", work: ["26 × 4 = 104", "2.6 has one decimal place, so the answer does too"], a: "10.4" },
  }),
  sheet(5, "volume", "Volume of Boxes", {
    short: "Volume", make: volume,
    description: "Free printable grade 5 volume worksheet: find the volume of boxes from diagrams, missing sides and word problems, with an answer key.",
    shortAnswer: "Volume is how many unit cubes fit inside. For a box, multiply length × width × height.",
    steps: ["Find how many cubes cover the bottom: length × width.", "Multiply by how many layers tall it is.", "Label the answer in cubic units."],
    example: { q: "A box is 5 cm long, 3 cm wide and 4 cm tall. What is its volume?", work: ["Bottom layer: 5 × 3 = 15 cubes", "4 layers: 15 × 4 = 60"], a: "60 cubic cm" },
  }),
  sheet(5, "coordinate-plane", "The Coordinate Plane", {
    short: "Coordinate Plane", make: coordinatePlane,
    description: "Free printable grade 5 coordinate plane worksheet: read points from a grid, follow directions and find distances, with an answer key.",
    shortAnswer: "A point (3, 5) is 3 across and 5 up from the corner. The first number always goes across, the second always goes up.",
    steps: ["Start at (0, 0).", "First number: go right.", "Second number: go up."],
    example: { q: "Start at (2, 1). Go right 3 and up 4. Where are you?", work: ["Across: 2 + 3 = 5", "Up: 1 + 4 = 5"], a: "(5, 5)" },
  }),
  sheet(5, "order-of-operations", "Order of Operations with Brackets", {
    short: "Order of Operations", make: order5,
    description: "Free printable grade 5 order of operations worksheet: brackets, multiplying before adding, and adding brackets to make it true. With answer key.",
    shortAnswer: "Do brackets first, then multiply and divide from left to right, then add and subtract from left to right.",
    steps: ["Work out anything in brackets, inside ones first.", "Multiply and divide, left to right.", "Add and subtract, left to right."],
    example: { q: "Evaluate: 6 + 4 × (9 − 7)", work: ["Brackets: 9 − 7 = 2", "Multiply: 4 × 2 = 8", "Add: 6 + 8 = 14"], a: "14" },
  }),
];
