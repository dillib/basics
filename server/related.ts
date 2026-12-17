import { canonicalCategory } from "../client/src/lib/categories";

/**
 * "Keep learning" links for a lesson.
 *
 * The old query matched the raw Gemini category exactly. Raw categories are
 * fragmented ("Biology & Health", "Biology & Medicine", ...), so most lessons
 * found few or no matches and were topped up with the newest lessons -- which
 * put the same handful of new pages on nearly every lesson and left the rest of
 * the library with no links in except /topics. Search Console then listed them
 * as "Discovered, currently not indexed".
 *
 * Now: lessons sharing title words come first, then the same canonical field,
 * then everything else. Ties are broken by a hash of the two lesson ids, so
 * each lesson gets its own stable pick and links spread across the whole
 * library instead of piling onto the newest few.
 */
export interface RelatedCandidate {
  id: string;
  slug: string;
  title: string;
  category: string | null;
  level?: string | null;
  redirectTo?: string | null;
}

const STOPWORDS = new Set([
  "a", "an", "and", "the", "of", "in", "on", "for", "to", "how", "what", "why", "is", "are", "does", "do",
  "work", "works", "working", "explained", "simply", "understanding", "intro", "introduction", "basics",
  "with", "from", "your", "you", "its", "it", "kids", "teens", "adults", "mastering", "guide",
]);

/** Meaningful words of a title, lightly stemmed ("batteries" ~ "battery"). */
export function titleWords(title: string): Set<string> {
  const words = title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (const w of words) {
    if (w.length < 3 || STOPWORDS.has(w)) continue;
    out.add(w.replace(/ies$/, "y").replace(/(?<=[^s])s$/, ""));
  }
  return out;
}

/** Small, stable string hash (FNV-1a) for deterministic tie-breaking. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function rankRelated<T extends RelatedCandidate>(topic: RelatedCandidate, candidates: T[], limit = 6): T[] {
  const words = titleWords(topic.title);
  const field = canonicalCategory(topic.category);
  const scored = candidates
    .filter((c) => c.id !== topic.id && c.slug !== topic.slug && !c.redirectTo)
    .map((c) => {
      let shared = 0;
      for (const w of Array.from(titleWords(c.title))) if (words.has(w)) shared++;
      const score = shared * 3 + (canonicalCategory(c.category) === field ? 2 : 0) + (c.level && c.level === topic.level ? 0.5 : 0);
      return { c, score, tie: hash(`${topic.id}:${c.id}`) };
    });
  scored.sort((a, b) => b.score - a.score || a.tie - b.tie);
  return scored.slice(0, limit).map((s) => s.c);
}
