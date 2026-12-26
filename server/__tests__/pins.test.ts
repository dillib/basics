import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WORKSHEETS } from "@shared/worksheets";
import { FIRST_PIN_DATE, PIN_ORDER, PIN_START, buildPinFeed, releasedPins } from "../pins";
import { visitSteps } from "../visits";
import { visitorKind } from "../../client/src/lib/attribution";

const base = "https://www.basicstutor.com";
const at = (day: number, hour = 15) => new Date(Date.parse(`${PIN_START}T00:00:00Z`) + day * 86_400_000 + hour * 3_600_000);

describe("the Pinterest feed", () => {
  it("releases every worksheet once, and each has both pictures", () => {
    expect([...PIN_ORDER].sort()).toEqual(WORKSHEETS.map((w) => w.slug).sort());
    for (const s of PIN_ORDER) for (const f of [`${s}.jpg`, `og/${s}.jpg`]) {
      expect(existsSync(`client/public/pins/${f}`), `${f}: run scripts/make-pins.mjs`).toBe(true);
    }
  });

  it("adds one a day, newest first, and stops when all are out", () => {
    expect(releasedPins(at(0), {}).map((p) => p.worksheet.slug)).toEqual([PIN_ORDER[0]]);
    expect(releasedPins(at(2), {}).map((p) => p.worksheet.slug)).toEqual([PIN_ORDER[2], PIN_ORDER[1], PIN_ORDER[0]]);
    expect(releasedPins(at(999), {})).toHaveLength(WORKSHEETS.length);
  });

  it("releases only the first worksheet early and leaves the other dates alone", () => {
    expect(releasedPins(new Date(`${FIRST_PIN_DATE}T13:59:00Z`), {})).toHaveLength(0);
    // Dec 25 in the evening, New York (already Dec 26 in UTC), until the second one on Dec 29.
    for (const now of ["2026-12-25T14:00:00Z", "2026-12-26T01:00:00Z", "2026-12-28T15:00:00Z", "2026-12-29T13:59:00Z"]) {
      expect(releasedPins(new Date(now), {}).map((p) => p.worksheet.slug), now).toEqual([PIN_ORDER[0]]);
    }
    const dates = releasedPins(at(999), {}).reverse().map((p) => p.date.toISOString());
    expect(dates[0]).toBe("2026-12-25T14:00:00.000Z");
    expect(dates[1]).toBe("2026-12-29T14:00:00.000Z");
    expect(dates.slice(1)).toEqual(PIN_ORDER.slice(1).map((_, i) => at(i + 1, 14).toISOString()));
  });

  it("links to the worksheet with a Pinterest tag, and is empty when switched off", () => {
    const xml = buildPinFeed(base, at(0), {});
    expect(xml).toContain(`<link>${base}/worksheets/${PIN_ORDER[0]}?utm_source=pinterest.com&amp;utm_medium=social</link>`);
    expect(xml).toContain(`${base}/pins/${PIN_ORDER[0]}.jpg`);
    const off = buildPinFeed(base, at(9), { PINTEREST_FEED: "off" });
    expect(off).toContain("</channel>");
    expect(off).not.toContain("<item>");
  });
});

describe("counting visits", () => {
  it("counts the channel, the worksheet and the visitor", () => {
    expect(visitSteps({ utmSource: "pinterest.com", utmMedium: "social", worksheet: true, visitor: "new" })).toEqual(["visit_pinterest", "sheet_pinterest", "visitor_new"]);
    expect(visitSteps({ referrer: "https://pin.it/", worksheet: false })).toEqual(["visit_pinterest"]);
    expect(visitSteps({ referrer: "https://www.google.com/", worksheet: true, visitor: "back" })).toEqual(["visit_search", "sheet_search", "visitor_back"]);
    expect(visitSteps({ referrer: "https://notpinterest.com/", worksheet: false })).toEqual(["visit_referral"]);
  });

  it("leaves out a visit that came from our own site", () => {
    expect(visitSteps({ referrer: `${base}/topics`, worksheet: true, visitor: "new" }, ["basicstutor.com"])).toEqual([]);
  });

  it("counts each browser once as new and once as back", () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(["2027-01-01", "2027-01-01", "2027-01-05", "2027-01-05", "2027-02-01"].map((d) => visitorKind(store, d))).toEqual(["new", undefined, "back", undefined, undefined]);
  });
});
