/**
 * IndexNow (indexnow.org): tell Bing, Yandex, Naver, Seznam... the moment a
 * page is published or changed, instead of waiting for a re-crawl. Bing's
 * index also feeds ChatGPT search and Copilot.
 *
 * What gets pinged:
 * - lessons, when they are published, rewritten or rolled back (plus /topics
 *   and the lesson's subject hub /topics/<field> on publish);
 * - worksheets (/worksheets, /worksheets/<slug>) and subject hubs, once a
 *   few minutes after a deploy, but only when they changed recently (see
 *   announceSitePages below).
 *
 * Unchanged URLs are not re-pinged: each URL is sent at most once per
 * PING_COOLDOWN_MS per server process, and the deploy-time announcement only
 * covers pages whose `updated` date is inside ANNOUNCE_WINDOW_DAYS.
 *
 * Turn every ping off with INDEXNOW_DISABLED=true.
 *
 * The key is public by design -- search engines verify it by fetching
 * /<key>.txt from this site (served in routes.ts). Override with
 * INDEXNOW_KEY if it ever needs rotating.
 */
import { WORKSHEETS } from "@shared/worksheets";

export const INDEXNOW_KEY = process.env.INDEXNOW_KEY || "a763e0002b6d297a11a8546ce5e5cfac";

const SITE = (process.env.PUBLIC_URL || "https://www.basicstutor.com").replace(/\/$/, "");

/** The same URL is not sent again within this long (per server process). */
export const PING_COOLDOWN_MS = 60 * 60 * 1000;

/**
 * Deploy-time announcement: a page is pinged after a deploy only if it
 * changed within this many days. Bump a worksheet's `updated` date (or
 * HUB_PAGES_UPDATED) when its content changes.
 */
export const ANNOUNCE_WINDOW_DAYS = 7;

/** Last change to the subject hub page template (/topics/<field>). New lessons ping their own hub. */
export const HUB_PAGES_UPDATED = "2026-12-18";

const lastSent = new Map<string, number>();

export function indexNowEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" && env.INDEXNOW_DISABLED !== "true";
}

const normalize = (p: string) => (p.startsWith("/") ? p : `/${p}`);

/**
 * Drop duplicates and paths sent within the cooldown; records the ones kept
 * as sent at `now`. Pure apart from the map it is given.
 */
export function takeDuePaths(paths: string[], now: number, sent: Map<string, number>, cooldownMs = PING_COOLDOWN_MS): string[] {
  const due: string[] = [];
  for (const p of Array.from(new Set(paths.map(normalize)))) {
    const at = sent.get(p);
    if (at !== undefined && now - at < cooldownMs) continue;
    sent.set(p, now);
    due.push(p);
  }
  return due;
}

/** Fire-and-forget; never throws. Production only (dev URLs aren't public). */
export function notifyIndexNow(paths: string[]): void {
  if (!indexNowEnabled() || paths.length === 0) return;
  const due = takeDuePaths(paths, Date.now(), lastSent);
  if (due.length === 0) return;
  const host = new URL(SITE).host;
  const urlList = due.map((p) => `${SITE}${p}`);
  fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList }),
    signal: AbortSignal.timeout(10_000),
  })
    .then((r) => console.log(`[IndexNow] ${urlList.length} URL(s) -> ${r.status}`))
    .catch((err) => console.warn("[IndexNow] ping failed:", err?.message));
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isRecent(date: string, now: number, windowDays: number): boolean {
  const at = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(at) && now - at < windowDays * DAY_MS && at <= now;
}

/**
 * Worksheet and subject hub paths that changed recently enough to announce
 * after a deploy. `hubPaths` are the indexable hubs (same list as the sitemap).
 */
export function recentSitePages(
  hubPaths: string[],
  now: number,
  opts: { worksheets?: { slug: string; updated: string }[]; hubsUpdated?: string; windowDays?: number } = {},
): string[] {
  const worksheets = opts.worksheets ?? WORKSHEETS;
  const windowDays = opts.windowDays ?? ANNOUNCE_WINDOW_DAYS;
  const changed = worksheets.filter((w) => isRecent(w.updated, now, windowDays)).map((w) => `/worksheets/${w.slug}`);
  const paths = changed.length ? ["/worksheets", ...changed] : [];
  if (isRecent(opts.hubsUpdated ?? HUB_PAGES_UPDATED, now, windowDays)) paths.push(...hubPaths);
  return paths;
}

/**
 * Production hook: a few minutes after start (so the new deploy is serving),
 * ping recently changed worksheet and hub pages. One ping per process.
 */
export function scheduleSitePagesAnnouncement(getHubPaths: () => Promise<string[]>, delayMs = 3 * 60_000): void {
  if (!indexNowEnabled()) return;
  setTimeout(() => {
    getHubPaths()
      .catch((err) => {
        console.warn("[IndexNow] hub list failed, announcing worksheets only:", err?.message);
        return [] as string[];
      })
      .then((hubs) => {
        const paths = recentSitePages(hubs, Date.now());
        if (paths.length) notifyIndexNow(paths);
        else console.log("[IndexNow] no recently changed worksheet or hub pages to announce");
      });
  }, delayMs).unref();
}
