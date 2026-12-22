import { describe, it, expect, vi } from "vitest";
import { parseTrendsRss, fetchTrendingTerms, fetchWikipediaTop, fetchWorldTrends, takeTurns, TRENDS_RSS_URL } from "../trends-source";

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:ht="https://trends.google.com/trending/rss" version="2.0">
  <channel>
    <title>Daily Search Trends</title>
    <item>
      <title>solar eclipse</title>
      <ht:approx_traffic>500+</ht:approx_traffic>
      <ht:news_item><ht:news_item_title>Eclipse &amp; more</ht:news_item_title></ht:news_item>
    </item>
    <item>
      <title><![CDATA[AT&T outage]]></title>
    </item>
    <item><title>Tom &amp; Jerry &#39;s &#x263A;</title></item>
    <item><title>solar eclipse</title></item>
    <item><title>   </title></item>
  </channel>
</rss>`;

function fakeFetch(status: number, body: string) {
  return vi.fn(async () => ({ ok: status >= 200 && status < 300, status, text: async () => body }));
}

describe("parseTrendsRss", () => {
  it("returns item titles only (not the channel title), decoded and deduped in order", () => {
    expect(parseTrendsRss(SAMPLE_RSS)).toEqual(["solar eclipse", "AT&T outage", "Tom & Jerry 's \u263A"]);
  });

  it("returns an empty list for a feed with no items", () => {
    expect(parseTrendsRss("<rss><channel><title>x</title></channel></rss>")).toEqual([]);
  });
});

describe("fetchTrendingTerms", () => {
  it("requests the RSS feed for the given country and parses it", async () => {
    const f = fakeFetch(200, SAMPLE_RSS);
    const terms = await fetchTrendingTerms("GB", f);
    expect(f).toHaveBeenCalledTimes(1);
    expect((f.mock.calls[0] as any[])[0]).toBe(`${TRENDS_RSS_URL}?geo=GB`);
    expect(terms[0]).toBe("solar eclipse");
  });

  it("throws a clear error on a non-200 answer (the old dailytrends 404 case)", async () => {
    await expect(fetchTrendingTerms("US", fakeFetch(404, "<html>Not Found</html>"))).rejects.toThrow(/HTTP 404/);
  });

  it("throws a clear error when the body is HTML instead of RSS", async () => {
    await expect(fetchTrendingTerms("US", fakeFetch(200, "<!doctype html><html></html>"))).rejects.toThrow(/did not return an RSS feed/);
  });
});

const wikiDay = (articles: [string, number][]) => JSON.stringify({ items: [{ articles: articles.map(([article, views], i) => ({ article, views, rank: i + 1 })) }] });
const at = new Date("2026-12-22T09:00:00Z");

describe("fetchWikipediaTop", () => {
  it("adds up a week of reads, skips pages that aren't articles, and survives a missing day", async () => {
    const urls: string[] = [];
    const f = vi.fn(async (url: string) => {
      urls.push(url);
      if (url.endsWith("2026/12/21")) return { ok: false, status: 404, text: async () => "not yet" };
      return { ok: true, status: 200, text: async () => wikiDay([["Main_Page", 9e6], ["Special:Search", 8e5], [".xxx", 7e5], ["Killing_of_Someone", 6e5], ["XNXX", 5e5], ["Dune:_Part_Three", 100], ["Winter_solstice", url.endsWith("2026/12/20") ? 900 : 10]]) };
    });
    expect(await fetchWikipediaTop(at, f)).toEqual(["Winter solstice", "Dune: Part Three"]);
    expect(urls).toHaveLength(7);
    expect(urls.some((u) => u.endsWith("/2026/12/15"))).toBe(true);
  });

  it("throws when the whole week is missing", async () => {
    await expect(fetchWikipediaTop(at, fakeFetch(500, ""))).rejects.toThrow(/nothing for the past week/);
  });
});

describe("fetchWorldTrends", () => {
  it("takes turns between countries and drops repeats", () => {
    expect(takeTurns([["a", "b"], [], ["A", "c", "d"]])).toEqual(["a", "b", "c", "d"]);
    expect(takeTurns([])).toEqual([]);
  });

  it("keeps going when a country or Wikipedia fails, and throws only when everything does", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const f = vi.fn(async (url: string) => (url.endsWith("geo=IN") ? { ok: true, status: 200, text: async () => SAMPLE_RSS } : { ok: false, status: 503, text: async () => "" }));
    const got = await fetchWorldTrends(["US", "IN"], at, f);
    expect(got.read).toEqual([]);
    expect(got.searched[0]).toBe("solar eclipse");
    await expect(fetchWorldTrends(["US"], at, fakeFetch(503, ""))).rejects.toThrow(/No trend source answered/);
    warn.mockRestore();
  });
});
