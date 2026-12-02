import { describe, it, expect } from 'vitest';
import { parseAnswer, parseFaq } from '../lesson-qa';
import { buildTopicMeta, renderContentSnapshot } from '../seo';

describe('lesson Q&A: instant answers', () => {
  it('keeps an answer and at most two follow-ups', () => {
    expect(parseAnswer({ on_topic: true, answer: ' Because… ', follow_ups: ['a', 'b', 'c'] })).toEqual({ onTopic: true, answer: 'Because…', followUps: ['a', 'b'] });
  });
  it('marks off-topic questions and rejects empty answers', () => {
    expect(parseAnswer({ on_topic: false, answer: 'Try searching it.', follow_ups: [] })?.onTopic).toBe(false);
    expect(parseAnswer({ on_topic: true, answer: '', follow_ups: [] })).toBeNull();
  });
});

describe('lesson Q&A: students also asked', () => {
  it('never publishes personal-looking details or bad words', () => {
    const r = parseFaq({ summary: 'Added 2', items: [
      { q: 'Why do vaccines need boosters?', a: 'Memory fades for some germs.' },
      { q: 'My teacher Mrs Smith said…', a: 'x' },
      { q: 'Call me at 555-123-4567', a: 'x' },
      { q: 'What the shit is mRNA?', a: 'x' },
      { q: '', a: 'no question' },
    ] });
    expect(r?.items).toEqual([{ q: 'Why do vaccines need boosters?', a: 'Memory fades for some germs.' }]);
    expect(r?.summary).toBe('Added 2');
  });
  it('rejects malformed output', () => {
    expect(parseFaq({ items: 'nope' })).toBeNull();
  });
});

describe('lesson Q&A: on the page for search and AI engines', () => {
  const topic: any = { id: 't', slug: 'how-vaccines-work', title: 'How Vaccines Work', level: 'adult', description: 'd', isPublic: true };
  const faq = [{ q: 'Why do vaccines need boosters?', a: 'Memory fades for <some> germs.' }];
  it('adds FAQPage structured data only when there are questions', () => {
    const graph = (buildTopicMeta(topic, 'https://x.test', [], faq).jsonLd as any)['@graph'];
    expect(graph.find((g: any) => g['@type'] === 'FAQPage').mainEntity[0].name).toBe('Why do vaccines need boosters?');
    expect((buildTopicMeta(topic, 'https://x.test', []).jsonLd as any)['@graph'].some((g: any) => g['@type'] === 'FAQPage')).toBe(false);
  });
  it('renders the questions in the crawlable snapshot, escaped', () => {
    const html = renderContentSnapshot(topic, [], [], faq);
    expect(html).toContain('Students also asked');
    expect(html).toContain('Memory fades for &lt;some&gt; germs.');
  });
});
