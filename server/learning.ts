import { sql, type SQL } from "drizzle-orm";
import { storage } from "./storage";
import { generateQuizQuestions } from "./ai";

/**
 * What each signed-in learner knows, and proof that it lasted.
 *
 * Learner memory is worked out from answers we already store (quiz answers
 * and one-week checks), so there is one record and nothing to keep in sync.
 * The lesson page, the quiz writer and the tutor all read it here.
 * Self-graded flashcards don't count: they are opinions, not evidence.
 *
 * Proof of learning: from 7 days after someone starts learning an idea, its
 * review asks a real question. A right answer counts towards "weekly proven
 * learners", the first goal in docs/GOALS.md.
 *
 * Privacy: signed-in accounts only (the kids' tutor has no accounts and is
 * not included). Only idea titles are ever put in an AI prompt, never who the
 * learner is. Rows are deleted with the account. Off switch: LEARNER_MEMORY=off.
 */

export const PROOF_DAYS = 7;
const DAY_MS = 86_400_000;
export const learnerMemoryOn = () => process.env.LEARNER_MEMORY !== "off";

const rows = async <T>(q: SQL): Promise<T[]> => (await (await import("./db")).db.execute(q)).rows as T[];

export const daysSince = (from: Date | string | null | undefined, now = new Date()) =>
  from ? Math.floor((now.getTime() - new Date(from).getTime()) / DAY_MS) : 0;

/** Is this review old enough to ask a real question instead of a flashcard? */
export const needsCheck = (review: { createdAt: Date | null }, now = new Date()) =>
  learnerMemoryOn() && daysSince(review.createdAt, now) >= PROOF_DAYS;

// ---- Learner memory ----

export interface MemoryItem {
  principleId: string;
  title: string;
  topicId: string;
  topicTitle: string;
  slug: string;
  /** proven: right a week or more later. solid: right last time. shaky: wrong last time. */
  state: "proven" | "solid" | "shaky";
}

/** The latest evidence for each idea this learner has answered questions on. */
export async function getLearnerMemory(userId: string): Promise<MemoryItem[]> {
  if (!learnerMemoryOn()) return [];
  const r = await rows<Omit<MemoryItem, "state"> & { ok: boolean; proven: boolean }>(sql`
    WITH evidence AS (
      SELECT q.principle_id, bool_and(q.is_correct) AS ok, z.completed_at AS at, false AS proven
      FROM questions q JOIN quizzes z ON z.id = q.quiz_id
      WHERE z.user_id = ${userId} AND z.completed_at IS NOT NULL
        AND q.principle_id IS NOT NULL AND q.is_correct IS NOT NULL
      GROUP BY q.principle_id, z.id
      UNION ALL
      SELECT principle_id, correct, created_at, days_since_learned >= ${PROOF_DAYS}
      FROM learning_checks WHERE user_id = ${userId}
    )
    SELECT DISTINCT ON (e.principle_id) e.principle_id AS "principleId", p.title, t.id AS "topicId",
           t.title AS "topicTitle", t.slug, e.ok, e.proven
    FROM evidence e JOIN principles p ON p.id = e.principle_id JOIN topics t ON t.id = p.topic_id
    ORDER BY e.principle_id, e.at DESC`);
  return r.map(({ ok, proven, ...item }) => ({ ...item, state: !ok ? "shaky" : proven ? "proven" : "solid" }));
}

/** Memory is a bonus: a database hiccup must never stop a quiz or a tutor reply. */
export async function memoryOrEmpty(userId: string | null | undefined): Promise<MemoryItem[]> {
  if (!userId) return [];
  return getLearnerMemory(userId).catch((err) => {
    console.warn("[Learning] memory unavailable:", (err as Error)?.message);
    return [];
  });
}

const quote = (titles: string[]) => titles.map((t) => JSON.stringify(t.slice(0, 120))).join(", ");

/** Ideas in this lesson the learner got wrong last time (the quiz asks about them again). */
export const shakyIn = (memory: MemoryItem[], topicId: string) =>
  memory.filter((m) => m.topicId === topicId && m.state === "shaky").map((m) => m.title);

/** What the tutor is told: idea titles only, this lesson first. "" when there's nothing useful. */
export function tutorNote(memory: MemoryItem[], topicId: string): string {
  const here = memory.filter((m) => m.topicId === topicId);
  const shaky = here.filter((m) => m.state === "shaky").map((m) => m.title).slice(0, 6);
  const good = here.filter((m) => m.state !== "shaky").map((m) => m.title).slice(0, 6);
  const elsewhere = memory.filter((m) => m.topicId !== topicId && m.state === "proven").map((m) => m.title).slice(0, 5);
  const lines = [
    shaky.length ? `- Got wrong last time in this lesson: ${quote(shaky)}. If the question touches one of these, slow down, explain it a different way and check they follow.` : "",
    good.length ? `- Answered correctly in this lesson: ${quote(good)}. Build on these; don't re-teach them unless asked.` : "",
    elsewhere.length ? `- Remembers from other lessons: ${quote(elsewhere)}. Use one as a comparison only if it really helps.` : "",
  ].filter(Boolean);
  return lines.length ? `WHAT THIS LEARNER HAS SHOWN SO FAR (from their own quiz answers; use it quietly, don't recite it):\n${lines.join("\n")}` : "";
}

// ---- The one-week check ----

export interface CheckQuestion { id: string; questionText: string; options: string[] }
interface StoredQuestion extends CheckQuestion { correctAnswer: number; explanation: string | null }

/**
 * A stored question on this idea, preferring one the learner hasn't seen.
 * Skips questions written before the lesson was last rewritten.
 */
async function findQuestion(principleId: string, topicId: string, userId: string): Promise<StoredQuestion | null> {
  const [q] = await rows<StoredQuestion>(sql`
    SELECT q.id, q.question_text AS "questionText", q.options, q.correct_answer AS "correctAnswer", q.explanation
    FROM questions q JOIN quizzes z ON z.id = q.quiz_id
    WHERE q.principle_id = ${principleId} AND z.topic_id = ${topicId}
      AND cardinality(q.options) >= 2 AND q.correct_answer >= 0 AND q.correct_answer < cardinality(q.options)
      AND z.created_at > COALESCE((SELECT MAX(created_at) FROM topic_versions WHERE topic_id = ${topicId}), 'epoch'::timestamp)
    ORDER BY (z.user_id IS NOT DISTINCT FROM ${userId}::varchar
              OR EXISTS (SELECT 1 FROM learning_checks c WHERE c.question_id = q.id AND c.user_id = ${userId})), random()
    LIMIT 1`);
  return q ?? null;
}

/** The question for a due review. Writes a fresh set for the lesson only when none is stored. */
export async function getCheckQuestion(review: { principleId: string; topicId: string; userId: string }): Promise<CheckQuestion | null> {
  let q = await findQuestion(review.principleId, review.topicId, review.userId);
  if (!q) {
    const topic = await storage.getTopic(review.topicId);
    const principles = await storage.getPrinciplesByTopic(review.topicId);
    const target = principles.find((p) => p.id === review.principleId);
    if (!topic || !target) return null;
    const written = await generateQuizQuestions(topic.title, principles, [target.title]);
    const quiz = await storage.createQuiz({ topicId: topic.id, userId: null, totalQuestions: written.length });
    await storage.createQuestions(written.map((w) => ({ quizId: quiz.id, ...w })));
    q = await findQuestion(review.principleId, review.topicId, review.userId);
  }
  // The right answer stays on the server until they've answered.
  return q ? { id: q.id, questionText: q.questionText, options: q.options } : null;
}

/** Mark an answer. Null when the question isn't about this review's idea. */
export async function markCheck(principleId: string, questionId: string, answer: number) {
  const [q] = await rows<StoredQuestion>(sql`
    SELECT id, correct_answer AS "correctAnswer", explanation FROM questions
    WHERE id = ${questionId} AND principle_id = ${principleId}`);
  return q ? { correct: answer === q.correctAnswer, correctAnswer: q.correctAnswer, explanation: q.explanation } : null;
}

export async function saveCheck(c: { userId: string; principleId: string; topicId: string; questionId: string; correct: boolean; daysSinceLearned: number }): Promise<void> {
  await rows(sql`
    INSERT INTO learning_checks (user_id, principle_id, topic_id, question_id, correct, days_since_learned)
    VALUES (${c.userId}, ${c.principleId}, ${c.topicId}, ${c.questionId}, ${c.correct}, ${c.daysSinceLearned})`);
}
