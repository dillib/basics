import { describe, it, expect, vi } from 'vitest';
import { runContentFixes, FACTORS, VALUATION, type FixDeps } from '../content-fixes';
import type { Topic } from '@shared/schema';

function fakeDb(rows: Partial<Topic>[], opts: { publish?: boolean; failSave?: boolean } = {}) {
  const topics = rows.map((r, i) => ({ id: `t${i}`, isPublic: true, redirectTo: null, category: null, ...r })) as Topic[];
  const prepared: string[] = [];
  const deps: FixDeps = {
    getTopicBySlug: async (slug) => topics.find((t) => t.slug === slug),
    updateTopic: async (id, u) => { Object.assign(topics.find((t) => t.id === id)!, u); },
    prepareLesson: async (title, level) => { prepared.push(title); return { title, level } as any; },
    saveLesson: async (p, slug) => {
      if (opts.failSave) throw new Error('db down');
      const t = { id: `n${topics.length}`, slug, title: p.title, isPublic: opts.publish ?? true, redirectTo: null, category: 'Mathematics' } as Topic;
      topics.push(t);
      return t;
    },
    log: vi.fn(),
  };
  return { topics, deps, prepared, by: (slug: string) => topics.find((t) => t.slug === slug) };
}

const original = () => [
  { slug: 'silk-road', title: 'Silk Road' },
  { slug: 'management-strategy', title: 'Management Strategy' },
  { slug: 'factors', title: 'Factors', category: 'Systems Thinking' },
  { slug: 'pegy-ratio', title: 'PEGY Ratio', category: 'Finance' },
];

describe('cycle 2 content fixes', () => {
  it('applies all four improvements', async () => {
    const db = fakeDb(original());
    const done = await runContentFixes(db.deps);
    expect(db.by('silk-road')!.title).toBe('How the Silk Road Worked');
    expect(db.by('management-strategy')!.title).toBe('How Business Strategy Works');
    expect(db.by(FACTORS.movedSlug)!.title).toBe('How Causal Factors Work');
    expect(db.by('factors')!.title).toBe('Factors and Multiples');
    expect(db.by(VALUATION.slug)!.title).toBe('How Stock Valuation Ratios Work');
    expect(db.by('pegy-ratio')!.redirectTo).toBe(VALUATION.slug);
    expect(done).toHaveLength(6);
  });

  it('is a no-op the second time (no new lessons generated)', async () => {
    const db = fakeDb(original());
    await runContentFixes(db.deps);
    const before = db.prepared.length;
    expect(await runContentFixes(db.deps)).toEqual([]);
    expect(db.prepared.length).toBe(before);
  });

  it('never overwrites a title someone already changed', async () => {
    const db = fakeDb([{ slug: 'silk-road', title: 'The Silk Road, Explained' }]);
    await runContentFixes(db.deps);
    expect(db.by('silk-road')!.title).toBe('The Silk Road, Explained');
  });

  it('puts the old factors lesson back if saving the new one fails', async () => {
    const db = fakeDb(original(), { failSave: true });
    await expect(runContentFixes(db.deps)).rejects.toThrow('db down');
    expect(db.by('factors')!.title).toBe('Factors');
    expect(db.by(FACTORS.movedSlug)).toBeUndefined();
  });

  it('does not redirect pegy-ratio to a lesson held for review', async () => {
    const db = fakeDb([{ slug: 'pegy-ratio', title: 'PEGY Ratio' }], { publish: false });
    await runContentFixes(db.deps);
    expect(db.by(VALUATION.slug)!.isPublic).toBe(false);
    expect(db.by('pegy-ratio')!.redirectTo).toBeNull();
    // Next run (after it's published in Admin) adds the redirect without regenerating.
    db.by(VALUATION.slug)!.isPublic = true;
    const before = db.prepared.length;
    await runContentFixes(db.deps);
    expect(db.by('pegy-ratio')!.redirectTo).toBe(VALUATION.slug);
    expect(db.prepared.length).toBe(before);
  });

  it('leaves a math lesson already at /topic/factors alone', async () => {
    const db = fakeDb([{ slug: 'factors', title: 'Factors and Multiples', category: 'Mathematics' }]);
    expect(await runContentFixes(db.deps)).toEqual([]);
    expect(db.prepared).toEqual([]);
  });
});
