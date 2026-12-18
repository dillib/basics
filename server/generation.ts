import { notifyIndexNow } from "./indexnow";
import { canonicalCategory, fieldSlug } from "../client/src/lib/categories";
import { reviewLesson } from "./safety";
import { withModeration } from "./moderation";
import { invalidateLibrary } from "./intake";
import { storage } from "./storage";
import { generateTopicContent, validateTopicContent } from "./ai";
import { buildTopicSlug, isLevel } from "@shared/levels";
import type { Topic } from "@shared/schema";

/**
 * Background processor for a topic-generation job.
 *
 * This is intentionally fire-and-forget: the HTTP route creates a job row,
 * returns immediately, and invokes this function without awaiting it. Progress
 * and the final result/error are persisted to the `generation_jobs` row so any
 * server instance can serve the status endpoint.
 *
 * It never throws — failures are recorded on the job so the client can react.
 */
export async function processGenerationJob(jobId: string): Promise<void> {
  try {
    const job = await storage.getGenerationJob(jobId);
    if (!job) {
      console.error(`[Generation] Job ${jobId} not found`);
      return;
    }

    const { title, slug, userId } = job;
    const level = isLevel(job.level) ? job.level : "adult";
    await storage.updateGenerationJob(jobId, { status: "processing", progress: 10 });

    // Guard against a race where the topic was created between enqueue and now
    // (e.g. two users searching the same title concurrently).
    const alreadyExists = await storage.getTopicBySlug(slug);
    if (alreadyExists) {
      await storage.updateGenerationJob(jobId, {
        status: "completed",
        progress: 100,
        topicId: alreadyExists.id,
        topicSlug: alreadyExists.slug,
      });
      return;
    }

    const framing = job.framing === "how_to" ? "how_to" : undefined;
    const content = await generateTopicContent(title, level, { framing });
    await storage.updateGenerationJob(jobId, { progress: 55 });

    // The AI corrects obvious typos (e.g. "Quantim" -> "Quantum") rather than
    // permanently saving whatever the user happened to type. If the corrected
    // title lands on a slug that already exists -- someone else already has
    // the correctly-spelled version -- link to that instead of creating a
    // near-duplicate topic.
    const canonicalTitle = content.title?.trim() || title;
    const canonicalSlug = buildTopicSlug(canonicalTitle, level);
    if (canonicalSlug !== slug) {
      const canonicalExisting = await storage.getTopicBySlug(canonicalSlug);
      if (canonicalExisting) {
        await storage.updateGenerationJob(jobId, {
          status: "completed",
          progress: 100,
          topicId: canonicalExisting.id,
          topicSlug: canonicalExisting.slug,
        });
        console.log(`[Generation] Job ${jobId}: "${title}" corrected to existing topic "${canonicalTitle}".`);
        return;
      }
    }

    // Validation is best-effort: a validation failure shouldn't fail the job.
    let validationResult: any = null;
    let confidenceScore: number | null = null;
    try {
      validationResult = await validateTopicContent(canonicalTitle, content);
      confidenceScore = validationResult?.overallConfidence ?? null;
    } catch (validationError) {
      console.error(`[Generation] Validation warning for job ${jobId}:`, validationError);
    }
    await storage.updateGenerationJob(jobId, { progress: 75 });

    // Publish gate (server/safety.ts): a lesson that fails is saved but held
    // -- unlisted and noindexed, reviewed in Admin -> Feedback. Unsafe
    // content ("blocked") isn't shown to anyone but admins.
    const review = await reviewLesson({
      title: canonicalTitle, level, description: content.description, shortAnswer: content.shortAnswer,
      principles: content.principles, practicalSteps: content.practicalSteps, confidenceScore, research: content.research,
    });
    if (!review.publish) console.warn(`[Generation] Job ${jobId}: "${canonicalTitle}" held for review: ${review.reasons.join("; ")}`);

    const newTopic = await storage.createTopic({
      userId: userId || null,
      title: canonicalTitle,
      slug: canonicalSlug,
      description: content.description,
      category: content.category,
      difficulty: content.difficulty,
      level,
      practicalSteps: content.practicalSteps,
      shortAnswer: content.shortAnswer ?? null,
      estimatedMinutes: content.estimatedMinutes,
      isPublic: review.publish,
      mindMapData: content.mindMap,
      confidenceScore,
      validationData: withModeration(validationResult, review),
    });

    const principleData = content.principles.map((p: any, index: number) => ({
      topicId: newTopic.id,
      orderIndex: index,
      title: p.title,
      explanation: p.explanation,
      analogy: p.analogy,
      visualType: p.visualType,
      visualData: p.visualData,
      keyTakeaways: p.keyTakeaways,
    }));
    await storage.createPrinciples(principleData);
    await storage.updateGenerationJob(jobId, { progress: 95 });

    // Track usage for authenticated users only.
    if (userId) {
      const user = await storage.getUser(userId);
      if (user) {
        await storage.updateUser(userId, { topicsUsed: (user.topicsUsed || 0) + 1 });
      }
    }

    await storage.updateGenerationJob(jobId, {
      status: "completed",
      progress: 100,
      topicId: newTopic.id,
      topicSlug: newTopic.slug,
    });
    console.log(`[Generation] Job ${jobId} completed -> topic ${newTopic.id}`);
    // New public lesson: let search engines know now (plus the library and subject hub it's listed in).
    if (review.publish) notifyIndexNow([`/topic/${newTopic.slug}`, "/topics", `/topics/${fieldSlug(canonicalCategory(newTopic.category))}`]);
    invalidateLibrary();
  } catch (error) {
    console.error(`[Generation] Job ${jobId} failed:`, error);
    await storage
      .updateGenerationJob(jobId, {
        status: "failed",
        error: error instanceof Error ? error.message : "Generation failed",
      })
      .catch((e) => console.error(`[Generation] Failed to record job failure for ${jobId}:`, e));
  }
}

/**
 * A lesson generated, fact-checked and through the publish gate, not yet
 * saved. For server-side lessons at a fixed URL (server/content-fixes.ts),
 * where processGenerationJob's slug-from-title rules don't apply.
 */
export interface PreparedLesson {
  title: string;
  level: "kid" | "teen" | "adult";
  content: Awaited<ReturnType<typeof generateTopicContent>>;
  validationResult: any;
  confidenceScore: number | null;
  review: Awaited<ReturnType<typeof reviewLesson>>;
}

export async function prepareLesson(title: string, level: "kid" | "teen" | "adult"): Promise<PreparedLesson> {
  const content = await generateTopicContent(title, level, {});
  let validationResult: any = null;
  let confidenceScore: number | null = null;
  try {
    validationResult = await validateTopicContent(content.title?.trim() || title, content);
    confidenceScore = validationResult?.overallConfidence ?? null;
  } catch (err) {
    console.error(`[Generation] Validation warning for "${title}":`, err);
  }
  const review = await reviewLesson({
    title, level, description: content.description, shortAnswer: content.shortAnswer,
    principles: content.principles, practicalSteps: content.practicalSteps, confidenceScore, research: content.research,
  });
  return { title, level, content, validationResult, confidenceScore, review };
}

/** Save a prepared lesson at exactly `slug` (refuses if the slug is taken). */
export async function saveLesson(p: PreparedLesson, slug: string): Promise<Topic> {
  if (await storage.getTopicBySlug(slug)) throw new Error(`Slug "${slug}" is already taken`);
  const { content } = p;
  if (!p.review.publish) console.warn(`[Generation] "${p.title}" held for review: ${p.review.reasons.join("; ")}`);
  const topic = await storage.createTopic({
    userId: null,
    title: p.title,
    slug,
    description: content.description,
    category: content.category,
    difficulty: content.difficulty,
    level: p.level,
    practicalSteps: content.practicalSteps,
    shortAnswer: content.shortAnswer ?? null,
    estimatedMinutes: content.estimatedMinutes,
    isPublic: p.review.publish,
    mindMapData: content.mindMap,
    confidenceScore: p.confidenceScore,
    validationData: withModeration(p.validationResult, p.review),
  });
  await storage.createPrinciples(content.principles.map((pr: any, index: number) => ({
    topicId: topic.id,
    orderIndex: index,
    title: pr.title,
    explanation: pr.explanation,
    analogy: pr.analogy,
    visualType: pr.visualType,
    visualData: pr.visualData,
    keyTakeaways: pr.keyTakeaways,
  })));
  return topic;
}
