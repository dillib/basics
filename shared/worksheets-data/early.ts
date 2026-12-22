/** Kindergarten, grade 1 and grade 2 worksheets: pictures first. */
import { isFirst, mix, part, rng, sample, sheet, unique, type Dot, type R, type WorksheetInput, type WorksheetProblem } from "./core";

const DOTS: Dot[] = ["star", "heart", "circle", "square", "triangle"];
const GLYPH: Record<Dot, string> = { star: "★", heart: "♥", circle: "●", square: "■", triangle: "▲" };
const draw = (shape: Dot, n: number) => GLYPH[shape].repeat(n);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// -- Kindergarten --

function counting() {
  const r = rng("k-counting");
  const count = (n: number, i: number): WorksheetProblem => {
    const shape = DOTS[i % DOTS.length];
    return { q: `How many ${shape}s are there? ${draw(shape, n)}`, a: String(n), art: { kind: "count", n, shape }, prompt: `How many ${shape}s?` };
  };
  return [
    part("Count the pictures", 3, "line", sample(r, 6, 2, 10).map(count)),
    part("Count a bigger group", 2, "line", sample(r, 4, 11, 20).map(count)),
    part("What number comes next?", 2, "none", sample(r, 4, 1, 16).map((n) => ({ q: `${n}, ${n + 1}, ${n + 2}, ?`, a: String(n + 3) }))),
  ];
}

function comparing() {
  const r = rng("k-comparing");
  const groups = (word: "more" | "fewer", i0: number) => { let i = i0; return unique(4, () => {
    const a = r.int(1, 9), b = r.int(1, 9), shape = DOTS[i++ % DOTS.length];
    if (a === b) return null;
    const left = word === "more" ? a > b : a < b;
    return { q: `Which group has ${word}? A: ${draw(shape, a)} B: ${draw(shape, b)}`, a: left ? "A" : "B", art: { kind: "groups", a, b, shape, labels: true }, prompt: `Which has ${word}, A or B?` };
  }); };
  return [
    part("Circle the group with more", 2, "none", groups("more", 0)),
    part("Circle the group with fewer", 2, "none", groups("fewer", 2)),
    part("Circle the greater number", 4, "none", unique(4, () => {
      const [a, b] = sample(r, 2, 1, 10);
      return { q: `Which number is greater: ${a} or ${b}?`, a: String(Math.max(a, b)), prompt: `${a}   or   ${b}` };
    })),
  ];
}

function kAddition() {
  const r = rng("k-addition");
  let i = 0;
  return [
    part("Count both groups, then add", 2, "none", unique(6, () => {
      const a = r.int(1, 5), b = r.int(1, 5);
      return { q: `${a} + ${b} = ?`, a: String(a + b), art: { kind: "groups", a, b, shape: DOTS[i++ % DOTS.length] } };
    })),
    part("Now without pictures", 3, "none", unique(6, () => {
      const a = r.int(1, 8), b = r.int(1, 8);
      return a + b > 10 || (a <= 5 && b <= 5) ? null : { q: `${a} + ${b} = ?`, a: String(a + b) };
    })),
  ];
}

function kSubtraction() {
  const r = rng("k-subtraction");
  let i = 0;
  const seen = new Set<string>();
  const make = (picture: boolean) => () => {
    const a = r.int(3, 10), b = r.int(1, a - 1), q = `${a} − ${b} = ?`;
    if (seen.has(q)) return null;
    seen.add(q);
    return picture ? { q, a: String(a - b), art: { kind: "count" as const, n: a, crossed: b, shape: DOTS[i++ % DOTS.length] } } : { q, a: String(a - b) };
  };
  return [
    part("Some are crossed out. How many are left?", 2, "none", unique(6, make(true))),
    part("Now without pictures", 3, "none", unique(6, make(false))),
  ];
}

function shapes() {
  const r = rng("k-shapes");
  const s = (name: string, words: string): WorksheetProblem => ({ q: `What shape ${words}?`, a: name, art: { kind: "shape", name }, prompt: "Name this shape." });
  const names = [
    s("circle", "is perfectly round"),
    s("square", "has 4 equal sides and 4 square corners"),
    s("triangle", "has 3 straight sides and 3 corners"),
    s("rectangle", "has 2 long sides, 2 short sides and 4 square corners"),
    s("hexagon", "has 6 straight sides"),
    s("oval", "looks like a stretched circle"),
    s("pentagon", "has 5 straight sides"),
    s("octagon", "has 8 straight sides, like a stop sign"),
  ];
  const counts = ([["triangle", 3], ["rectangle", 4], ["square", 4], ["circle", 0], ["hexagon", 6], ["pentagon", 5], ["octagon", 8]] as const)
    .map(([name, n], i): WorksheetProblem => ({ q: `How many ${i === 2 || i === 3 ? "corners" : "sides"} does ${/^[aeiou]/.test(name) ? "an" : "a"} ${name} have?`, a: String(n) }));
  // The printed page keeps the first, easiest shapes; new versions draw from them all.
  const some = (xs: WorksheetProblem[], n: number) => (isFirst() ? xs.slice(0, n) : sample(r, n, 0, xs.length - 1).map((i) => xs[i]));
  return [
    part("Name the shape", 3, "line", some(names, 6)),
    part("Count the sides", 2, "line", some(counts, 4)),
    part("Think about it", 1, "line", [
      { q: "A door is usually which shape: a circle or a rectangle?", a: "a rectangle" },
      { q: "Which shape can roll: a square or a circle?", a: "a circle" },
    ]),
  ];
}

// -- Grade 1 --

function g1AddSubtract() {
  const r = rng("g1-add-subtract");
  return [
    part("Add", 4, "none", unique(8, () => { const a = r.int(2, 10), b = r.int(2, 10); return a + b > 20 || a + b < 8 ? null : { q: `${a} + ${b} = ?`, a: String(a + b) }; })),
    part("Subtract", 4, "none", unique(8, () => { const a = r.int(8, 20), b = r.int(2, 10); return a - b < 1 || a - b > 10 ? null : { q: `${a} − ${b} = ?`, a: String(a - b) }; })),
    part("Find the missing number", 4, "none", unique(4, () => { const a = r.int(3, 9), b = r.int(3, 9); return a + b === 13 && a === 8 ? null : { q: `${a} + ? = ${a + b}`, a: String(b) }; })),
  ];
}

function g1PlaceValue() {
  const r = rng("g1-place-value");
  return [
    part("What number do the blocks show?", 2, "line", sample(r, 6, 12, 69).map((n) => {
      const t = Math.floor(n / 10), o = n % 10;
      return { q: `What number is ${plural(t, "ten")} and ${plural(o, "one")}?`, a: String(n), art: { kind: "blocks" as const, hundreds: 0, tens: t, ones: o }, prompt: "" };
    })),
    part("Tens and ones", 2, "none", sample(r, 6, 21, 99).map((n, i) => i % 2
      ? { q: `${n} = ? tens and ${n % 10} ones`, a: String(Math.floor(n / 10)) }
      : { q: `${n} = ${Math.floor(n / 10)} tens and ? ones`, a: String(n % 10) })),
    part("Which number is greater?", 4, "none", unique(8, () => {
      const [a, b] = sample(r, 2, 11, 99);
      return { q: `Which number is greater: ${a} or ${b}?`, a: String(Math.max(a, b)), prompt: `${a}   or   ${b}` };
    })),
  ];
}

const time = (h: number, m: number) => `${h}:${String(m).padStart(2, "0")}`;
const clock = (h: number, m: number): WorksheetProblem => ({
  q: m === 0 ? `What time is it when the short hand points to ${h} and the long hand points to 12?`
    : `What time is it when the short hand is ${m < 30 ? `just past ${h}` : m === 30 ? `halfway past ${h}` : `past ${h}, close to ${(h % 12) + 1},`} and the long hand points to ${m / 5}?`,
  a: time(h, m), art: { kind: "clock", h, m }, prompt: "",
});

function g1Time() {
  const r = rng("g1-time");
  return [
    part("On the hour", 3, "line", sample(r, 6, 1, 12).map((h) => clock(h, 0))),
    part("Half past", 3, "line", sample(r, 6, 1, 12).map((h) => ({ ...clock(h, 30), q: `What time is it when the short hand is halfway past ${h} and the long hand points to 6?` }))),
  ];
}
function g2Time() {
  const r = rng("g2-time");
  const hours = sample(r, 12, 1, 12);
  return [
    part("Quarter and half hours", 3, "line", hours.slice(0, 3).map((h, i) => clock(h, [15, 30, 45][i]))),
    part("To the nearest five minutes", 3, "line", hours.slice(3, 12).map((h, i) => clock(h, [5, 20, 40, 10, 55, 25, 35, 50, 20][i]))),
  ];
}

function g1Words() {
  const r = rng("g1-words");
  const sum = () => { const a = r.int(4, 11), b = r.int(3, 9); return a + b <= 20 ? [a, b] : [9, 6]; };
  const dif = () => { const a = r.int(10, 20), b = r.int(3, 9); return [a, b]; };
  return [part("Read, draw, then solve", 1, "work", mix(8, [
    () => { const [a, b] = sum(); return { q: `Mia has ${a} shells. She finds ${b} more. How many shells does she have now?`, a: `${a + b} shells` }; },
    () => { const [a, b] = dif(); return { q: `There are ${a} birds on a fence. ${b} fly away. How many birds are left?`, a: `${a - b} birds` }; },
    () => { const [a, b] = sum(); return { q: `A box has ${a} red blocks and ${b} blue blocks. How many blocks are in the box?`, a: `${a + b} blocks` }; },
    () => { const [a, b] = dif(); return { q: `Leo has ${a} stickers. Ana has ${b}. How many more stickers does Leo have?`, a: `${a - b} more stickers` }; },
    () => { const [a, b] = sum(); return { q: `Sam read ${a} pages on Monday and some more on Tuesday. He read ${a + b} pages in all. How many pages did he read on Tuesday?`, a: `${b} pages` }; },
    () => { const [a, b] = dif(); return { q: `A baker makes ${a} muffins and sells ${b}. How many muffins are left?`, a: `${a - b} muffins` }; },
    () => { const a = r.int(2, 6), b = r.int(2, 6), c = r.int(2, 6); return { q: `A farm has ${a} cows, ${b} pigs and ${c} goats. How many animals is that?`, a: `${a + b + c} animals` }; },
    () => { const [a, b] = dif(); return { q: `${a} children are in the park. ${b} are on the swings. The rest are on the slide. How many are on the slide?`, a: `${a - b} children` }; },
  ]))];
}

function g1Patterns() {
  const r = rng("g1-patterns");
  return [
    part("Count on", 2, "none", sample(r, 6, 18, 116).map((n) => ({ q: `${n}, ${n + 1}, ${n + 2}, ?`, a: String(n + 3) }))),
    part("Count by tens", 2, "none", sample(r, 4, 1, 80).map((n) => ({ q: `${n}, ${n + 10}, ${n + 20}, ?`, a: String(n + 30) }))),
    part("10 more or 10 less", 2, "line", sample(r, 10, 21, 89).map((n, i) => i % 2
      ? { q: `What is 10 less than ${n}?`, a: String(n - 10) } : { q: `What is 10 more than ${n}?`, a: String(n + 10) })),
  ];
}

// -- Grade 2 --

const stacked = (a: number, op: "+" | "−", b: number): WorksheetProblem => ({
  q: `${a} ${op} ${b} = ?`, a: String(op === "+" ? a + b : a - b), art: { kind: "stack", top: String(a), bottom: String(b), op }, prompt: "",
});

function g2AddSubtract() {
  const r = rng("g2-add-subtract");
  return [
    part("Add", 4, "work", unique(8, () => { const a = r.int(14, 79), b = r.int(12, 69); return a + b > 100 || a % 10 === 0 ? null : stacked(a, "+", b); })),
    part("Subtract", 4, "work", unique(8, () => { const a = r.int(31, 99), b = r.int(12, 78); return a - b < 5 || (a === 52 && b === 27) ? null : stacked(a, "−", b); })),
    part("Word problems", 1, "work", mix(4, [
      () => { const a = r.int(24, 58), b = r.int(13, 38); return { q: `A library cart holds ${a} picture books and ${b} chapter books. How many books are on the cart?`, a: `${a + b} books` }; },
      () => { const a = r.int(55, 95), b = r.int(18, 46); return { q: `A rope is ${a} inches long. You cut off ${b} inches. How long is the rope now?`, a: `${a - b} inches` }; },
      () => { const a = r.int(45, 80), b = r.int(16, 39); return { q: `Class A collected ${a} cans. Class B collected ${b} fewer. How many cans did Class B collect?`, a: `${a - b} cans` }; },
      () => { const a = r.int(20, 35), b = r.int(12, 28), c = r.int(11, 30); return { q: `A train has ${a} people. ${b} get on at the first stop and ${c} get on at the second. How many people are on the train now?`, a: `${a + b + c} people` }; },
    ])),
  ];
}

function g2PlaceValue() {
  const r = rng("g2-place-value");
  const digits = () => sample(r, 3, 1, 9);
  return [
    part("What number do the blocks show?", 2, "line", unique(4, () => {
      const h = r.int(1, 3), t = r.int(1, 6), o = r.int(1, 9);
      return { q: `What number is ${plural(h, "hundred")}, ${plural(t, "ten")} and ${plural(o, "one")}?`, a: String(h * 100 + t * 10 + o), art: { kind: "blocks", hundreds: h, tens: t, ones: o }, prompt: "" };
    })),
    part("What is the digit worth?", 2, "line", unique(6, () => {
      const d = digits(), i = r.int(0, 2);
      return { q: `What is the value of the ${d[i]} in ${d.join("")}?`, a: String(d[i] * [100, 10, 1][i]) };
    })),
    part("Write the number", 2, "none", unique(4, () => { const [h, t, o] = digits(); return { q: `${h}00 + ${t}0 + ${o} = ?`, a: `${h}${t}${o}` }; })),
    part("Put in <, > or =", 3, "none", unique(6, () => {
      const [h, t, o] = digits(), swap = r.int(0, 1);
      const a = h * 100 + t * 10 + o, b = swap ? h * 100 + o * 10 + t : t * 100 + h * 10 + o;
      return { q: `Compare ${a} and ${b} with <, > or =.`, a: `${a} ${a > b ? ">" : "<"} ${b}`, prompt: `${a} ◯ ${b}` };
    })),
  ];
}

const COIN_NAMES: [number, string, string][] = [[25, "quarter", "quarters"], [10, "dime", "dimes"], [5, "nickel", "nickels"], [1, "penny", "pennies"]];
const listAnd = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);
function coins(r: R, max: [number, number, number, number]): WorksheetProblem | null {
  const n = max.map((m) => r.int(0, m));
  const list = COIN_NAMES.flatMap(([v], i) => Array<number>(n[i]).fill(v));
  const total = list.reduce((s, v) => s + v, 0);
  if (list.length < 3 || list.length > 7 || total > 100 || n.filter(Boolean).length < 2) return null;
  return { q: `How much money is ${listAnd(COIN_NAMES.flatMap(([, one, many], i) => (n[i] ? [plural(n[i], one, many)] : [])))}?`, a: `${total}¢`, art: { kind: "coins", coins: list }, prompt: "" };
}
function g2Money() {
  const r = rng("g2-money");
  return [
    part("How much money is shown?", 2, "line", unique(8, () => coins(r, [3, 3, 2, 4]))),
    part("Shopping", 1, "work", mix(4, [
      () => { const p = r.int(5, 14) * 5; return p >= 75 ? null : { q: `A pencil costs ${p}¢. You pay with 3 quarters. How much change do you get?`, a: `${75 - p}¢` }; },
      () => { const a = r.int(21, 45), b = r.int(15, 40); return { q: `An apple costs ${a}¢ and a banana costs ${b}¢. How much do they cost together?`, a: `${a + b}¢` }; },
      () => { const p = r.int(12, 48); return { q: `You have 50¢ and buy a sticker for ${p}¢. How much do you have left?`, a: `${50 - p}¢` }; },
      () => { const n = r.int(3, 9); return { q: `You have only dimes. How many dimes make ${n * 10}¢?`, a: `${n} dimes` }; },
    ])),
  ];
}

function g2Arrays() {
  const r = rng("g2-arrays");
  return [
    part("How many dots in all?", 3, "line", unique(6, () => {
      const rows = r.int(2, 5), cols = r.int(2, 5);
      return rows === 3 && cols === 4 ? null : { q: `How many dots are in ${rows} rows of ${cols}?`, a: String(rows * cols), art: { kind: "array", rows, cols }, prompt: `${rows} rows of ${cols}` };
    })),
    part("Odd or even?", 4, "none", sample(r, 8, 5, 40).map((n) => ({ q: `Is ${n} odd or even?`, a: n % 2 ? "odd" : "even", prompt: `${n}: odd / even` }))),
    part("Skip count", 2, "none", unique(6, () => { const s = r.pick([2, 5, 10]), k = r.int(1, 9); return { q: `${s * k}, ${s * (k + 1)}, ${s * (k + 2)}, ?`, a: String(s * (k + 3)) }; })),
  ];
}

export const EARLY: WorksheetInput[] = [
  sheet("k", "counting", "Counting to 20", {
    short: "Counting", make: counting,
    description: "Free printable kindergarten counting worksheet: count pictures up to 20 and find the number that comes next. Large pictures and an answer key.",
    shortAnswer: "Counting means saying one number for each thing. The last number you say tells how many there are.",
    steps: ["Point to one picture at a time.", "Say one number for each picture: 1, 2, 3.", "The last number you say is how many."],
    example: { q: "How many hearts? ♥♥♥♥", work: ["Point and count: 1, 2, 3, 4", "The last number is 4"], a: "4" },
  }),
  sheet("k", "comparing-numbers", "More, Fewer and Greater", {
    short: "Comparing Numbers", make: comparing,
    description: "Free printable kindergarten worksheet on comparing: circle the group with more or fewer and pick the greater number. Pictures and answer key.",
    shortAnswer: "To compare two groups, match them up one to one. The group with some left over has more, and the other has fewer.",
    steps: ["Count each group.", "Match one from A with one from B.", "The group with extras has more."],
    example: { q: "Which group has more? A: ●●● B: ●●●●●", work: ["A has 3", "B has 5", "5 is more than 3"], a: "B" },
  }),
  sheet("k", "addition", "Adding to 10", {
    short: "Addition", make: kAddition,
    description: "Free printable kindergarten addition worksheet: add two groups of pictures, then add numbers up to 10. Large pictures and an answer key.",
    shortAnswer: "Adding puts two groups together. 2 stars and 3 stars make 5 stars, so 2 + 3 = 5.",
    steps: ["Count the first group.", "Keep counting into the second group.", "The last number is the answer."],
    example: { q: "2 + 3 = ?", work: ["Count the first group: 1, 2", "Keep going: 3, 4, 5"], a: "5" },
  }),
  sheet("k", "subtraction", "Taking Away from 10", {
    short: "Subtraction", make: kSubtraction,
    description: "Free printable kindergarten subtraction worksheet: cross out pictures to take away, then subtract numbers within 10. Includes an answer key.",
    shortAnswer: "Subtracting takes some away. 5 hearts with 2 crossed out leaves 3, so 5 − 2 = 3.",
    steps: ["Count all the pictures.", "Look at how many are crossed out.", "Count the ones that are left."],
    example: { q: "5 hearts, 2 crossed out: how many are left?", work: ["Start with 5", "Take away 2", "Count what is left: 1, 2, 3"], a: "3" },
  }),
  sheet("k", "shapes", "Shapes", {
    make: shapes,
    description: "Free printable kindergarten shapes worksheet: name circles, squares, triangles, rectangles, hexagons and ovals, and count sides. With answer key.",
    shortAnswer: "You can tell shapes apart by their sides and corners. A triangle has 3 sides, a square has 4 equal sides, and a circle has none.",
    steps: ["Look for straight sides.", "Count the sides.", "Count the corners."],
    example: { q: "A shape has 3 sides and 3 corners. What is it?", work: ["Count the sides: 3", "Shapes with 3 sides are triangles"], a: "a triangle" },
  }),
  sheet(1, "addition-subtraction", "Adding and Subtracting to 20", {
    short: "Addition and Subtraction", make: g1AddSubtract,
    description: "Free printable grade 1 addition and subtraction worksheet: facts within 20 and missing numbers. 20 problems with a worked example and answer key.",
    shortAnswer: "Adding and subtracting undo each other. If 8 + 5 = 13, then 13 − 5 = 8. Making a ten first makes both easier.",
    steps: ["To add, fill up a ten first: 8 + 5 = 8 + 2 + 3.", "To subtract, count up from the smaller number.", "For a missing number, ask: how many more do I need?"],
    example: { q: "8 + 5 = ?", work: ["8 needs 2 more to make 10", "Break 5 into 2 and 3", "10 + 3 = 13"], a: "13" },
  }),
  sheet(1, "place-value", "Tens and Ones", {
    short: "Place Value", make: g1PlaceValue,
    description: "Free printable grade 1 place value worksheet: read base-ten blocks, split numbers into tens and ones and compare them. 20 problems with answers.",
    shortAnswer: "In a two-digit number the first digit counts tens and the second counts ones. 34 is 3 tens and 4 ones.",
    steps: ["Count the long bars. Each one is 10.", "Count the small squares. Each one is 1.", "To compare numbers, look at the tens first."],
    example: { q: "What number is 9 tens and 4 ones?", work: ["9 tens = 90", "90 + 4 = 94"], a: "94" },
  }),
  sheet(1, "telling-time", "Telling Time (Hour and Half Hour)", {
    short: "Telling Time", make: g1Time,
    description: "Free printable grade 1 telling time worksheet: read 12 clocks to the hour and half hour, with a simple method and an answer key.",
    shortAnswer: "The short hand shows the hour and the long hand shows the minutes. Long hand on 12 means o'clock; long hand on 6 means half past, or :30.",
    steps: ["Find the short hand. It tells the hour.", "Find the long hand. On 12 it means :00. On 6 it means :30.", "At half past, the short hand is between two numbers. Use the one it has passed."],
    example: { q: "The short hand is halfway past 4 and the long hand points to 6. What time is it?", work: ["The short hand has passed 4", "Long hand on 6 means 30 minutes"], a: "4:30" },
  }),
  sheet(1, "word-problems", "Addition and Subtraction Word Problems", {
    short: "Word Problems", make: g1Words,
    description: "Free printable grade 1 word problems worksheet: adding, taking away and comparing within 20, with space to draw and an answer key.",
    shortAnswer: "A word problem is a short math story. Work out whether things are being put together, taken away or compared, then add or subtract.",
    steps: ["Read the story and picture it.", "Draw it with circles or lines.", "Decide: put together (add) or take away or compare (subtract)."],
    example: { q: "Tom has 9 grapes and eats 4. How many are left?", work: ["Eating takes away, so subtract", "9 − 4 = 5"], a: "5 grapes" },
  }),
  sheet(1, "number-patterns", "Counting to 120 and Ten More, Ten Less", {
    short: "Counting to 120", make: g1Patterns,
    description: "Free printable grade 1 worksheet: count on to 120, count by tens and find 10 more or 10 less. 20 problems with an answer key.",
    shortAnswer: "Adding ten changes only the tens digit: 10 more than 34 is 44. Counting on by ones changes the ones digit until it reaches 9.",
    steps: ["Counting on: add 1 each time.", "10 more: the tens digit goes up by 1.", "10 less: the tens digit goes down by 1."],
    example: { q: "What is 10 more than 13?", work: ["13 has 1 ten", "One more ten makes 2 tens"], a: "23" },
  }),
  sheet(2, "addition-subtraction", "Adding and Subtracting to 100", {
    short: "Addition and Subtraction", make: g2AddSubtract,
    description: "Free printable grade 2 addition and subtraction worksheet: two-digit problems with regrouping, set out in columns, plus word problems and answers.",
    shortAnswer: "Line up the tens and the ones. Work on the ones first. If they make more than 9, carry a ten; if you can't take away, borrow a ten.",
    steps: ["Add or subtract the ones first.", "Ones add to 10 or more? Carry 1 ten. Not enough ones to subtract? Borrow 1 ten.", "Then do the tens."],
    example: { q: "52 − 27 = ?", work: ["2 − 7 won't go, so borrow a ten: 12 − 7 = 5", "4 tens − 2 tens = 2 tens"], a: "25" },
  }),
  sheet(2, "place-value", "Place Value to 1,000", {
    short: "Place Value", make: g2PlaceValue,
    description: "Free printable grade 2 place value worksheet: hundreds, tens and ones with base-ten blocks, digit values, expanded form and comparing. With answers.",
    shortAnswer: "In a three-digit number the digits count hundreds, tens and ones. In 472 the 4 is worth 400, the 7 is worth 70 and the 2 is worth 2.",
    steps: ["Say which place the digit is in: hundreds, tens or ones.", "Multiply the digit by 100, 10 or 1.", "To compare, start with the hundreds, then the tens, then the ones."],
    example: { q: "What is the value of the 3 in 836?", work: ["The 3 is in the tens place", "3 tens = 30"], a: "30" },
  }),
  sheet(2, "telling-time", "Telling Time to Five Minutes", {
    short: "Telling Time", make: g2Time,
    description: "Free printable grade 2 telling time worksheet: read 12 clocks to the nearest five minutes, with a simple method and an answer key.",
    shortAnswer: "The short hand gives the hour it has passed. The long hand gives the minutes: count by fives from 12, so 1 is 5 minutes, 2 is 10 and so on.",
    steps: ["Short hand: which number did it pass last? That's the hour.", "Long hand: count by fives from the 12.", "Write hour : minutes."],
    example: { q: "The short hand is just past 2 and the long hand points to 4. What time is it?", work: ["The hour is 2", "Count by fives to the 4: 5, 10, 15, 20"], a: "2:20" },
  }),
  sheet(2, "money", "Counting Coins", {
    short: "Money", make: g2Money,
    description: "Free printable grade 2 money worksheet: count quarters, dimes, nickels and pennies, then work out totals and change. With pictures and answers.",
    shortAnswer: "A quarter is 25¢, a dime 10¢, a nickel 5¢ and a penny 1¢. Start with the biggest coins and count up.",
    steps: ["Sort the coins from biggest value to smallest.", "Count on: quarters by 25, dimes by 10, nickels by 5, pennies by 1.", "For change, subtract the price from what you paid."],
    example: { q: "How much is 1 quarter, 2 dimes and 1 penny?", work: ["Quarter: 25", "Dimes: 35, 45", "Penny: 46"], a: "46¢" },
  }),
  sheet(2, "arrays-skip-counting", "Arrays, Odd and Even, Skip Counting", {
    short: "Arrays and Skip Counting", make: g2Arrays,
    description: "Free printable grade 2 worksheet: count dots in rows, tell odd from even and skip count by 2s, 5s and 10s. 20 problems with an answer key.",
    shortAnswer: "Things in equal rows can be counted by adding the rows: 3 rows of 4 is 4 + 4 + 4 = 12. This is the first step towards multiplication.",
    steps: ["Count how many are in one row.", "Add that number once for each row.", "Even numbers split into pairs with none left over; odd numbers leave one."],
    example: { q: "How many dots are in 3 rows of 4?", work: ["Each row has 4", "4 + 4 + 4 = 12"], a: "12" },
  }),
];
