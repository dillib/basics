import { describe, it, expect } from 'vitest';
import type { Topic, Principle } from '@shared/schema';
import { renderLessonMarkdown, buildLlmsFullTxt, buildRobotsTxt, buildLlmsTxt, pickFeatured } from '../seo';

/** Markdown lessons, llms-full.txt and robots content signals (AI assistants and agents). */

const base = 'https://www.basicstutor.com';
const topic = {
  id: 't1', title: 'How Tides Work', slug: 'how-tides-work', category: 'Earth Science', level: 'adult',
  description: 'Why the sea rises\nand falls twice a day.', shortAnswer: 'The Moon pulls the ocean into two bulges.',
  practicalSteps: ['Check a tide table', 'Watch the beach at high and low tide'],
  validationData: { sources: [{ title: 'NOAA: Tides', url: 'https://oceanservice.noaa.gov/tides', date: '2024' }, { title: 'bad', url: 'javascript:alert(1)' }] },
} as unknown as Topic;
const principles = [
  { title: 'Gravity pulls\nwater', explanation: 'The Moon pulls the near side harder.\n\nThat makes a bulge.', analogy: 'Like stretching dough', keyTakeaways: ['Closer means stronger'] },
  { title: 'Earth turns under the bulges', explanation: 'We spin through two bulges a day.', analogy: null, keyTakeaways: [] },
] as unknown as Principle[];

describe('renderLessonMarkdown', () => {
  const md = renderLessonMarkdown(topic, principles, [{ q: 'Why two tides?', a: 'There are two bulges.' }], base);

  it('has the title, short answer, link back, and every principle', () => {
    expect(md.startsWith('# How Tides Work\n')).toBe(true);
    expect(md).toContain('> The Moon pulls the ocean into two bulges.');
    expect(md).toContain(`${base}/topic/how-tides-work`);
    expect(md).toContain('## 1. Gravity pulls water');
    expect(md).toContain('## 2. Earth turns under the bulges');
    expect(md).toContain('**Analogy:** Like stretching dough');
    expect(md).toContain('- Closer means stronger');
  });

  it('includes practice steps, reader Q&A and only real http(s) sources', () => {
    expect(md).toContain('## Put it into practice');
    expect(md).toContain('### Why two tides?');
    expect(md).toContain('1. [NOAA: Tides](https://oceanservice.noaa.gov/tides) (2024)');
    expect(md).not.toContain('javascript:');
  });

  it('keeps one-line fields on one line and never leaves 3+ blank lines', () => {
    expect(md).toContain('Why the sea rises and falls twice a day.');
    expect(md).not.toMatch(/\n{3,}/);
  });
});

describe('llms-full.txt', () => {
  it('lists every lesson in full with demoted headings and separators', () => {
    const txt = buildLlmsFullTxt(base, [{ topic, principles }, { topic: { ...topic, slug: 'b', title: 'How B Works' } as Topic, principles }]);
    expect(txt.startsWith('# BasicsTutor: all lessons in full')).toBe(true);
    expect(txt).toContain('2 lessons follow');
    expect(txt).toContain('## How Tides Work');
    expect(txt).toContain('### 1. Gravity pulls water');
    expect(txt.match(/\n---\n/g)?.length).toBe(2);
  });
});

describe('robots.txt and llms.txt', () => {
  it('robots allows search and AI answers, opts out of training, blocks admin and API', () => {
    const r = buildRobotsTxt(base);
    expect(r).toContain('Content-Signal: search=yes, ai-input=yes, ai-train=yes');
    expect(r).toContain('Disallow: /admin');
    expect(r).toContain('Disallow: /api/');
    expect(r).toContain(`Sitemap: ${base}/sitemap.xml`);
  });

  it('llms.txt points to llms-full.txt and the .md versions', () => {
    const t = buildLlmsTxt(base, []);
    expect(t).toContain(`${base}/llms-full.txt`);
    expect(t).toContain(`${base}/topic/how-memory-works.md`);
  });

  it('llms.txt leaves out lessons that redirect elsewhere', () => {
    const t = buildLlmsTxt(base, [
      { title: 'PEGY Ratio', slug: 'pegy-ratio', category: 'Business', redirectTo: 'how-stock-valuation-ratios-work' },
      { title: 'How Stock Valuation Ratios Work', slug: 'how-stock-valuation-ratios-work', category: 'Business' },
    ]);
    expect(t).not.toContain('/topic/pegy-ratio');
    expect(t).toContain(`${base}/topic/how-stock-valuation-ratios-work`);
  });
});

describe('home featured lessons', () => {
  const t = (slug: string, isPublic = true) => ({ slug, isPublic });
  it('uses the public sample lessons, not trending', () => {
    expect(pickFeatured([t('a'), t('hidden', false), t('b')], [t('sandwich')]).map((x) => x.slug)).toEqual(['a', 'b']);
  });
  it('falls back to trending only when there are no public samples', () => {
    expect(pickFeatured([t('hidden', false)], [t('x'), t('y')]).map((x) => x.slug)).toEqual(['x', 'y']);
  });
  it('caps the list at 12', () => {
    expect(pickFeatured(Array.from({ length: 20 }, (_, i) => t(`s${i}`)), [])).toHaveLength(12);
  });
});
