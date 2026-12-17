import { describe, it, expect } from 'vitest';
import { rankRelated, titleWords } from '../related';
import { isLessonRead } from '../security';
import {
  buildFieldMeta, renderFieldSnapshot, renderLibrarySnapshot, renderContentSnapshot, lessonsByField,
  canonicalHostRedirect, LEGACY_REDIRECTS, isKnownPath, MIN_HUB_LESSONS,
} from '../seo';
import { fieldSlug, fieldFromSlug, CANONICAL_ORDER } from '../../client/src/lib/categories';
import type { Topic } from '@shared/schema';

const t = (id: string, title: string, category: string | null, extra: Record<string, unknown> = {}) =>
  ({ id, slug: id, title, category, description: `${title} explained`, level: 'adult', redirectTo: null, ...extra });

describe('related lessons', () => {
  const library = [
    t('kotlin', 'Mastering Kotlin Multiplatform', 'Software Engineering'),
    t('muse', 'How the Meta Muse Works', 'Artificial Intelligence'),
    t('solar', 'How Solar Panels Work', 'Renewable Energy Technology'),
    t('ev', 'How Electric Cars Work', 'Automotive Technology'),
    t('battery-chem', 'Battery Chemistry Basics', 'Chemistry'),
    t('lithium', 'Why Lithium Batteries Catch Fire', 'Chemistry'),
    t('sandwich', 'The History of the Sandwich', 'Food History'),
    t('gone', 'How Batteries Charge', 'Technology', { redirectTo: 'batteries' }),
  ];
  const batteries = t('batteries', 'How Batteries Work', 'Technology');

  it('puts lessons sharing title words first, then the same field', () => {
    const picked = rankRelated(batteries, library, 4).map((x) => x.id);
    // "Batteries" ~ "Battery": both battery lessons lead, whatever their field.
    expect(picked.slice(0, 2).sort()).toEqual(['battery-chem', 'lithium']);
    // Technology field-mates fill in before unrelated fields.
    expect(picked.filter((id) => ['solar', 'ev', 'kotlin'].includes(id)).length).toBeGreaterThanOrEqual(2);
    expect(picked).not.toContain('sandwich');
  });

  it('never links the lesson itself or a merged (redirecting) lesson', () => {
    const picked = rankRelated(batteries, [...library, batteries], 20).map((x) => x.id);
    expect(picked).not.toContain('batteries');
    expect(picked).not.toContain('gone');
  });

  it('spreads links: unrelated lessons do not all get the same pick', () => {
    const many = Array.from({ length: 40 }, (_, i) => t(`l${i}`, `Lesson Number ${i}`, 'Other Stuff'));
    const a = rankRelated(t('x', 'Quasars', 'Zzz'), many, 6).map((x) => x.id);
    const b = rankRelated(t('y', 'Origami', 'Zzz'), many, 6).map((x) => x.id);
    expect(a).not.toEqual(b);
    // Stable for the same lesson.
    expect(rankRelated(t('x', 'Quasars', 'Zzz'), many, 6).map((x) => x.id)).toEqual(a);
  });

  it('ignores filler words in titles', () => {
    expect([...titleWords('How Batteries Work, Explained Simply')]).toEqual(['battery']);
  });
});

describe('lesson page reads have their own rate limit', () => {
  it('matches the GETs a lesson page makes', () => {
    for (const p of ['/topics/how-batteries-work', '/topics/abc/principles', '/topics/abc/faq', '/topics/how-x/related', '/topics/abc/photos', '/user/can-access-topic/abc', '/auth/user']) {
      expect(isLessonRead('GET', p)).toBe(true);
    }
  });
  it('leaves writes, search and generation on the general limit', () => {
    expect(isLessonRead('POST', '/topics/abc/photos')).toBe(false);
    expect(isLessonRead('GET', '/topics/search')).toBe(false);
    expect(isLessonRead('GET', '/topics/generate/status/123')).toBe(false);
    expect(isLessonRead('GET', '/admin/topics')).toBe(false);
  });
});

describe('field hubs', () => {
  const lessons = [
    { title: 'How Prime Numbers Work', slug: 'how-prime-numbers-work', category: 'Mathematics', description: 'Primes' },
    { title: 'What Is Calculus', slug: 'what-is-calculus', category: 'Math', description: 'Calculus <b>' },
    { title: 'Understanding Probability', slug: 'understanding-probability', category: 'Probability', description: null },
    { title: 'Entropy', slug: 'entropy', category: 'Physics', description: 'Disorder' },
  ];

  it('has a URL slug for every field, and back', () => {
    for (const f of CANONICAL_ORDER) expect(fieldFromSlug(fieldSlug(f))).toBe(f);
    expect(fieldSlug('Math & Statistics')).toBe('math-and-statistics');
    expect(fieldFromSlug('nope')).toBeNull();
  });

  it('lists every lesson in the field with an intro, escaped', () => {
    const math = lessonsByField(lessons).get('Math & Statistics')!;
    expect(math).toHaveLength(3);
    const html = renderFieldSnapshot('Math & Statistics', math, lessons);
    expect(html).toContain('<h1 class="text-3xl sm:text-4xl font-bold mb-3">Math &amp; Statistics lessons</h1>');
    expect(html).toContain('href="/topic/what-is-calculus"');
    expect(html).toContain('Calculus &lt;b&gt;');
    expect(html).not.toContain('href="/topic/entropy"');
  });

  it('gives hubs a unique title, canonical URL and ItemList markup; thin hubs are noindex', () => {
    const math = lessonsByField(lessons).get('Math & Statistics')!;
    const meta = buildFieldMeta('Math & Statistics', 'https://www.basicstutor.com', math);
    expect(meta.url).toBe('https://www.basicstutor.com/topics/math-and-statistics');
    expect(meta.title.length).toBeLessThanOrEqual(60);
    expect(meta.robots).toBeUndefined();
    const graph = (meta.jsonLd as any)['@graph'];
    expect(graph[0].mainEntity.numberOfItems).toBe(3);
    const physics = buildFieldMeta('Physics', 'https://www.basicstutor.com', lessonsByField(lessons).get('Physics')!);
    expect(MIN_HUB_LESSONS).toBeGreaterThan(1);
    expect(physics.robots).toBe('noindex');
  });

  it('library headings and lesson breadcrumbs link to the hub', () => {
    expect(renderLibrarySnapshot(lessons)).toContain('<a href="/topics/math-and-statistics">Math &amp; Statistics</a>');
    const topic = { id: 't', title: 'How Tides Work', slug: 'how-tides-work', category: 'Earth Science', description: 'd', validationData: null, practicalSteps: null } as unknown as Topic;
    expect(renderContentSnapshot(topic, [])).toContain('<a href="/topics/earth-and-environment">Earth &amp; Environment</a>');
  });
});

describe('one host, old URLs', () => {
  const pub = 'https://www.basicstutor.com';
  it('sends apex page requests to www, keeping path and query', () => {
    expect(canonicalHostRedirect('GET', 'basicstutor.com', '/topic/entropy?x=1', pub)).toBe('https://www.basicstutor.com/topic/entropy?x=1');
    expect(canonicalHostRedirect('HEAD', 'BasicsTutor.com', '/', pub)).toBe('https://www.basicstutor.com/');
  });
  it('leaves www, other hosts, the API and non-GETs alone', () => {
    expect(canonicalHostRedirect('GET', 'www.basicstutor.com', '/', pub)).toBeNull();
    expect(canonicalHostRedirect('GET', 'basics.onrender.com', '/', pub)).toBeNull();
    expect(canonicalHostRedirect('GET', 'localhost:5000', '/', pub)).toBeNull();
    expect(canonicalHostRedirect('GET', 'basicstutor.com', '/api/callback?code=1', pub)).toBeNull();
    expect(canonicalHostRedirect('POST', 'basicstutor.com', '/contact', pub)).toBeNull();
    expect(canonicalHostRedirect('GET', 'basicstutor.com', '/', undefined)).toBeNull();
  });
  it('redirects old URLs to their real page, and /auth/signup stays a noindex 404', () => {
    expect(LEGACY_REDIRECTS['/privacy-policy']).toBe('/privacy');
    for (const to of Object.values(LEGACY_REDIRECTS)) expect(isKnownPath(to)).toBe(true);
    expect(isKnownPath('/auth/signup')).toBe(false);
  });
});
