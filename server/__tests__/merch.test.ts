import { describe, it, expect } from 'vitest';
import { existsSync } from 'fs';
import path from 'path';
import { MERCH, merchRequestError, merchItem } from '@shared/merch';
import { summarize } from '../merch';
import { isKnownPath, isNoindexPath } from '../seo';

describe('merch catalog', () => {
  it('has unique ids and only real statuses', () => {
    const ids = MERCH.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of MERCH) expect(['coming_soon', 'sold_out']).toContain(m.status);
  });

  it('every item has a photo that exists in client/public', () => {
    for (const m of MERCH) {
      expect(m.image).toMatch(/^\/merch\/[a-z0-9-]+\.webp$/);
      expect(existsSync(path.join(process.cwd(), 'client/public', m.image))).toBe(true);
    }
  });

  it('nothing is marked sold out before anything has sold', () => {
    expect(MERCH.filter((m) => m.status === 'sold_out')).toEqual([]);
  });
});

describe('merchRequestError', () => {
  const tee = MERCH.find((m) => m.sizes)!;
  const plain = MERCH.find((m) => !m.sizes)!;

  it('accepts a valid request, with or without a size', () => {
    expect(merchRequestError({ email: 'a@b.co', item: plain.id })).toBeNull();
    expect(merchRequestError({ email: 'a@b.co', item: tee.id, size: tee.sizes![0] })).toBeNull();
    expect(merchRequestError({ email: 'a@b.co', item: tee.id, size: '' })).toBeNull();
  });

  it('rejects bad emails, unknown items and made-up sizes', () => {
    expect(merchRequestError({ email: 'nope', item: plain.id })).toMatch(/email/);
    expect(merchRequestError({ email: 'a@b.co', item: 'yacht' })).toMatch(/item/);
    expect(merchRequestError({ email: 'a@b.co', item: tee.id, size: 'XXXXL' })).toMatch(/size/);
    expect(merchRequestError({ email: 'a@b.co', item: plain.id, size: 'M' })).toMatch(/size/);
    expect(merchRequestError({ email: 'a@b.co', item: { id: plain.id } })).toMatch(/item/);
  });
});

describe('summarize', () => {
  it('counts per item, most-wanted first, with sizes', () => {
    const tee = MERCH.find((m) => m.sizes)!;
    const s = summarize([
      { item: tee.id, size: 'M' },
      { item: tee.id, size: 'M' },
      { item: tee.id, size: null },
      { item: 'notebook', size: null },
    ]);
    expect(s.total).toBe(4);
    expect(s.byItem[0]).toMatchObject({ item: tee.id, count: 3, sizes: { M: 2 } });
    expect(s.byItem.find((b) => b.item === 'notebook')!.count).toBe(1);
    expect(s.byItem).toHaveLength(MERCH.length);
    expect(merchItem('notebook')).toBeDefined();
  });
});

describe('/merch page', () => {
  it('is served (not a 404) but kept out of search until there is something to sell', () => {
    expect(isKnownPath('/merch')).toBe(true);
    expect(isNoindexPath('/merch')).toBe(true);
  });
});
