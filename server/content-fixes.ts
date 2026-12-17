/**
 * One-time lesson fixes approved by Pranav (Cycle 2 lesson list, Dec 17).
 *
 * Runs by itself a minute after the server starts in production, so nobody
 * has to open a Render shell. Every step checks the current state first and
 * only acts when the lesson still looks the way it did when the list was
 * made, so re-running is a no-op and a manual edit in Admin is never
 * overwritten. Turn it off with CONTENT_FIXES=off.
 *
 *  1. silk-road: title -> "How the Silk Road Worked" (URL kept).
 *  2. management-strategy: title -> "How Business Strategy Works" (URL kept).
 *  3. factors: the systems-thinking lesson moves to /topic/causal-factors
 *     ("How Causal Factors Work"); a new math lesson, "Factors and Multiples",
 *     takes /topic/factors. The new lesson is generated first and the swap
 *     happens only once it exists, so /topic/factors never goes empty.
 *  4. pegy-ratio: a broader lesson, "How Stock Valuation Ratios Work", is
 *     generated; once it passes the publish gate, /topic/pegy-ratio 301s to it.
 *
 * Rollback (Admin can't edit titles or slugs, so SQL):
 *   UPDATE topics SET title='Silk Road' WHERE slug='silk-road';
 *   UPDATE topics SET title='Management Strategy' WHERE slug='management-strategy';
 *   UPDATE topics SET redirect_to=NULL WHERE slug='pegy-ratio';
 *   -- factors: unpublish the new math lesson in Admin, then
 *   UPDATE topics SET slug='factors-and-multiples-old' WHERE slug='factors';
 *   UPDATE topics SET slug='factors', title='Factors' WHERE slug='causal-factors';
 */
import type { Topic } from "@shared/schema";
import { prepareLesson, saveLesson, type PreparedLesson } from "./generation";
import { notifyIndexNow } from "./indexnow";
import { invalidateLibrary } from "./intake";
import { storage } from "./storage";
import { canonicalCategory } from "../client/src/lib/categories";

/** What the fixes need from storage and generation (swapped out in tests). */
export interface FixDeps {
  getTopicBySlug(slug: string): Promise<Topic | undefined>;
  updateTopic(id: string, updates: Partial<Topic>): Promise<unknown>;
  prepareLesson(title: string, level: "kid" | "teen" | "adult"): Promise<PreparedLesson>;
  saveLesson(prepared: PreparedLesson, slug: string): Promise<Topic>;
  log(message: string): void;
}

const RETITLES = [
  { slug: "silk-road", from: "Silk Road", to: "How the Silk Road Worked" },
  { slug: "management-strategy", from: "Management Strategy", to: "How Business Strategy Works" },
];

export const FACTORS = { slug: "factors", movedSlug: "causal-factors", movedTitle: "How Causal Factors Work", newTitle: "Factors and Multiples" };
export const VALUATION = { oldSlug: "pegy-ratio", slug: "how-stock-valuation-ratios-work", title: "How Stock Valuation Ratios Work" };

/** Apply every step that still applies. Returns what changed, for the log and tests. */
export async function runContentFixes(d: FixDeps): Promise<string[]> {
  const done: string[] = [];

  for (const r of RETITLES) {
    const t = await d.getTopicBySlug(r.slug);
    if (t && t.title.trim() === r.from) {
      await d.updateTopic(t.id, { title: r.to });
      done.push(`retitled ${r.slug}: "${r.from}" -> "${r.to}"`);
    }
  }

  // Factors: only while /topic/factors is still the systems-thinking lesson.
  // The new lesson is generated before anything moves; if saving it fails,
  // the old lesson moves back, so /topic/factors is never left empty.
  const current = await d.getTopicBySlug(FACTORS.slug);
  const moved = await d.getTopicBySlug(FACTORS.movedSlug);
  const isOldFactors = !!current && canonicalCategory(current.category) !== "Math & Statistics" && !moved;
  if (isOldFactors || (!current && moved)) {
    const lesson = await d.prepareLesson(FACTORS.newTitle, "kid");
    const oldTitle = current?.title ?? "";
    if (isOldFactors) {
      await d.updateTopic(current!.id, { slug: FACTORS.movedSlug, title: FACTORS.movedTitle });
      done.push(`moved /topic/${FACTORS.slug} -> /topic/${FACTORS.movedSlug} "${FACTORS.movedTitle}"`);
    }
    try {
      const created = await d.saveLesson({ ...lesson, title: FACTORS.newTitle }, FACTORS.slug);
      done.push(`created /topic/${FACTORS.slug} "${FACTORS.newTitle}" (${created.isPublic ? "public" : "held for review"})`);
    } catch (err) {
      if (isOldFactors) {
        await d.updateTopic(current!.id, { slug: FACTORS.slug, title: oldTitle });
        done.pop();
      }
      throw err;
    }
  }

  // Stock valuation ratios, then point pegy-ratio at it once it's public.
  const pegy = await d.getTopicBySlug(VALUATION.oldSlug);
  if (pegy && !pegy.redirectTo) {
    let target = await d.getTopicBySlug(VALUATION.slug);
    if (!target) {
      const lesson = await d.prepareLesson(VALUATION.title, "adult");
      target = await d.saveLesson({ ...lesson, title: VALUATION.title }, VALUATION.slug);
      done.push(`created /topic/${VALUATION.slug} (${target.isPublic ? "public" : "held for review"})`);
    }
    if (target.isPublic) {
      await d.updateTopic(pegy.id, { redirectTo: VALUATION.slug });
      done.push(`/topic/${VALUATION.oldSlug} now 301s to /topic/${VALUATION.slug}`);
    } else {
      d.log(`[ContentFixes] ${VALUATION.slug} is held for review; pegy-ratio will redirect once it's published (next restart).`);
    }
  }

  return done;
}

/** Production hook: run once, a minute after start, and log the outcome. */
export function scheduleContentFixes(): void {
  if (process.env.NODE_ENV !== "production" || process.env.CONTENT_FIXES === "off" || !process.env.DATABASE_URL) return;
  setTimeout(() => {
    runContentFixes({
      getTopicBySlug: (s) => storage.getTopicBySlug(s),
      updateTopic: (id, u) => storage.updateTopic(id, u as never),
      prepareLesson,
      saveLesson: (p, slug) => saveLesson(p, slug),
      log: (m) => console.log(m),
    })
      .then((done) => {
        if (!done.length) return;
        console.log(`[ContentFixes] ${done.join("; ")}`);
        invalidateLibrary();
        notifyIndexNow(["/topic/factors", "/topic/causal-factors", `/topic/${VALUATION.slug}`, "/topic/silk-road", "/topic/management-strategy", "/topics"]);
      })
      .catch((err) => console.error("[ContentFixes] failed (will retry on next restart):", err));
  }, 60_000).unref();
}
