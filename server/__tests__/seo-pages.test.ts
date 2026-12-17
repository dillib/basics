import { describe, it, expect } from 'vitest';
import {
  lessonTitleTag, clampDescription, buildPageMeta, isKnownPath, isNoindexPath, PAGE_META,
  renderLibrarySnapshot, renderHomeSnapshot, renderContentSnapshot, buildLlmsTxt, injectMeta,
} from '../seo';
import type { Topic } from '@shared/schema';

describe('lessonTitleTag', () => {
  it('keeps the full phrase when it fits in 60 chars', () => {
    expect(lessonTitleTag('Entropy')).toBe('Entropy, Explained from First Principles | BasicsTutor');
    expect(lessonTitleTag('How Tides Work')).toBe('How Tides Work, Explained Simply | BasicsTutor');
  });
  it('drops to a shorter suffix, never cutting the lesson name', () => {
    const t = lessonTitleTag('How Noise-Cancelling Headphones Work');
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t.startsWith('How Noise-Cancelling Headphones Work')).toBe(true);
  });
  it('falls back to name | brand for very long names', () => {
    expect(lessonTitleTag('How Correlation and Causation Differ in Real Research')).toBe('How Correlation and Causation Differ in Real Research | BasicsTutor');
  });
});

describe('clampDescription', () => {
  it('leaves short text alone and cuts long text on a word boundary', () => {
    expect(clampDescription('Short and sweet.')).toBe('Short and sweet.');
    const long = 'word '.repeat(60).trim();
    const out = clampDescription(long);
    expect(out.length).toBeLessThanOrEqual(155);
    expect(out.endsWith('word…')).toBe(true);
  });
});

describe('page meta', () => {
  it('gives every public page a unique title under 60 chars and a canonical URL', () => {
    const titles = Object.values(PAGE_META).map((p) => p.title);
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(t.length).toBeLessThanOrEqual(60);
    expect(buildPageMeta('/topics', 'https://www.basicstutor.com')?.url).toBe('https://www.basicstutor.com/topics');
    expect(buildPageMeta('/', 'https://www.basicstutor.com')?.image).toBe('https://www.basicstutor.com/og-default.png');
  });
  it('has a Test Prep page with a short, unique title', () => {
    expect(isKnownPath('/test-prep')).toBe(true);
    expect(isKnownPath('/homework')).toBe(true);
    expect(PAGE_META['/homework'].title.length).toBeLessThanOrEqual(60);
    expect(PAGE_META['/homework'].description.length).toBeLessThanOrEqual(160);
    expect(PAGE_META['/test-prep'].title.length).toBeLessThanOrEqual(60);
    expect(PAGE_META['/test-prep'].description.length).toBeLessThanOrEqual(160);
  });
  it('serves study sets as known but private pages', () => {
    expect(isKnownPath('/test-prep/AbC123_-xyz')).toBe(true);
    expect(isNoindexPath('/test-prep/AbC123_-xyz')).toBe(true);
    expect(isNoindexPath('/test-prep')).toBe(false);
  });
  it('knows real routes and 404s the rest', () => {
    for (const p of ['/', '/topics', '/why', '/topic/how-tides-work', '/dashboard']) expect(isKnownPath(p)).toBe(true);
    for (const p of ['/wp-admin', '/topics/extra', '/random']) expect(isKnownPath(p)).toBe(false);
  });
  it('writes a robots noindex tag when asked', () => {
    const html = injectMeta('<html><head></head><body></body></html>', { title: 'x', description: 'y', url: 'u', robots: 'noindex' });
    expect(html).toContain('<meta name="robots" content="noindex" />');
  });
});

const lessons = [
  { title: 'How Tides Work', slug: 'how-tides-work', category: 'Earth Science', description: 'Why the sea rises and falls twice a day.' },
  { title: 'How DNA Works', slug: 'how-dna-works', category: 'Biology', description: null },
  { title: 'How <Bad> Works', slug: 'bad', category: null, description: null },
];

describe('crawlable snapshots', () => {
  it('library links every lesson, grouped by field, escaped', () => {
    const html = renderLibrarySnapshot(lessons);
    expect(html.match(/<a href="\/topic\//g)?.length).toBe(3);
    expect(html).toContain('Earth &amp; Environment');
    expect(html).toContain('How &lt;Bad&gt; Works');
    expect(html.match(/<h1/g)?.length).toBe(1);
  });
  it('home links into the library and featured lessons', () => {
    const html = renderHomeSnapshot(lessons.slice(0, 2));
    expect(html).toContain('href="/topics"');
    expect(html).toContain('href="/topic/how-dna-works"');
  });
  it('lesson snapshot carries breadcrumbs and related links', () => {
    const topic = { id: 't', title: 'How Tides Work', slug: 'how-tides-work', category: 'Earth Science', description: 'd', validationData: null, practicalSteps: null } as unknown as Topic;
    const html = renderContentSnapshot(topic, [], lessons.slice(1, 2));
    expect(html).toContain('<a href="/topics">Topic Library</a>');
    expect(html).toContain('href="/topic/how-dna-works"');
  });
  it('llms.txt lists lessons as markdown links', () => {
    const txt = buildLlmsTxt('https://www.basicstutor.com', lessons);
    expect(txt.startsWith('# BasicsTutor')).toBe(true);
    expect(txt).toContain('- [How Tides Work](https://www.basicstutor.com/topic/how-tides-work.md): Why the sea rises');
    expect(txt).toContain('(https://www.basicstutor.com/llms-full.txt)');
  });
});

import { cleanLessonTitle, lessonByline } from '@shared/lessonTitle';
import { renderAboutSnapshot, renderHelpSnapshot, renderWhySnapshot } from '../seo';

describe('lesson title + byline', () => {
  it('drops the stray "?" from "How ... Works?" but keeps real questions', () => {
    expect(cleanLessonTitle('How the Meta Muse Works?')).toBe('How the Meta Muse Works');
    expect(cleanLessonTitle('What Is Calculus?')).toBe('What Is Calculus?');
  });
  it('only claims what is true about how a lesson was made', () => {
    const d = new Date('2026-09-27T12:00:00Z');
    expect(lessonByline({ validationData: null, confidenceScore: null, updatedAt: d })).toBe('By BasicsTutor · Created with AI · Updated Sep 27, 2026');
    expect(lessonByline({ validationData: { sources: [{ url: 'x' }] }, confidenceScore: 90, updatedAt: d }))
      .toBe('By BasicsTutor · Created with AI, researched and fact-checked · Updated Sep 27, 2026');
  });
});

describe('static page snapshots', () => {
  it('about names the founder and explains how lessons are made', () => {
    const html = renderAboutSnapshot();
    expect(html).toContain('Pranav Tej');
    expect(html).toContain('id="how-lessons-are-made"');
    expect(html.match(/<h1/g)?.length).toBe(1);
  });
  it('help renders every FAQ question as crawlable text', () => {
    const html = renderHelpSnapshot();
    expect(html).toContain('What is BasicsTutor?');
    expect((html.match(/<h3/g) || []).length).toBeGreaterThan(8);
  });
  it('why explains the method', () => {
    expect(renderWhySnapshot()).toContain('Strip it to fundamentals');
  });
});

import {
  buildHomeJsonLd, filterLessons, lessonToMarkdown, buildLlmsFullTxt, buildRobotsTxt, CONTENT_SIGNAL,
} from '../seo';
import type { Principle } from '@shared/schema';

const BASE = 'https://www.basicstutor.com';
const tides = {
  id: 't1', title: 'How Tides Work', slug: 'how-tides-work', category: 'Earth Science', level: 'adult', difficulty: 'beginner',
  estimatedMinutes: 10, description: 'Why the sea rises and falls **twice** a day.', shortAnswer: 'The Moon pulls the ocean into two bulges.',
  validationData: { sources: [{ title: 'NOAA: Tides', url: 'https://oceanservice.noaa.gov/tides' }] }, practicalSteps: ['Check a tide table.'],
  confidenceScore: 90, updatedAt: new Date('2026-12-01T00:00:00Z'),
} as unknown as Topic;
const tidePrinciples = [
  { id: 'p2', topicId: 't1', orderIndex: 1, title: 'Earth spins through the bulges', explanation: 'Two highs a day.', analogy: null, keyTakeaways: [] },
  { id: 'p1', topicId: 't1', orderIndex: 0, title: 'Gravity weakens with distance', explanation: 'The near side is pulled harder.', analogy: 'Like a stretched rubber band.', keyTakeaways: ['Near side pulled more'] },
] as unknown as Principle[];

describe('home page (cycle 1a)', () => {
  it('home snapshot has a search form, how-it-works and a lesson per subject', () => {
    const html = renderHomeSnapshot(lessons.slice(0, 1), lessons);
    expect(html).toContain('<form action="/topics" method="get" role="search">');
    expect(html).toContain('name="q"');
    expect(html).toContain('How it works');
    expect(html).toContain('Browse by subject');
    expect(html).toContain('href="/topic/how-dna-works"');
    expect(html.match(/<h1/g)?.length).toBe(1);
  });
  it('home JSON-LD lists the featured lessons in order', () => {
    const ld = buildHomeJsonLd(BASE, lessons.slice(0, 2)) as { '@type': string; itemListElement: { position: number; url: string }[] };
    expect(ld['@type']).toBe('ItemList');
    expect(ld.itemListElement.map((i) => i.url)).toEqual([`${BASE}/topic/how-tides-work`, `${BASE}/topic/how-dna-works`]);
    expect(ld.itemListElement[0].position).toBe(1);
  });
  it('filterLessons matches title or description, case-insensitive', () => {
    expect(filterLessons(lessons, 'TIDES').map((t) => t.slug)).toEqual(['how-tides-work']);
    expect(filterLessons(lessons, 'sea rises').map((t) => t.slug)).toEqual(['how-tides-work']);
    expect(filterLessons(lessons, '  ')).toHaveLength(3);
  });
  it('injectMeta writes alternate links and drops old ones', () => {
    const html = injectMeta('<html><head><link rel="alternate" href="old" /></head></html>', { title: 'x', description: 'y', url: 'u', alternates: [{ type: 'text/markdown', href: `${BASE}/topic/a.md` }] });
    expect(html).toContain(`<link rel="alternate" type="text/markdown" href="${BASE}/topic/a.md" />`);
    expect(html).not.toContain('href="old"');
  });
});

describe('markdown lessons (cycle 1b)', () => {
  const md = lessonToMarkdown(tides, tidePrinciples, BASE);
  it('starts with the title and links the canonical page', () => {
    expect(md.startsWith('# How Tides Work\n')).toBe(true);
    expect(md).toContain(`Source: ${BASE}/topic/how-tides-work`);
    expect(md).toContain('> Why the sea rises and falls twice a day.');
  });
  it('has the short answer, principles in order, analogy, takeaways, steps and sources', () => {
    expect(md).toContain('## The short answer\n\nThe Moon pulls the ocean into two bulges.');
    expect(md.indexOf('## 1. Gravity weakens with distance')).toBeLessThan(md.indexOf('## 2. Earth spins through the bulges'));
    expect(md).toContain('**Analogy:** Like a stretched rubber band.');
    expect(md).toContain('- Near side pulled more');
    expect(md).toContain('## Put it into practice\n\n- Check a tide table.');
    expect(md).toContain('1. [NOAA: Tides](https://oceanservice.noaa.gov/tides)');
  });
  it('llms-full.txt has a header and every lesson', () => {
    const dna = { ...tides, id: 't2', title: 'How DNA Works', slug: 'how-dna-works', category: 'Biology' } as Topic;
    const full = buildLlmsFullTxt(BASE, [{ topic: tides, principles: tidePrinciples }, { topic: dna, principles: [] }]);
    expect(full.startsWith('# BasicsTutor: every lesson, full text')).toBe(true);
    expect(full).toContain('# How Tides Work');
    expect(full).toContain('# How DNA Works');
    expect(full).toContain(`${BASE}/llms.txt`);
  });
  it('robots.txt keeps the rules and adds the content signal', () => {
    const txt = buildRobotsTxt(BASE);
    expect(txt).toContain(`Content-Signal: ${CONTENT_SIGNAL}`);
    expect(txt).toContain('Content-Signal: search=yes, ai-input=yes, ai-train=yes');
    expect(txt).toContain('Disallow: /admin\nDisallow: /api/');
    expect(txt).toContain(`Sitemap: ${BASE}/sitemap.xml`);
    expect(txt.indexOf('User-agent: *')).toBeLessThan(txt.indexOf('Content-Signal'));
  });
});
