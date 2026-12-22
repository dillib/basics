/**
 * Refreshes "Trending this week" (home page link and /topics#trending) from
 * what the world is reading and searching for. Runs weekly (a Render Cron
 * Job, see render.yaml) but is safe to run by hand at any time.
 *
 * Pipeline:
 *  1. Read the week's most-read Wikipedia articles and trending searches from
 *     countries on every continent (./trends-source: free, no API key).
 *  2. Ask Gemini to pick the ideas worth teaching, education first
 *     (filterTrendingTopics in ./ai: raw trends are mostly match scores and
 *     celebrities).
 *  3. For each: reuse the lesson if we already have it, otherwise generate it
 *     through the same safety and publish gates as any other lesson.
 *  4. Only once the new lessons are ready, swap them in for last week's. If
 *     none pass, last week's stay. Old ones remain in the Topic Library.
 *
 * Usage:
 *   DATABASE_URL="postgres://..." GOOGLE_API_KEY="..." npm run refresh:trending
 */
import { storage } from "./storage";
import { generateTopicContent, validateTopicContent, filterTrendingTopics } from "./ai";
import { pool } from "./db";
import { checkRequest, reviewLesson } from "./safety";
import { withModeration } from "./moderation";
import { TRENDS_COUNTRIES, fetchWorldTrends } from "./trends-source";

const MAX_TRENDING_TOPICS = 5;
/** Ask for a few spares, since some fail the safety or publish gate. */
const CANDIDATES = 8;
const COUNTRIES = process.env.TRENDS_GEO?.split(",").map((c) => c.trim()).filter(Boolean) ?? TRENDS_COUNTRIES;

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/** The id of a public lesson on this subject, made if we don't have one; null if it can't be featured. */
async function lessonFor(title: string): Promise<string | null> {
  const slug = slugify(title);
  const existing = await storage.getTopicBySlug(slug);

  if (existing) {
    // Never re-publish a lesson the publish gate is holding.
    if (!existing.isPublic) {
      console.log(`[Trending] "${title}" exists but is held for review — not featured.`);
      return null;
    }
    console.log(`[Trending] "${title}" already exists — reusing it.`);
    return existing.id;
  }

  // Trending subjects come from the open web: same request gate as a reader's search.
  const gate = await checkRequest(title);
  if (!gate.allowed) {
    console.log(`[Trending] "${title}" skipped by the safety gate (${gate.category}).`);
    return null;
  }
  console.log(`[Trending] Generating "${title}"...`);
  const content = await generateTopicContent(title);
  const canonicalTitle = content.title?.trim() || title;

  let confidenceScore: number | null = null;
  let validationResult: any = null;
  try {
    const validation = await validateTopicContent(canonicalTitle, content);
    confidenceScore = validation.overallConfidence;
    validationResult = validation;
  } catch (err) {
    console.warn(`[Trending] Validation failed for "${title}" (continuing without it):`, err);
  }

  const review = await reviewLesson({ title: canonicalTitle, level: "adult", description: content.description, shortAnswer: content.shortAnswer, principles: content.principles, practicalSteps: content.practicalSteps, confidenceScore, research: content.research });
  if (!review.publish) {
    // Don't feature (or even store) a trending lesson that fails the gate.
    console.warn(`[Trending] "${canonicalTitle}" failed the publish gate (${review.reasons.join("; ")}) — skipped.`);
    return null;
  }

  const topic = await storage.createTopic({
    userId: null,
    title: canonicalTitle,
    slug,
    description: content.description,
    category: content.category,
    difficulty: content.difficulty,
    estimatedMinutes: content.estimatedMinutes,
    isPublic: true,
    isTrending: false,
    mindMapData: content.mindMap,
    confidenceScore,
    shortAnswer: content.shortAnswer ?? null,
    practicalSteps: content.practicalSteps,
    validationData: withModeration(validationResult, review),
  });

  await storage.createPrinciples(
    content.principles.map((p, index) => ({
      topicId: topic.id,
      orderIndex: index,
      title: p.title,
      explanation: p.explanation,
      analogy: p.analogy,
      visualType: p.visualType,
      visualData: p.visualData,
      keyTakeaways: p.keyTakeaways,
    })),
  );

  console.log(`[Trending] Created "${title}" (${content.principles.length} principles).`);
  return topic.id;
}

async function main() {
  console.log(`[Trending] Reading Wikipedia and Google Trends (${COUNTRIES.join(", ")})...`);
  const trends = await fetchWorldTrends(COUNTRIES);
  console.log(`[Trending] Got ${trends.read.length} most-read articles and ${trends.searched.length} searches.`);

  const candidates = await filterTrendingTopics(trends, CANDIDATES);
  console.log(`[Trending] Gemini selected ${candidates.length} candidate(s):`);
  candidates.forEach((c) => console.log(`  - ${c.title} (${c.reason})`));

  const ready: string[] = [];
  for (const { title } of candidates) {
    if (ready.length >= MAX_TRENDING_TOPICS) break;
    try {
      const id = await lessonFor(title);
      if (id && !ready.includes(id)) ready.push(id);
    } catch (err) {
      console.error(`[Trending] Failed on "${title}":`, err);
    }
  }
  if (ready.length === 0) {
    console.log("[Trending] Nothing qualified — last week's set stays.");
    return;
  }

  await storage.clearTrendingFlags();
  for (let i = 0; i < ready.length; i++) await storage.updateTopic(ready[i], { isTrending: true, trendingRank: i });
  console.log(`[Trending] Featured ${ready.length} lesson(s).`);

  console.log("\n[Trending] Done.");
}

main()
  .catch((err) => {
    console.error("[Trending] Fatal error:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
