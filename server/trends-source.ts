/**
 * What the world is curious about this week, for the "Trending this week"
 * refresh (server/refresh-trending-topics.ts). Two free sources, no API keys;
 * either one alone is enough:
 *
 * 1. Wikipedia's most-read English articles over the past seven days,
 *    worldwide (Wikimedia pageviews API).
 * 2. Google Trends' public "Trending now" RSS feed
 *    (https://trends.google.com/trending/rss?geo=US), about 10 current
 *    searches per country, for countries on every continent.
 *
 * Why not the `google-trends-api` package any more: its dailyTrends() calls
 * /trends/api/dailytrends, which Google retired in early 2025. That endpoint
 * now answers with a 404 HTML page, so JSON.parse threw and the
 * refresh-trending-topics cron failed every day.
 */

export const TRENDS_RSS_URL = "https://trends.google.com/trending/rss";

const XML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeXml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => XML_ENTITIES[name])
    .trim();
}

/**
 * Pull the search terms out of the RSS XML: the <title> of each <item>
 * (the channel's own <title> is skipped). Deduped, order kept.
 */
export function parseTrendsRss(xml: string): string[] {
  const terms: string[] = [];
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const item of items) {
    const m = item.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!m) continue;
    const term = decodeXml(m[1]);
    if (term) terms.push(term);
  }
  return Array.from(new Set(terms));
}

type FetchLike = (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

/**
 * Fetch today's trending terms for a country (ISO code, e.g. "US").
 * Throws with a clear message if Google answers with an error or with
 * something that isn't the RSS feed, so the cron log says what broke.
 */
export async function fetchTrendingTerms(
  geo: string = "US",
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  timeoutMs = 20_000,
): Promise<string[]> {
  const url = `${TRENDS_RSS_URL}?geo=${encodeURIComponent(geo)}`;
  const res = await fetchImpl(url, {
    headers: { "User-Agent": "BasicsTutor trending refresh", Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Google Trends RSS answered HTTP ${res.status} for ${url}`);
  }
  const body = await res.text();
  if (!/<rss\b/i.test(body)) {
    throw new Error(`Google Trends RSS at ${url} did not return an RSS feed (got: ${body.slice(0, 80).replace(/\s+/g, " ")})`);
  }
  return parseTrendsRss(body);
}

/** Countries whose searches we read, spread across the world. Override with TRENDS_GEO="US,IN". */
export const TRENDS_COUNTRIES = ["US", "GB", "IN", "NG", "ZA", "PH", "SG", "AU", "CA", "BR", "MX", "DE", "EG", "JP"];

export const WIKIPEDIA_TOP_URL = "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access";
/** Never sent to the AI: a children's site has no use for them, and they can make it refuse the whole list. */
const NOT_FOR_US = /xxx|xnxx|xhamster|xvideos|porn|\bsex|\b(killing|murders?|rape|suicide|massacre)\b/i;
const NOT_ARTICLES = /^(Main_Page$|Special:|Wikipedia:|Portal:|Help:|File:|Template:|Category:|User:|Talk:|\.|Deaths_in_)/;

/** Most-read Wikipedia articles over the `days` before `now`, by total reads. Days not published yet are skipped. */
export async function fetchWikipediaTop(
  now: Date = new Date(),
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
  { days = 7, max = 300, timeoutMs = 20_000 } = {},
): Promise<string[]> {
  const reads = new Map<string, number>();
  const answers = await Promise.allSettled(Array.from({ length: days }, async (_, i) => {
    const day = new Date(now.getTime() - (i + 1) * 86_400_000).toISOString().slice(0, 10).replace(/-/g, "/");
    const res = await fetchImpl(`${WIKIPEDIA_TOP_URL}/${day}`, {
      headers: { "User-Agent": "BasicsTutor trending refresh", Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Wikipedia pageviews answered HTTP ${res.status} for ${day}`);
    return JSON.parse(await res.text())?.items?.[0]?.articles ?? [];
  }));
  for (const a of answers) {
    if (a.status !== "fulfilled" || !Array.isArray(a.value)) continue;
    for (const { article, views } of a.value) {
      if (typeof article !== "string" || typeof views !== "number" || NOT_ARTICLES.test(article) || NOT_FOR_US.test(article.replace(/_/g, " "))) continue;
      reads.set(article, (reads.get(article) ?? 0) + views);
    }
  }
  if (reads.size === 0) throw new Error("Wikipedia pageviews returned nothing for the past week");
  return Array.from(reads).sort((a, b) => b[1] - a[1]).slice(0, max).map(([name]) => name.replace(/_/g, " "));
}

/** Mix lists fairly: everyone's first item, then everyone's second... Repeats dropped (ignoring case). */
export function takeTurns(lists: string[][]): string[] {
  const seen = new Set<string>(), out: string[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) {
    for (const list of lists) {
      const term = list[i], key = term?.toLowerCase();
      if (term && !seen.has(key)) { seen.add(key); out.push(term); }
    }
  }
  return out;
}

/**
 * Both sources together. A country or source that fails is logged and
 * skipped; only when everything fails does this throw.
 */
export async function fetchWorldTrends(
  countries: string[] = TRENDS_COUNTRIES,
  now: Date = new Date(),
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): Promise<{ read: string[]; searched: string[] }> {
  const [wiki, ...geos] = await Promise.allSettled([fetchWikipediaTop(now, fetchImpl), ...countries.map((c) => fetchTrendingTerms(c, fetchImpl))]);
  [wiki, ...geos].forEach((r, i) => { if (r.status === "rejected") console.warn(`[Trending] ${i ? countries[i - 1] : "Wikipedia"} skipped: ${r.reason?.message ?? r.reason}`); });
  const read = wiki.status === "fulfilled" ? wiki.value : [];
  const searched = takeTurns(geos.map((g) => (g.status === "fulfilled" ? g.value : [])));
  if (read.length + searched.length === 0) throw new Error("No trend source answered (Wikipedia and every Google Trends country failed)");
  return { read, searched: searched.filter((t) => !NOT_FOR_US.test(t)) };
}
