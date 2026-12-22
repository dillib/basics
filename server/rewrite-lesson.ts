import { generateTopicContent, validateTopicContent } from "./ai";
import type { ResearchBrief } from "./research";
import { reviewLesson } from "./safety";
import { acceptRewrite } from "./self-heal";
import { applyTopicContent } from "./topic-content";
import { withModeration } from "./moderation";
import { isLevel } from "@shared/levels";
import type { Topic } from "@shared/schema";

export interface RewriteResult { replaced: boolean; why: string; oldScore: number | null; newScore: number }

/**
 * Rewrite a live lesson to fix named problems (self-heal and the goals
 * agent). The new version replaces the old one only if its fact-check score
 * is good enough and it passes the same publish gate as a new lesson. The
 * old version is saved first (Admin > Feedback > Restore).
 */
export async function rewriteLesson(topic: Topic, notes: string, reason: string, research: ResearchBrief | null): Promise<RewriteResult> {
  const level = isLevel(topic.level) ? topic.level : "adult";
  const content = await generateTopicContent(topic.title, level, { revisionNotes: notes, research });
  const validation = await validateTopicContent(topic.title, content);
  const oldScore = topic.confidenceScore ?? null;
  const newScore = validation.overallConfidence;
  if (!acceptRewrite(oldScore, newScore)) return { replaced: false, why: `it scored ${newScore}, the current version ${oldScore ?? "n/a"}`, oldScore, newScore };
  const review = await reviewLesson({ title: topic.title, level, description: content.description, shortAnswer: content.shortAnswer, principles: content.principles, practicalSteps: content.practicalSteps, confidenceScore: newScore, research: content.research });
  if (!review.publish) return { replaced: false, why: `it failed the publish gate (${review.reasons.join("; ")})`, oldScore, newScore };
  await applyTopicContent(topic, content, { reason: reason.slice(0, 1000), confidenceScore: newScore, validationData: withModeration(validation, review) });
  return { replaced: true, why: "it passed the fact check and the publish gate", oldScore, newScore };
}
