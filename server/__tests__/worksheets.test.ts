import { describe, it, expect } from 'vitest';
import { WORKSHEETS, WORKSHEET_BY_SLUG, WORKSHEETS_HUB, gcd, lcm, primeFactorization, frac } from '@shared/worksheets';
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
