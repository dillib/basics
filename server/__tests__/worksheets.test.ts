import { describe, it, expect } from 'vitest';
import { WORKSHEETS, WORKSHEET_BY_SLUG, WORKSHEETS_HUB, WORKSHEET_GROUPS, relatedWorksheets, worksheetTopic, gcd, lcm, primeFactorization, frac, roundTo } from '@shared/worksheets';
import {
  buildWorksheetMeta, buildWorksheetsHubMeta, renderWorksheetSnapshot, renderWorksheetsHubSnapshot, renderWorksheetMarkdown,
  renderProductExtras, buildPageMeta, buildLlmsTxt, isKnownPath,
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

  it('every worksheet has 20 distinct problems with answers', () => {
    for (const w of WORKSHEETS) {
      expect(w.problems).toHaveLength(20);
      expect(new Set(w.problems.map((p) => p.q)).size).toBe(20);
      for (const p of w.problems) expect(p.a).toBeTruthy();
    }
  });

  it('GCF and LCM answers are correct', () => {
    for (const p of WORKSHEET_BY_SLUG.gcf.problems) {
      const nums = p.q.match(/\d+/g)!.map(Number);
      expect(Number(p.a)).toBe(nums.reduce(gcd));
    }
    for (const p of WORKSHEET_BY_SLUG.lcm.problems.filter((x) => x.q.startsWith('Find'))) {
      const [a, b] = p.q.match(/\d+/g)!.map(Number);
      expect(Number(p.a)).toBe(lcm(a, b));
    }
  });
});

/** Numbers in a problem, reading "−7" as -7. */
const nums = (s: string) => (s.match(/[−-]?\d+(\.\d+)?/g) ?? []).map((x) => Number(x.replace('−', '-')));
const problems = (slug: string) => {
  const w = WORKSHEET_BY_SLUG[slug];
  expect(w, slug).toBeTruthy();
  return w.problems;
};

describe('new worksheet answers are correct', () => {
  it('GCF word problems: count is the GCF, and each group gets a/GCF and b/GCF', () => {
    for (const p of problems('gcf-word-problems')) {
      const [a, b] = nums(p.q);
      const g = gcd(a, b);
      const ans = nums(p.a);
      expect(ans[0], p.q).toBe(g);
      if (ans.length === 3) expect(ans.slice(1), p.q).toEqual([a / g, b / g]);
      expect(ans.slice(1).every((n) => n >= 2), p.q).toBe(true); // no "1 roses"
    }
  });

  it('GCF and LCM: pairs and the GCF-or-LCM word problems', () => {
    for (const p of problems('gcf-and-lcm')) {
      const [a, b] = nums(p.q);
      if (p.q.startsWith('Find')) expect(p.a).toBe(`GCF = ${gcd(a, b)}, LCM = ${lcm(a, b)}`);
      else if (p.a.endsWith('(LCM)')) expect(nums(p.a)[0], p.q).toBe(lcm(a, b));
      else {
        expect(p.a.endsWith('(GCF)')).toBe(true);
        expect(nums(p.a)[0], p.q).toBe(gcd(a, b));
      }
    }
  });

  it('GCF and the distributive property: g(m + n) with g = GCF and nothing left to factor', () => {
    for (const p of problems('gcf-distributive-property')) {
      const [a, b] = nums(p.q);
      const m = p.a.match(/^(\d+)\((\d*)x? \+ (\d+)\)$/);
      expect(m, p.a).toBeTruthy();
      const [g, k, c] = [Number(m![1]), Number(m![2] || 1), Number(m![3])];
      expect(g).toBe(gcd(a, b));
      expect([g * k, g * c]).toEqual([a, b]);
      expect(gcd(k, c)).toBe(1);
      expect(Math.max(a, b)).toBeLessThanOrEqual(100);
    }
  });

  it('percents', () => {
    for (const p of problems('grade-6-percents')) {
      const [x, y] = nums(p.q);
      if (/^What is \d+% of/.test(p.q)) expect(Number(p.a)).toBe((x * y) / 100);
      else if (p.q.includes('as a fraction')) expect(p.a).toBe(frac(x, 100));
      else if (p.q.includes('as a decimal')) expect(Number(p.a)).toBe(x / 100);
      else if (p.q.includes('of what number')) expect((y * Number(p.a)) / 100).toBe(x);
      else expect(p.a).toBe(`$${(x * y) / 100}`); // sale: costs $x, y% off
      if (!p.q.includes('decimal') && !p.q.includes('fraction')) expect(Number.isInteger(nums(p.a)[0]), p.q).toBe(true);
    }
  });

  it('exponents and order of operations (checked by evaluating the expression)', () => {
    const sup: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
    for (const p of problems('grade-6-order-of-operations')) {
      const js = p.q
        .replace(/^Evaluate:? /, '')
        .replace(/\.$/, '')
        .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (e) => `**${e.split('').map((c) => sup[c]).join('')}`)
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/−/g, '-');
      expect(js, p.q).toMatch(/^[\d+\-*/() ]+$/);
      const value = Function(`"use strict"; return (${js});`)();
      expect(Number.isInteger(value), p.q).toBe(true);
      expect(Number(p.a), p.q).toBe(value);
      expect(value).toBeGreaterThan(0);
    }
  });

  it('one-step equations: the answer makes the equation true', () => {
    for (const p of problems('grade-6-one-step-equations')) {
      const m = p.q.match(/^Solve: (\d*)([a-z]) (?:([+−÷]) (\d+) = (\d+)|= (\d+))$/);
      expect(m, p.q).toBeTruthy();
      const [, coef, v, op, n1, n2, prod] = m!;
      const sol = p.a.match(new RegExp(`^${v} = (\\d+)$`));
      expect(sol, p.a).toBeTruthy();
      const x = Number(sol![1]);
      if (prod) expect(Number(coef) * x).toBe(Number(prod));
      else if (op === '+') expect(x + Number(n1)).toBe(Number(n2));
      else if (op === '−') expect(x - Number(n1)).toBe(Number(n2));
      else expect(x / Number(n1)).toBe(Number(n2));
      expect(x).toBeGreaterThan(0);
    }
  });

  it('integers: absolute value, opposites, comparing and ordering', () => {
    for (const p of problems('grade-6-integers')) {
      const q = nums(p.q), a = nums(p.a);
      if (p.q.startsWith('What is |')) expect(a[0]).toBe(Math.abs(q[0]));
      else if (p.q.includes('opposite')) expect(a[0]).toBe(-q[0]);
      else if (p.q.includes('greater')) expect(a[0]).toBe(Math.max(...q));
      else if (p.q.includes('colder')) expect(a[0]).toBe(Math.min(...q));
      else expect(a).toEqual([...q].sort((x, y) => x - y));
    }
  });

  it('grade 3 division', () => {
    for (const p of problems('grade-3-division')) {
      const [a, b] = nums(p.q);
      expect(nums(p.a)[0]).toBe(a / b);
      expect(Number.isInteger(a / b)).toBe(true);
      expect(a).toBeLessThanOrEqual(100);
    }
  });

  it('grade 3 area and perimeter', () => {
    for (const p of problems('grade-3-area-perimeter')) {
      const q = nums(p.q), [ans] = nums(p.a);
      if (p.q.startsWith('A square')) expect(ans).toBe(p.q.includes('area') ? q[0] * q[0] : 4 * q[0]);
      else if (p.q.includes('How wide')) expect(ans * q[1]).toBe(q[0]);
      else expect(ans).toBe(p.q.includes('area') ? q[0] * q[1] : 2 * (q[0] + q[1]));
      expect(p.a.endsWith(p.q.endsWith('area?') ? 'square units' : ' units')).toBe(true);
    }
  });

  it('grade 3 rounding (half rounds up)', () => {
    expect(roundTo(345, 10)).toBe(350);
    expect(roundTo(350, 100)).toBe(400);
    expect(roundTo(349, 100)).toBe(300);
    for (const p of problems('grade-3-rounding')) {
      const [n] = nums(p.q);
      expect(Number(p.a)).toBe(roundTo(n, p.q.includes('hundred') ? 100 : 10));
    }
  });

  it('grade 3 adding and subtracting to 1,000', () => {
    for (const p of problems('grade-3-addition-subtraction')) {
      const [a, b] = nums(p.q.replace(/−/g, ' minus '));
      const ans = nums(p.a)[0];
      const adds = p.q.includes('+') || p.q.includes('more');
      expect(ans, p.q).toBe(adds ? a + b : a - b);
      expect(ans).toBeGreaterThan(0);
      expect(ans).toBeLessThanOrEqual(1000);
    }
  });

  it('worked examples are right too', () => {
    expect(gcd(24, 36)).toBe(12);
    expect([gcd(12, 18), lcm(12, 18)]).toEqual([6, 36]);
    expect(4 * 9 + 4 * 2).toBe(36 + 8);
    expect(0.3 * 80).toBeCloseTo(24);
    expect(4 + 2 * 3 ** 2).toBe(22);
    expect(23 - 9).toBe(14);
    expect(roundTo(347, 10)).toBe(350);
    expect(roundTo(347, 100)).toBe(300);
    expect(503 - 268).toBe(235);
    for (const w of WORKSHEETS) expect(w.problems.map((p) => p.q)).not.toContain(w.example.q);
  });
});

describe('worksheet groups', () => {
  it('every worksheet is in a hub section, and each section has several', () => {
    for (const w of WORKSHEETS) expect(WORKSHEET_GROUPS.map((g) => g.id)).toContain(w.group);
    for (const g of WORKSHEET_GROUPS) expect(WORKSHEETS.filter((w) => w.group === g.id).length).toBeGreaterThanOrEqual(5);
    expect(new Set(WORKSHEETS.map((w) => w.slug)).size).toBe(WORKSHEETS.length);
    expect(WORKSHEETS.length).toBe(18);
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
