import { describe, it, expect } from 'vitest';
import { WORKSHEETS, WORKSHEET_BY_SLUG, WORKSHEETS_HUB, WORKSHEET_GROUPS, relatedWorksheets, worksheetTopic, gcd, lcm, primeFactorization, frac, remake } from '@shared/worksheets';
import { rng } from '@shared/worksheets-data/core';
import { ROUND, makeRound, mark, starsFor, toQuestion } from '@shared/worksheets-data/play';
import { CREATURES } from '@shared/worksheets-data/cards';
import {
  buildWorksheetMeta, buildWorksheetsHubMeta, renderWorksheetSnapshot, renderWorksheetsHubSnapshot, renderWorksheetMarkdown,
  renderProductExtras, buildPageMeta, buildLlmsTxt, isKnownPath, isNoindexPath,
} from '../seo';
import { PRODUCT_AREAS, PRODUCT_FAQ } from '../../client/src/data/productFaq';

const base = 'https://www.basicstutor.com';

describe('worksheet math', () => {
  it('computes GCF, LCM, prime factorization and fractions', () => {
    expect(gcd(24, 36)).toBe(12);
    expect(lcm(6, 8)).toBe(24);
    expect(primeFactorization(90)).toBe('2 × 3² × 5');
    expect(primeFactorization(128)).toBe('2⁷');
    expect(frac(10, 12)).toBe('5/6');
    expect(frac(12, 4)).toBe('3');
  });

  it('every worksheet has distinct, answered problems, and new versions keep the same size', () => {
    for (const w of WORKSHEETS) {
      expect(w.problems, w.slug).toEqual(w.parts.flatMap((p) => p.problems));
      expect(w.problems.length, w.slug).toBeGreaterThanOrEqual(8);
      for (let v = 0; v < 12; v++) {
        const x = remake(w, v);
        expect(x.problems.length, `${w.slug} v${v}`).toBe(w.problems.length);
        const qs = x.problems.map((p) => p.q);
        expect(new Set(qs).size, `${w.slug} v${v}`).toBe(qs.length);
        expect(qs, `${w.slug} v${v} repeats its worked example`).not.toContain(w.example.q);
        for (const p of x.problems) expect(p.a, p.q).toBeTruthy();
      }
      expect(remake(w, 0).problems).toEqual(w.problems); // the page never changes by itself
      const said = w.description.match(/\b(\d+) (?:problems|clocks)/);
      if (said) expect(Number(said[1]), w.slug).toBe(w.problems.length);
    }
  });
});

/** Numbers in a problem, reading "−7" as -7. */
const nums = (s: string) => (s.replace(/,(?=\d{3})/g, '').match(/[−-]?\d+(\.\d+)?/g) ?? []).map((x) => Number(x.replace('−', '-')));
/** Superscripts as numbers: "x⁻³" -> [-3] */
const ups = (s: string) => (s.match(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g) ?? []).map((e) => Number(Array.from(e).map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join('')));
/** Works out a written expression: fractions, mixed numbers, powers, brackets. */
function evaluate(expr: string, x = 0): number {
  const js = expr
    .replace(/,(?=\d{3})/g, '')
    .replace(/(\d+) (\d+\/\d+)/g, '($1+$2)')
    .replace(/(\d+)\/(\d+)/g, '($1/$2)')
    .replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (e) => `**(${ups(e)[0]})`)
    .replace(/(\d)([a-z(])/g, '$1*$2').replace(/(?<=\))x/g, '*x')
    .replace(/[a-z]/g, `(${x})`)
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\[/g, '(').replace(/\]/g, ')');
  expect(js, expr).toMatch(/^[\d+\-*/(). ]+$/);
  return Function(`"use strict"; return (${js});`)();
}
const VERSIONS = 15;
/** Every problem in several versions of one sheet. */
const all = (slug: string) => {
  const w = WORKSHEET_BY_SLUG[slug];
  expect(w, slug).toBeTruthy();
  return Array.from({ length: VERSIONS }, (_, v) => remake(w, v).problems).flat();
};
/** The answer as one number (last form when two are given; notes in brackets dropped). */
const value = (a: string) => evaluate(a.replace(/^about /, '').replace(/ \(.*\)$/, '').split(' = ').pop()!.replace(/\$/g, '').match(/^[−\d., /]*\d/)![0]);

describe('answers, worked out again a different way, over several versions of each sheet', () => {
  it('every "sum = ?" and "Evaluate" problem', () => {
    let checked = 0;
    for (const w of WORKSHEETS) for (const p of all(w.slug)) {
      const m = p.q.match(/^(?:Evaluate:? )?([−\d(][^?A-Za-z:]*?)(?: = \?|\.)?$/);
      if (!m || !/[+−×÷⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(m[1]) || /, /.test(m[1])) continue;
      const rem = p.a.match(/^(\d+) R (\d+)$/);
      if (rem) {
        const [n, d] = nums(m[1].replace('÷', ' '));
        expect([Math.floor(n / d), n % d], p.q).toEqual([Number(rem[1]), Number(rem[2])]);
      } else {
        for (const form of p.a.split(' = ')) expect(evaluate(form), `${w.slug}: ${p.q} -> ${p.a}`).toBeCloseTo(evaluate(m[1]), 9);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(3000);
  });

  it('missing numbers: putting the answer in the gap makes it true', () => {
    let checked = 0;
    for (const w of WORKSHEETS) for (const p of all(w.slug)) {
      const m = p.q.match(/^(?:Find the missing number: )?([^A-Za-z]*\?[^A-Za-z]*) = ([^A-Za-z]+)$|^(?:Find the missing number: )?([^A-Za-z?]+) = ([^A-Za-z]*\?[^A-Za-z]+)$/);
      if (!m) continue;
      const [l, r] = [m[1] ?? m[3], m[2] ?? m[4]].map((s) => evaluate(s.replace('?', p.a).replace(':', '/')));
      expect(l, `${w.slug}: ${p.q} -> ${p.a}`).toBeCloseTo(r, 9);
      checked++;
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('equations: the answer makes both sides equal', () => {
    let checked = 0;
    for (const slug of ['grade-6-one-step-equations', 'grade-7-two-step-equations', 'grade-8-linear-equations']) for (const p of all(slug)) {
      const m = p.q.match(/^Solve: (.+) = (.+)$/);
      if (!m) continue;
      const x = Number(p.a.split(' = ')[1].replace('−', '-'));
      expect(evaluate(m[1], x), p.q).toBeCloseTo(evaluate(m[2], x), 9);
      checked++;
    }
    for (const p of all('grade-8-systems-of-equations')) {
      const m = p.q.match(/^Solve: (.+) = (.+) and (.+) = (.+)$/);
      if (!m) continue;
      const [x, y] = nums(p.a);
      const at = (s: string) => evaluate(s.replace(/y/g, `*(${y})`).replace(/(^|[ (])\*/g, '$1').replace('−', '-').replace(/−/g, '-'), x);
      expect(at(m[1]), p.q).toBeCloseTo(at(m[2]), 9);
      expect(at(m[3]), p.q).toBeCloseTo(at(m[4]), 9);
      checked++;
    }
    expect(checked).toBeGreaterThan(600);
  });

  it('comparing, ordering, rounding, patterns and yes-or-no questions', () => {
    let checked = 0;
    for (const w of WORKSHEETS) for (const p of all(w.slug)) {
      let m: RegExpMatchArray | null;
      const id = `${w.slug}: ${p.q} -> ${p.a}`;
      if ((m = p.q.match(/^Which (?:number |temperature )?is (greater|colder): (.+) or (.+)\?$/))) {
        const [a, b] = [m[2], m[3]], [x, y] = [a, b].map((s) => evaluate(s.replace('°F', '')));
        expect(x, id).not.toBe(y);
        expect(p.a, id).toBe((m[1] === 'greater') === x > y ? a : b);
      } else if ((m = p.q.match(/^Compare (\S+) and (\S+) with/))) {
        const [x, y] = [Number(m[1]), Number(m[2])];
        expect(p.a, id).toBe(`${m[1]} ${x < y ? '<' : x > y ? '>' : '='} ${m[2]}`);
      } else if (p.q.startsWith('Put in order')) expect(nums(p.a), id).toEqual([...nums(p.q)].sort((x, y) => x - y));
      else if ((m = p.q.match(/^Round (\d+) to the nearest (ten|hundred)\.$/))) expect(Number(p.a), id).toBe(Math.round(Number(m[1]) / (m[2] === 'ten' ? 10 : 100)) * (m[2] === 'ten' ? 10 : 100));
      else if ((m = p.q.match(/^(\d+), (\d+), (\d+), \?$/))) expect(Number(p.a) - Number(m[3]), id).toBe(Number(m[2]) - Number(m[1]));
      else if ((m = p.q.match(/^Is (\d+) odd or even/))) expect(p.a, id).toBe(Number(m[1]) % 2 ? 'odd' : 'even');
      else if ((m = p.q.match(/^Is (\d+) prime or composite/))) {
        const n = Number(m[1]);
        expect(p.a.startsWith('prime'), id).toBe(!Array.from({ length: n - 2 }, (_, i) => i + 2).some((d) => n % d === 0));
      } else if ((m = p.q.match(/^True or false: (\d+) is a multiple of (\d+)/))) expect(p.a.startsWith('true'), id).toBe(Number(m[1]) % Number(m[2]) === 0);
      else if ((m = p.q.match(/sides (\d+), (\d+) and (\d+)\. Is it a right/))) expect(p.a, id).toBe(Number(m[1]) ** 2 + Number(m[2]) ** 2 === Number(m[3]) ** 2 ? 'yes' : 'no');
      else continue;
      checked++;
    }
    expect(checked).toBeGreaterThan(1500);
  });

  it('counting pictures, clocks, coins and dots match what is drawn', () => {
    const seen = new Set<string>();
    for (const w of WORKSHEETS) for (const p of all(w.slug)) {
      const a = p.art, id = `${w.slug}: ${p.q} -> ${p.a}`;
      if (!a) continue;
      seen.add(a.kind);
      if (a.kind === 'count') expect(Number(p.a), id).toBe(a.n - (a.crossed ?? 0));
      else if (a.kind === 'groups') a.labels ? expect(p.a, id).toBe((a.a > a.b) === p.q.includes('more') ? 'A' : 'B') : expect(Number(p.a), id).toBe(a.a + a.b);
      else if (a.kind === 'shape' && !/^\d/.test(p.a)) expect(p.a, id).toContain(a.name);
      else if (a.kind === 'blocks') expect(Number(p.a), id).toBe(a.hundreds * 100 + a.tens * 10 + a.ones);
      else if (a.kind === 'clock') expect(p.a, id).toBe(`${a.h}:${String(a.m).padStart(2, '0')}`);
      else if (a.kind === 'coins') expect(p.a, id).toBe(`${a.coins.reduce((x, y) => x + y, 0)}¢`);
      else if (a.kind === 'array') expect(Number(p.a), id).toBe(a.rows * a.cols);
      else if (a.kind === 'line' && !p.q.startsWith('Round')) expect(value(p.a), id).toBeCloseTo(a.from + (a.mark * (a.to - a.from)) / a.parts, 9);
      else if (a.kind === 'line') expect(a.from + a.mark, id).toBe(nums(p.q)[0]);
      else if (a.kind === 'rect') expect(nums(p.a)[0], id).toBe(a.l * a.w);
      else if (a.kind === 'box') expect(nums(p.a)[0], id).toBe(a.l * a.w * a.h);
      else if (a.kind === 'angle') a.of ? expect(nums(p.a)[0], id).toBe(a.of - a.deg) : expect(p.a, id).toBe(a.deg < 90 ? 'acute' : a.deg > 90 ? 'obtuse' : 'right');
      else if (a.kind === 'right') { const [x, y, z] = [a.a, a.b, a.c].map((s) => (s === '?' ? Number(p.a) : Number(s))); expect(x * x + y * y, id).toBe(z * z); }
      else if (a.kind === 'plane') {
        const [[x0, y0], q2] = a.points;
        if (a.line) expect(value(p.a), id).toBeCloseTo((q2[1] - y0) / (q2[0] - x0), 9);
        else expect(nums(p.a), id).toEqual([x0, y0]);
      } else if (a.kind === 'stack') expect(`${a.top} ${a.op} ${a.bottom} = ?`, id).toBe(p.q);
      else if (a.kind === 'longdiv') expect(nums(p.q.replace('÷', ' ')), id).toEqual([a.n, a.d]);
    }
    expect(seen.size).toBeGreaterThanOrEqual(16);
  });

  it('GCF, LCM, factors and prime factorization', () => {
    for (const p of all('gcf')) expect(Number(p.a), p.q).toBe(nums(p.q).reduce(gcd));
    for (const p of all('lcm')) { const [a, b] = nums(p.q); expect(nums(p.a)[0], p.q).toBe(lcm(a, b)); }
    for (const p of all('gcf-word-problems')) {
      const [a, b] = nums(p.q), g = gcd(a, b), ans = nums(p.a);
      expect(ans[0], p.q).toBe(g);
      if (ans.length === 3) expect(ans.slice(1), p.q).toEqual([a / g, b / g]);
      expect(ans.slice(1).every((n) => n >= 2), p.q).toBe(true); // no "1 roses"
    }
    for (const p of all('gcf-and-lcm')) {
      const [a, b] = nums(p.q);
      if (p.q.startsWith('Find')) expect(p.a).toBe(`GCF = ${gcd(a, b)}, LCM = ${lcm(a, b)}`);
      else expect(nums(p.a)[0], p.q).toBe(p.a.endsWith('(LCM)') ? lcm(a, b) : gcd(a, b));
    }
    for (const p of all('gcf-distributive-property')) {
      const [a, b] = nums(p.q), m = p.a.match(/^(\d+)\((\d*)x? \+ (\d+)\)$/)!;
      const [g, k, c] = [Number(m[1]), Number(m[2] || 1), Number(m[3])];
      expect([g, g * k, g * c, gcd(k, c)], p.q).toEqual([gcd(a, b), a, b, 1]);
    }
    for (const p of all('prime-factorization')) {
      const [n, f] = p.q.startsWith('What') ? [Number(p.a), p.q.match(/factorization (.+)\?/)![1]] : [nums(p.q)[0], p.a];
      expect(evaluate(f), p.q).toBe(n);
      for (const x of f.split(' × ')) expect(primeFactorization(nums(x)[0]), p.q).toBe(String(nums(x)[0])); // each one prime
    }
    for (const p of all('grade-4-factors-multiples')) {
      const [n] = nums(p.q);
      if (p.q.startsWith('List')) expect(nums(p.a), p.q).toEqual(Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0));
      if (p.q.startsWith('Write')) expect(nums(p.a), p.q).toEqual([1, 2, 3, 4, 5].map((k) => k * n));
    }
  });

  it('percents, percent change, circles and probability', () => {
    for (const p of all('grade-6-percents')) {
      const [x, y] = nums(p.q);
      if (/^What is \d+% of/.test(p.q)) expect(Number(p.a), p.q).toBeCloseTo((x * y) / 100, 9);
      else if (p.q.includes('as a fraction')) expect(p.a).toBe(frac(x, 100));
      else if (p.q.includes('as a decimal')) expect(Number(p.a)).toBe(x / 100);
      else if (p.q.includes('of what number')) expect((y * Number(p.a)) / 100, p.q).toBeCloseTo(x, 9);
      else if (p.q.includes('What percent')) expect((nums(p.a)[0] * y) / 100, p.q).toBeCloseTo(x, 9);
      else expect(nums(p.a)[0], p.q).toBeCloseTo((x * y) / 100, 9);
    }
    for (const p of all('grade-7-percent-change')) {
      const q = nums(p.q), [a] = nums(p.a);
      if (/^Increase/.test(p.q)) expect(a, p.q).toBeCloseTo(q[0] * (1 + q[1] / 100), 9);
      else if (/^Decrease/.test(p.q)) expect(a, p.q).toBeCloseTo(q[0] * (1 - q[1] / 100), 9);
      else if (/^A value/.test(p.q)) { expect((a / 100) * q[0], p.q).toBeCloseTo(Math.abs(q[1] - q[0]), 9); expect(p.a.endsWith(q[1] > q[0] ? 'increase' : 'decrease'), p.q).toBe(true); }
      else if (/interest/.test(p.q)) expect(a, p.q).toBeCloseTo((q[0] * q[1] * q[2]) / 100, 9);
      else expect(a, p.q).toBeCloseTo(q[0] * (1 + (/off/.test(p.q) ? -1 : 1) * (q[1] / 100)), 9);
    }
    for (const p of all('grade-7-circles')) {
      const [n] = nums(p.q), radius = /radius|within/.test(p.q) ? n : n / 2;
      expect(nums(p.a)[0], p.q).toBeCloseTo(/area/i.test(p.q) ? 3.14 * radius * radius : 6.28 * radius, 6);
    }
    for (const p of all('grade-7-probability')) {
      const [r, b, g] = nums(p.q);
      if (p.q.startsWith('A bag')) expect(value(p.a), p.q).toBeCloseTo((/red marble/.test(p.q) ? r : r + g) / (r + b + g), 9);
    }
  });

  it('powers and scientific notation', () => {
    for (const p of all('grade-8-exponents')) {
      const e = ups(p.q);
      if (/ × .*single/.test(p.q)) expect(ups(p.a)[0] ?? 1, p.q).toBe(e[0] + e[1]);
      else if (/ ÷ .*single/.test(p.q)) expect(ups(p.a)[0] ?? 1, p.q).toBe(e[0] - e[1]);
      else if (/single/.test(p.q)) expect(ups(p.a)[0], p.q).toBe(e[0] * e[1]);
      else if (/as a fraction/.test(p.q)) expect(value(p.a), p.q).toBeCloseTo(nums(p.q)[0] ** e[0], 12);
    }
    for (const p of all('grade-8-scientific-notation')) {
      const m = p.q.match(/^Write (.+?) (?:in|as an)|^Multiply (.+)\. Give/);
      if (m) expect(evaluate(p.a) / evaluate(m[2] ?? m[1]), p.q).toBeCloseTo(1, 9);
    }
  });

  it('worked examples', () => {
    expect([gcd(12, 18), lcm(12, 18)]).toEqual([6, 36]);
    for (const w of WORKSHEETS) {
      const m = w.example.q.match(/^([−\d(][^?A-Za-z:]*) = \?$/);
      if (m && !/ R /.test(w.example.a)) expect(value(w.example.a), w.slug).toBeCloseTo(evaluate(m[1]), 9);
    }
  });
});

describe('playing a worksheet', () => {
  it('every sheet gives ten different questions, each of which its own answer solves', () => {
    for (const w of WORKSHEETS) for (let v = 1; v <= 6; v++) {
      const qs = makeRound(remake(w, v), v, () => remake(w, v + 1000));
      expect(qs.length, w.slug).toBe(ROUND);
      expect(new Set(qs.map((q) => q.q)).size, w.slug).toBe(ROUND);
      for (const q of qs) {
        if (q.kind === 'choice') {
          expect(new Set(q.choices).size, q.q).toBe(q.choices.length);
          for (const c of q.choices) expect(mark(q, c), q.q).toBe(c === q.right ? 'right' : 'wrong');
        } else {
          expect(mark(q, q.form === 'number' ? q.a.replace(/ \(.*\)$/, '').split(' = ').pop()! : q.a.replace(/ \(.*\)$/, (m) => (q.form === 'pair' ? m : ''))), `${q.q} -> ${q.a}`).toBe('right');
          expect(mark(q, '987654321')).not.toBe('right');
          expect(mark(q, 'cat')).toBe('unreadable');
        }
      }
    }
  });

  it('accepts the ways people write an answer', () => {
    const ask = (q: string, a: string) => { const x = toQuestion(rng('t'), { q, a }, []); expect(x?.kind, q).toBe('type'); return (s: string) => mark(x!, s); };
    const mixed = ask('4/9 × 7 = ?', '28/9 = 3 1/9');
    expect([mixed('28/9'), mixed('3 1/9'), mixed(' 56/18 '), mixed('3')]).toEqual(['right', 'right', 'right', 'wrong']);
    const simple = ask('Write 8/12 in simplest form.', '2/3');
    expect([simple('2/3'), simple('4/6'), simple('3/4')]).toEqual(['right', 'simplify', 'wrong']);
    const cents = ask('How much money is 3 dimes?', '30¢');
    expect([cents('30'), cents('30¢'), cents('$0.30'), cents('30 cents')]).toEqual(['right', 'right', 'right', 'right']);
    const big = ask('82 × 57 = ?', '4,674');
    expect([big('4674'), big('4,674'), big('4,6')]).toEqual(['right', 'right', 'unreadable']);
    const neg = ask('Solve: 3x + 2 = −4', 'x = −2');
    expect([neg('-2'), neg('−2'), neg('x = -2'), neg('2')]).toEqual(['right', 'right', 'right', 'wrong']);
    const time = ask('What time is it?', '3:30');
    expect([time('3:30'), time('330'), time('4:30')]).toEqual(['right', 'unreadable', 'wrong']);
    const ratio = ask('Write the ratio 9:54 in simplest form.', '1:6');
    expect([ratio('1:6'), ratio('2:12'), ratio('6:1')]).toEqual(['right', 'simplify', 'wrong']);
    expect(ask('492 ÷ 7 = ?', '70 R 2')('70r2')).toBe('right');
    expect(ask('One is 90°. What is the other?', '90°')('')).toBe('unreadable');
  });

  it('stars: 7 wins the card, 9 adds one, 10 is gold', () => {
    expect([0, 6, 7, 8, 9, 10].map(starsFor)).toEqual([0, 0, 1, 1, 2, 3]);
  });

  it('every worksheet has its own creature with its own name', () => {
    expect(Object.keys(CREATURES).sort()).toEqual(WORKSHEETS.map((w) => w.slug).sort());
    expect(new Set(Object.values(CREATURES).map((c) => c.name)).size).toBe(WORKSHEETS.length);
  });

  it('the cards page is private to the reader, so search engines skip it', () => {
    expect(isKnownPath('/cards')).toBe(true);
    expect(isNoindexPath('/cards')).toBe(true);
  });
});

describe('worksheet groups', () => {
  it('every worksheet is in a hub section, and each section has several', () => {
    for (const w of WORKSHEETS) expect(WORKSHEET_GROUPS.map((g) => g.id)).toContain(w.group);
    for (const g of WORKSHEET_GROUPS) expect(WORKSHEETS.filter((w) => w.group === g.id).length).toBeGreaterThanOrEqual(5);
    expect(new Set(WORKSHEETS.map((w) => w.slug)).size).toBe(WORKSHEETS.length);
    expect(WORKSHEETS.length).toBe(58);
  });

  it('short topic names drop the grade and stay unique', () => {
    expect(worksheetTopic(WORKSHEET_BY_SLUG['grade-3-division'])).toBe('Division');
    expect(worksheetTopic(WORKSHEET_BY_SLUG['gcf'])).toBe('Greatest Common Factor (GCF)');
    expect(worksheetTopic(WORKSHEET_BY_SLUG['gcf-distributive-property'])).toBe('GCF and the Distributive Property');
    const names = WORKSHEETS.map(worksheetTopic);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) expect(n).not.toMatch(/worksheet/i);
  });

  it('related worksheets list the same section first and skip the page itself', () => {
    const w = WORKSHEET_BY_SLUG['grade-3-rounding'];
    const rel = relatedWorksheets(w);
    expect(rel).toHaveLength(WORKSHEETS.length - 1);
    expect(rel.map((o) => o.slug)).not.toContain(w.slug);
    const firstOther = rel.findIndex((o) => o.group !== w.group);
    expect(rel.slice(0, firstOther).every((o) => o.group === 'grade-3')).toBe(true);
    expect(rel.slice(firstOther).every((o) => o.group !== 'grade-3')).toBe(true);
    expect(['grade-2', 'grade-4']).toContain(rel[firstOther].group); // then the nearest grades
  });

  it('hub snapshot has a heading per section; llms.txt lists every worksheet', () => {
    const html = renderWorksheetsHubSnapshot();
    for (const g of WORKSHEET_GROUPS) expect(html).toContain(`>${g.h2}</h2>`);
    expect(html).toContain('href="/worksheets/grade-6-percents"');
    expect(html).toContain('href="/worksheets/gcf-word-problems"');
    const txt = buildLlmsTxt(base, []);
    expect(txt).toContain('### Grade 3 math worksheets');
    for (const w of WORKSHEETS) expect(txt).toContain(`${base}/worksheets/${w.slug}`);
    expect(isKnownPath('/worksheets/grade-3-division')).toBe(true);
  });
});

describe('worksheet pages', () => {
  it('have unique titles under 60 chars and are known routes', () => {
    const titles = [WORKSHEETS_HUB.title, ...WORKSHEETS.map((w) => w.title)];
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t.length).toBeLessThanOrEqual(60);
    expect(isKnownPath('/worksheets')).toBe(true);
    expect(isKnownPath('/worksheets/gcf')).toBe(true);
  });

  it('snapshot carries the problems, the answer key and crawlable links', () => {
    const w = WORKSHEET_BY_SLUG.gcf;
    const html = renderWorksheetSnapshot(w);
    expect(html).toContain('Greatest Common Factor (GCF) Worksheet');
    expect(html).toContain(w.problems[0].q);
    expect(html).toContain('Answer key');
    expect(html).toContain('href="/homework"');
    expect(html).toContain('href="/topic/how-prime-numbers-work"');
    expect(html).toContain('href="/worksheets/lcm"');
    expect(renderWorksheetsHubSnapshot()).toContain('href="/worksheets/grade-6-ratios"');
  });

  it('meta has LearningResource + breadcrumbs; hub lists every worksheet', () => {
    const meta = buildWorksheetMeta(WORKSHEET_BY_SLUG['grade-3-fractions'], base);
    expect(meta.url).toBe(`${base}/worksheets/grade-3-fractions`);
    const graph = (meta.jsonLd as any)['@graph'];
    expect(graph[0]['@type']).toBe('LearningResource');
    expect(graph[0].learningResourceType).toBe('Worksheet');
    expect(graph[1].itemListElement).toHaveLength(3);
    const hub = buildWorksheetsHubMeta(base).jsonLd as any;
    expect(hub.mainEntity.numberOfItems).toBe(WORKSHEETS.length);
  });

  it('Markdown copy has problems and answers', () => {
    const md = renderWorksheetMarkdown(WORKSHEET_BY_SLUG.lcm, base);
    expect(md.startsWith('# Least Common Multiple (LCM) Worksheet')).toBe(true);
    expect(md).toContain('## Answer key');
    expect(md).toContain(`${base}/worksheets/lcm`);
  });

  it('llms.txt lists the worksheets and test prep', () => {
    const txt = buildLlmsTxt(base, []);
    expect(txt).toContain(`${base}/worksheets/gcf`);
    expect(txt).toContain(`${base}/test-prep`);
  });
});

describe('product area pages', () => {
  it('each area page carries a FAQ and links to every other area', () => {
    for (const path of ['/topics', '/homework', '/test-prep', '/tutor']) {
      expect(PRODUCT_FAQ[path].length).toBeGreaterThanOrEqual(3);
      const html = renderProductExtras(path);
      expect(html).toContain(PRODUCT_FAQ[path][0].q.replace(/'/g, '&#39;'));
      for (const area of PRODUCT_AREAS.filter((a) => a.href !== path)) expect(html).toContain(`href="${area.href}"`);
      expect(html).not.toContain(`href="${path}"`);
    }
  });

  it('FAQPage markup matches the visible FAQ', () => {
    const ld = buildPageMeta('/homework', base)!.jsonLd as any;
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity.map((q: any) => q.name)).toEqual(PRODUCT_FAQ['/homework'].map((f) => f.q));
    const lib = buildPageMeta('/topics', base)!.jsonLd as any;
    expect(lib['@graph'].map((n: any) => n['@type'])).toEqual(['CollectionPage', 'FAQPage']);
  });
});
