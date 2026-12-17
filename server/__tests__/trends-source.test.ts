import { describe, it, expect, vi } from "vitest";
import { parseTrendsRss, fetchTrendingTerms, TRENDS_RSS_URL } from "../trends-source";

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
