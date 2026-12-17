/**
 * Today's trending search terms, for the homepage "Trending Now" refresh
 * (server/refresh-trending-topics.ts).
 *
 * Source: Google Trends' public "Trending now" RSS feed
 * (https://trends.google.com/trending/rss?geo=US). It needs no API key and
 * returns about 10 current searches per country.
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
