import { WORKSHEET_BY_SLUG, type Worksheet } from "@shared/worksheets";

/**
 * The Pinterest feed (/feeds/worksheets.xml): one more worksheet every day.
 * Pinterest reads it about once a day and turns each new item into a Pin
 * (Settings > Create Pins in bulk > Auto-publish). No Pinterest key, no
 * password and no job on our side: what is in the feed depends only on the date.
 *
 * Pictures: client/public/pins, made by scripts/make-pins.mjs.
 * Off switch: PINTEREST_FEED=off (the feed stays valid but empty, so nothing
 * new is pinned; Pins already published stay on Pinterest).
 */

/** Day 0 of the schedule: worksheet i is released i days later, at PIN_HOUR_UTC. */
export const PIN_START = "2026-12-28";
/** The first worksheet went out early, on its own; the others keep their dates from PIN_START. */
export const FIRST_PIN_DATE = "2026-12-25";
const PIN_HOUR_UTC = 14; // morning in the US
const DAY = 86_400_000;

/** Release order, mixed across grades. Add new worksheets at the END: moving one changes its date. */
export const PIN_ORDER = [
  "grade-3-multiplication",
  "kindergarten-counting",
  "grade-5-adding-subtracting-fractions",
  "grade-1-addition-subtraction",
  "grade-7-integer-operations",
  "grade-2-addition-subtraction",
  "grade-4-multiplication",
  "gcf",
  "grade-6-ratios",
  "grade-8-exponents",
  "grade-3-fractions",
  "kindergarten-comparing-numbers",
  "grade-5-multiplying-dividing-fractions",
  "grade-1-place-value",
  "grade-7-two-step-equations",
  "grade-2-place-value",
  "grade-4-long-division",
  "lcm",
  "grade-6-fractions-decimals",
  "grade-8-scientific-notation",
  "grade-3-division",
  "kindergarten-addition",
  "grade-5-decimals",
  "grade-1-telling-time",
  "grade-7-percent-change",
  "grade-2-telling-time",
  "grade-4-equivalent-fractions",
  "prime-factorization",
  "grade-6-percents",
  "grade-8-linear-equations",
  "grade-3-area-perimeter",
  "kindergarten-subtraction",
  "grade-5-volume",
  "grade-1-word-problems",
  "grade-7-circles",
  "grade-2-money",
  "grade-4-adding-subtracting-fractions",
  "gcf-word-problems",
  "grade-6-order-of-operations",
  "grade-8-slope",
  "grade-3-rounding",
  "kindergarten-shapes",
  "grade-5-coordinate-plane",
  "grade-1-number-patterns",
  "grade-7-probability",
  "grade-2-arrays-skip-counting",
  "grade-4-decimals",
  "gcf-and-lcm",
  "grade-6-one-step-equations",
  "grade-8-pythagorean-theorem",
  "grade-3-addition-subtraction",
  "grade-5-order-of-operations",
  "grade-7-proportions",
  "grade-4-factors-multiples",
  "gcf-distributive-property",
  "grade-6-integers",
  "grade-8-systems-of-equations",
  "grade-4-angles",
];

const pinDate = (i: number) => new Date(Date.parse(`${i === 0 ? FIRST_PIN_DATE : PIN_START}T00:00:00Z`) + PIN_HOUR_UTC * 3_600_000 + i * DAY);

/** Worksheets released so far, newest first. */
export function releasedPins(now = new Date(), env: NodeJS.ProcessEnv = process.env): { worksheet: Worksheet; date: Date }[] {
  if (env.PINTEREST_FEED === "off") return [];
  return PIN_ORDER.map((slug, i) => ({ worksheet: WORKSHEET_BY_SLUG[slug], date: pinDate(i) }))
    .filter((p) => p.worksheet && p.date <= now)
    .reverse();
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildPinFeed(baseUrl: string, now = new Date(), env: NodeJS.ProcessEnv = process.env): string {
  const items = releasedPins(now, env).map(({ worksheet: w, date }) => {
    const url = `${baseUrl}/worksheets/${w.slug}`;
    const image = `${baseUrl}/pins/${w.slug}.jpg`;
    return `    <item>
      <title>${esc(w.h1)}</title>
      <link>${esc(`${url}?utm_source=pinterest.com&utm_medium=social`)}</link>
      <guid isPermaLink="false">${esc(url)}</guid>
      <pubDate>${date.toUTCString()}</pubDate>
      <description>${esc(w.description)}</description>
      <enclosure url="${esc(image)}" type="image/jpeg" length="0" />
      <media:content url="${esc(image)}" medium="image" type="image/jpeg" width="1000" height="1500" />
    </item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>BasicsTutor: free math worksheets</title>
    <link>${esc(baseUrl)}/worksheets</link>
    <description>A free printable math worksheet every day, kindergarten to grade 8, with answer keys.</description>
    <language>en</language>
    <atom:link href="${esc(baseUrl)}/feeds/worksheets.xml" rel="self" type="application/rss+xml" />
${items.join("\n")}
  </channel>
</rss>`;
}
