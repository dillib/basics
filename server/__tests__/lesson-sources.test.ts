import { describe, it, expect } from 'vitest';
import type { Topic, Principle } from '@shared/schema';
import { LESSON_SOURCES, withLessonSources, sourcesEnabled } from '../lesson-sources';
import { LESSON_SUMMARIES } from '../lesson-summaries';
import { renderContentSnapshot, renderLessonMarkdown, buildTopicMeta, buildLlmsFullTxt, buildLlmsTxt, renderHomeSnapshot } from '../seo';
import { HOME_FAQ } from '../../client/src/data/homeFaq';
import { PRODUCT_FAQ } from '../../client/src/data/productFaq';

/** Reviewed sources on the top 30 lessons (Dec 18 audit, finding 1). */

const base = 'https://www.basicstutor.com';

describe('LESSON_SOURCES data', () => {
  const entries = Object.entries(LESSON_SOURCES);

  it('covers exactly the 30 lessons that have reviewed summaries', () => {
    expect(entries).toHaveLength(30);
    expect(Object.keys(LESSON_SOURCES).sort()).toEqual(Object.keys(LESSON_SUMMARIES).sort());
  });

  it('gives each lesson 2 to 4 sources with a title and an https URL, no repeats', () => {
    for (const [slug, list] of entries) {
      expect(list.length, slug).toBeGreaterThanOrEqual(2);
      expect(list.length, slug).toBeLessThanOrEqual(4);
      expect(new Set(list.map((x) => x.url)).size, `${slug} repeats a URL`).toBe(list.length);
      for (const src of list) {
        expect(src.title.trim().length, slug).toBeGreaterThan(5);
        expect(src.title, slug).not.toMatch(/[<>]/);
        expect(() => new URL(src.url), src.url).not.toThrow();
        expect(src.url, slug).toMatch(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//);
      }
    }
  });
});

describe('withLessonSources', () => {
  const stored = { slug: 'how-dna-works', validationData: { score: 9, sources: [
    { title: 'Research find', url: 'https://example.org/dna' },
    { title: 'Same as reviewed', url: 'https://medlineplus.gov/genetics/understanding/basics/dna/' },
  ] } };

  it('puts reviewed sources first, keeps other research sources, drops duplicates, keeps other fields', () => {
    const out = withLessonSources(stored, {}) as typeof stored;
    const urls = out.validationData.sources.map((x) => x.url);
    expect(urls.slice(0, 3)).toEqual(LESSON_SOURCES['how-dna-works'].map((x) => x.url));
    expect(urls).toContain('https://example.org/dna');
    expect(urls.filter((u) => u.includes('medlineplus.gov'))).toHaveLength(1);
    expect(out.validationData.score).toBe(9);
    expect(stored.validationData.sources).toHaveLength(2); // stored lesson untouched
  });

  it('works when the lesson has no validationData', () => {
    const out = withLessonSources({ slug: 'how-gravity-works', validationData: null }, {}) as { validationData: { sources: unknown[] } };
    expect(out.validationData.sources).toEqual(LESSON_SOURCES['how-gravity-works']);
  });

  it('leaves lessons outside the 30 untouched (same object)', () => {
    const other = { slug: 'entropy', validationData: null };
    expect(withLessonSources(other, {})).toBe(other);
  });

  it('turns off with LESSON_SOURCES=off', () => {
    expect(sourcesEnabled({ LESSON_SOURCES: 'off' })).toBe(false);
    expect(sourcesEnabled({ LESSON_SOURCES: 'OFF' })).toBe(false);
    expect(sourcesEnabled({})).toBe(true);
    expect(withLessonSources(stored, { LESSON_SOURCES: 'off' })).toBe(stored);
  });
});

describe('sources reach every surface people, crawlers and AI tools read', () => {
  const topic = withLessonSources({
    id: 't1', title: 'How DNA Works', slug: 'how-dna-works', category: 'Biology & Health', level: 'adult',
    description: 'The molecule of heredity.', shortAnswer: null, practicalSteps: [], validationData: null,
  } as unknown as Topic, {});
  const principles = [{ title: 'Four letters', explanation: 'A, T, C, G.', analogy: null, keyTakeaways: [] }] as unknown as Principle[];
  const first = LESSON_SOURCES['how-dna-works'][0];

  it('server-rendered HTML lists them under Sources', () => {
    const html = renderContentSnapshot(topic, principles);
    expect(html).toContain('<h2 class="text-xl font-semibold mb-3">Sources</h2>');
    expect(html).toContain(`href="${first.url}"`);
  });

  it('/topic/<slug>.md and llms-full.txt list them', () => {
    expect(renderLessonMarkdown(topic, principles, [], base)).toContain(`## Sources\n\n1. [${first.title}](${first.url})`);
    expect(buildLlmsFullTxt(base, [{ topic, principles }])).toContain(`(${first.url})`);
  });

  it('JSON-LD lesson node cites them', () => {
    const graph = (buildTopicMeta(topic, base, principles).jsonLd as { '@graph': Record<string, unknown>[] })['@graph'];
    const citation = graph[0].citation as { url: string }[];
    expect(citation.map((c) => c.url)).toEqual(LESSON_SOURCES['how-dna-works'].map((x) => x.url));
  });
});

describe('site copy no longer promises sources on every lesson', () => {
  it('homepage snapshot, home FAQ and product FAQ', () => {
    const home = renderHomeSnapshot([]);
    expect(home).not.toMatch(/Every lesson lists its sources/i);
    expect(home).toContain('most-read lessons list checkable sources');
    for (const { a } of [...HOME_FAQ, ...Object.values(PRODUCT_FAQ).flat()]) expect(a).not.toMatch(/sources are listed at the end of (every|each) lesson/i);
  });

  it('llms.txt', () => {
    const txt = buildLlmsTxt(base, []);
    expect(txt).not.toContain('cited sources');
    expect(txt).toContain('list their sources');
  });
});
