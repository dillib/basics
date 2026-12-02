import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import { parseDeepDive } from '../deep-dive';
import { leadSentences } from '../../client/src/lib/sheetText';
import { isNoindexPath, isKnownPath } from '../seo';

describe('go deeper: parsing', () => {
  const ok = { mechanism: 'How it works.', example: 'Worked example.', limits: 'Limits.', misconceptions: [{ myth: 'm', truth: 't' }, { myth: '', truth: 'x' }], further: ['A', 'B', 'C', 'D'] };
  it('keeps a good deep dive and drops empty parts', () => {
    const d = parseDeepDive(ok)!;
    expect(d.misconceptions).toEqual([{ myth: 'm', truth: 't' }]);
    expect(d.further).toEqual(['A', 'B', 'C']);
  });
  it('needs a mechanism and an example', () => {
    expect(parseDeepDive({ ...ok, mechanism: '' })).toBeNull();
    expect(parseDeepDive({ ...ok, example: 5 })).toBeNull();
    expect(parseDeepDive(null)).toBeNull();
  });
});

describe('reference sheet', () => {
  it('cuts at whole sentences, never mid-word', () => {
    const text = 'First idea here. Second idea is longer and keeps going. Third idea would overflow the limit for sure.';
    expect(leadSentences(text, 60)).toBe('First idea here. Second idea is longer and keeps going.');
    expect(leadSentences('Short.', 60)).toBe('Short.');
  });
  it('the print view is a known page but never indexed', () => {
    expect(isKnownPath('/topic/how-gravity-works/sheet')).toBe(true);
    expect(isNoindexPath('/topic/how-gravity-works/sheet')).toBe(true);
    expect(isNoindexPath('/topic/how-gravity-works')).toBe(false);
  });
});
