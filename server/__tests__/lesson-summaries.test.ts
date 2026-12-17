import { describe, it, expect } from 'vitest';
import type { Topic, Principle } from '@shared/schema';
import { LESSON_SUMMARIES, withLessonSummary, summariesEnabled } from '../lesson-summaries';
import { renderContentSnapshot, renderLessonMarkdown, buildTopicMeta, buildLlmsFullTxt } from '../seo';

/** Answer-first summaries atop the top 30 lessons (queue item 4). */

const base = 'https://www.basicstutor.com';
const words = (s: string) => s.trim().split(/\s+/).length;

describe('LESSON_SUMMARIES data', () => {
  const entries = Object.entries(LESSON_SUMMARIES);

  it('covers exactly 30 lessons with valid slugs', () => {
    expect(entries).toHaveLength(30);
    for (const [slug] of entries) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('keeps every summary quotable: 40-70 words, one paragraph, plain text, full sentence', () => {
    for (const [slug, text] of entries) {
      const n = words(text);
      expect(n, `${slug} has ${n} words`).toBeGreaterThanOrEqual(40);
      expect(n, `${slug} has ${n} words`).toBeLessThanOrEqual(70);
      expect(text, slug).not.toMatch(/\n|[<>*_`#]/);
      expect(text, slug).toMatch(/[.!?]$/);
    }
  });

  it('has no duplicate summaries', () => {
    expect(new Set(entries.map(([, t]) => t)).size).toBe(entries.length);
  });
});

describe('withLessonSummary', () => {
  const stored = { slug: 'how-dna-works', title: 'How DNA Works', shortAnswer: 'Old generated answer.' };

  it('lays the reviewed summary over the lesson without changing the stored object', () => {
    const out = withLessonSummary(stored, {});
    expect(out.shortAnswer).toBe(LESSON_SUMMARIES['how-dna-works']);
    expect(stored.shortAnswer).toBe('Old generated answer.');
  });

  it('leaves lessons outside the 30 untouched (same object)', () => {
    const other = { slug: 'entropy', shortAnswer: null };
    expect(withLessonSummary(other, {})).toBe(other);
  });

  it('turns off with LESSON_SUMMARIES=off', () => {
    expect(summariesEnabled({ LESSON_SUMMARIES: 'off' })).toBe(false);
    expect(summariesEnabled({ LESSON_SUMMARIES: 'OFF' })).toBe(false);
    expect(summariesEnabled({})).toBe(true);
    expect(withLessonSummary(stored, { LESSON_SUMMARIES: 'off' })).toBe(stored);
  });
});

describe('summary reaches every surface crawlers and AI tools read', () => {
  const topic = withLessonSummary({
    id: 't1', title: 'How DNA Works', slug: 'how-dna-works', category: 'Biology & Health', level: 'adult',
    description: 'The molecule of heredity.', shortAnswer: null, practicalSteps: [], validationData: null,
  } as unknown as Topic, {});
  const principles = [{ title: 'Four letters', explanation: 'A, T, C, G.', analogy: null, keyTakeaways: [] }] as unknown as Principle[];
  const summary = LESSON_SUMMARIES['how-dna-works'];

  it('server-rendered HTML shows it as "The short answer", before the description', () => {
    const html = renderContentSnapshot(topic, principles);
    expect(html).toContain('The short answer');
    expect(html).toContain('DNA is the molecule that stores the instructions');
    expect(html.indexOf('The short answer')).toBeLessThan(html.indexOf('The molecule of heredity.'));
    expect(html).not.toContain('It comes down to');
  });

  it('/topic/<slug>.md opens with it as a quote right under the title', () => {
    const md = renderLessonMarkdown(topic, principles, [], base);
    expect(md.startsWith(`# How DNA Works\n\n> ${summary}\n`)).toBe(true);
  });

  it('llms-full.txt includes it', () => {
    expect(buildLlmsFullTxt(base, [{ topic, principles }])).toContain(`> ${summary}`);
  });

  it('JSON-LD lesson node carries it as abstract', () => {
    const graph = (buildTopicMeta(topic, base, principles).jsonLd as { '@graph': Record<string, unknown>[] })['@graph'];
    expect(graph[0].abstract).toBe(summary);
  });

  it('lessons without a summary get no abstract', () => {
    const plainTopic = { ...topic, slug: 'entropy', shortAnswer: null } as Topic;
    const graph = (buildTopicMeta(plainTopic, base, principles).jsonLd as { '@graph': Record<string, unknown>[] })['@graph'];
    expect(graph[0]).not.toHaveProperty('abstract');
  });
});
