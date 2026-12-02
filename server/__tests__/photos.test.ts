import { describe, it, expect } from 'vitest';
import { filterCandidates, acceptVerdicts, cleanAuthor, type Candidate } from '../photos';

const page = (title: string, over: Record<string, unknown> = {}, meta: Record<string, string> = {}) => ({
  title: `File:${title}.jpg`,
  imageinfo: [{
    thumburl: `https://upload.wikimedia.org/thumb/${title}.jpg`, thumbwidth: 800, thumbheight: 600, width: 2000,
    mime: 'image/jpeg', descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}.jpg`,
    extmetadata: {
      LicenseShortName: { value: meta.license ?? 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' },
      Artist: { value: '<a href="x">Jane Doe</a>' }, ImageDescription: { value: meta.description ?? 'A clear photo' },
      Categories: { value: meta.categories ?? 'Biology' }, ...(meta.restrictions ? { Restrictions: { value: meta.restrictions } } : {}),
    },
    ...over,
  }],
});

describe('photo references: filters (before any AI)', () => {
  it('keeps freely licensed real photos, with credit', () => {
    const [c] = filterCandidates([page('Red blood cells micrograph')]);
    expect(c).toMatchObject({ title: 'Red blood cells micrograph', author: 'Jane Doe', license: 'CC BY-SA 4.0' });
  });
  it('accepts public domain and CC0', () => {
    expect(filterCandidates([page('A', {}, { license: 'Public domain' }), page('B', {}, { license: 'CC0' })])).toHaveLength(2);
  });
  it('drops non-free licenses, restrictions, small images, non-photos', () => {
    expect(filterCandidates([
      page('Fair use', {}, { license: 'Fair use' }),
      page('Trademark', {}, { restrictions: 'trademarked' }),
      page('Tiny', { width: 300 }),
      page('Vector', { mime: 'image/svg+xml' }),
    ])).toEqual([]);
  });
  it('drops anything on the blocklist, in title, description or categories', () => {
    expect(filterCandidates([
      page('Nude statue'),
      page('Battlefield', {}, { description: 'Bodies after the massacre' }),
      page('Plain', {}, { categories: 'Gore' }),
    ])).toEqual([]);
  });
});

describe('photo references: what the vision check must say', () => {
  const cands = filterCandidates([page('A'), page('B'), page('C'), page('D')]) as Candidate[];
  const ok = { relevant: 0.9, accurate: true, safe: true, clean: true, principle: 1, caption: 'Red blood cells carry oxygen around the body.' };
  it('keeps only photos that pass every check, best first, with the principle', () => {
    const photos = acceptVerdicts(cands, [
      { index: 0, ...ok, relevant: 0.8, caption: 'Blood cells seen under a light microscope.' },
      { index: 1, ...ok, safe: false },
      { index: 2, ...ok, relevant: 0.5 },
      { index: 3, ...ok, relevant: 0.95, principle: 9 },
      { index: 0, ...ok, relevant: 1 }, // duplicate index ignored
      { index: 7, ...ok },               // out of range ignored
    ], 3);
    expect(photos.map((p) => p.url)).toEqual([cands[3].url, cands[0].url]);
    expect(photos[0].principle).toBeUndefined(); // 9 isn't a principle
    expect(photos[1].principle).toBe(1);
  });
  it('rejects non-English labels and duplicates, and repeated captions', () => {
    expect(acceptVerdicts(cands, [
      { index: 0, ...ok, english: false },
      { index: 1, ...ok, duplicate_of: -1 },
      { index: 2, ...ok, duplicate_of: 1 },
      { index: 3, ...ok, relevant: 0.85 }, // same caption as index 1
    ], 3).map((p) => p.url)).toEqual([cands[1].url]);
  });
  it('shows at most 4, and needs relevance 0.8', () => {
    const many = filterCandidates(['a', 'b', 'c', 'd', 'e', 'f'].map((t) => page(t))) as Candidate[];
    const vs = many.map((_, i) => ({ index: i, ...ok, caption: `A distinct, useful caption number ${i}.` }));
    expect(acceptVerdicts(many, vs, 3)).toHaveLength(4);
    expect(acceptVerdicts(many, [{ index: 0, ...ok, relevant: 0.78 }], 3)).toEqual([]);
  });
  it('rejects unclean, inaccurate or uncaptioned photos', () => {
    expect(acceptVerdicts(cands, [
      { index: 0, ...ok, clean: false }, { index: 1, ...ok, accurate: false }, { index: 2, ...ok, caption: 'short' },
    ], 3)).toEqual([]);
  });
});

describe('photo references: credit', () => {
  it('tidies Commons author strings', () => {
    expect(cleanAuthor('Scootdive ( talk · contribs )')).toBe('Scootdive');
    expect(cleanAuthor('Ed Uthman , S Bhimji Author info - Reusing images - Conflicts of interest: None')).toBe('Ed Uthman , S Bhimji');
    expect(cleanAuthor('')).toBe('Unknown author');
  });
});
