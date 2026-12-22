import { describe, it, expect, vi, afterEach } from 'vitest';
import { takeDuePaths, recentSitePages, indexNowEnabled, notifyIndexNow, PING_COOLDOWN_MS, HUB_PAGES_UPDATED } from '../indexnow';
import { indexableHubPaths, MIN_HUB_LESSONS } from '../seo';
import { WORKSHEETS } from '@shared/worksheets';

const day = 24 * 60 * 60 * 1000;
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);

describe('IndexNow re-ping limit', () => {
  it('drops duplicates and normalizes leading slashes', () => {
    const sent = new Map<string, number>();
    expect(takeDuePaths(['/topics', 'topics', '/worksheets/gcf'], 0, sent)).toEqual(['/topics', '/worksheets/gcf']);
  });

  it('does not re-send a URL inside the cooldown, and does after it', () => {
    const sent = new Map<string, number>();
    expect(takeDuePaths(['/topics', '/topic/a'], 1000, sent)).toEqual(['/topics', '/topic/a']);
    expect(takeDuePaths(['/topics', '/topic/b'], 1000 + PING_COOLDOWN_MS - 1, sent)).toEqual(['/topic/b']);
    expect(takeDuePaths(['/topics'], 1000 + PING_COOLDOWN_MS, sent)).toEqual(['/topics']);
  });
});

describe('IndexNow deploy-time announcement', () => {
  const hubs = ['/topics/math-and-statistics', '/topics/physics'];
  const worksheets = [
    { slug: 'gcf', updated: '2026-12-17' },
    { slug: 'lcm', updated: '2026-11-01' },
  ];

  it('announces worksheets changed in the window, plus the worksheet hub', () => {
    expect(recentSitePages([], at('2026-12-19'), { worksheets, hubsUpdated: '2026-01-01' })).toEqual(['/worksheets', '/worksheets/gcf']);
  });

  it('announces nothing once every page is older than the window', () => {
    expect(recentSitePages(hubs, at('2026-12-17') + 8 * day, { worksheets, hubsUpdated: '2026-12-17' })).toEqual([]);
  });

  it('announces subject hubs while the hub template change is recent', () => {
    expect(recentSitePages(hubs, at('2026-12-20'), { worksheets: [], hubsUpdated: '2026-12-18' })).toEqual(hubs);
  });

  it('ignores dates in the future', () => {
    expect(recentSitePages(hubs, at('2026-12-10'), { worksheets, hubsUpdated: '2026-12-18' })).toEqual([]);
  });

  it('uses the real worksheet list by default', () => {
    const newest = WORKSHEETS.map((w) => w.updated).sort().at(-1)!;
    const paths = recentSitePages([], at(newest));
    expect(paths[0]).toBe('/worksheets');
    expect(paths).toContain('/worksheets/gcf');
  });
});

describe('worksheet updated dates', () => {
  it('every worksheet has a valid YYYY-MM-DD date', () => {
    for (const w of WORKSHEETS) {
      expect(w.updated, w.slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isFinite(Date.parse(w.updated)), w.slug).toBe(true);
    }
  });
});

describe('indexable hub paths', () => {
  const lesson = (id: string, category: string) => ({ id, slug: id, title: id, category, description: '', level: 'adult', redirectTo: null });

  it('lists only hubs with enough lessons', () => {
    const lessons = [
      ...Array.from({ length: MIN_HUB_LESSONS }, (_, i) => lesson(`m${i}`, 'Math & Statistics')),
      lesson('p1', 'Physics'),
    ];
    expect(indexableHubPaths(lessons as never)).toEqual(['/topics/math-and-statistics']);
  });
});

describe('IndexNow switch', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('is on only in production and off with INDEXNOW_DISABLED=true', () => {
    expect(indexNowEnabled({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toBe(true);
    expect(indexNowEnabled({ NODE_ENV: 'production', INDEXNOW_DISABLED: 'true' } as NodeJS.ProcessEnv)).toBe(false);
    expect(indexNowEnabled({ NODE_ENV: 'test' } as NodeJS.ProcessEnv)).toBe(false);
  });

  it('sends nothing outside production', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    notifyIndexNow(['/worksheets']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('in production, pings once and skips the same URLs on a repeat call', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('INDEXNOW_DISABLED', '');
    const fetchMock = vi.fn(() => Promise.resolve({ status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    notifyIndexNow(['/worksheets/test-repeat', '/topics/test-repeat']);
    notifyIndexNow(['/worksheets/test-repeat']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body.urlList).toEqual(['https://www.basicstutor.com/worksheets/test-repeat', 'https://www.basicstutor.com/topics/test-repeat']);
  });

  it('in production, INDEXNOW_DISABLED=true still sends nothing', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('INDEXNOW_DISABLED', 'true');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    notifyIndexNow(['/worksheets/test-disabled']);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
