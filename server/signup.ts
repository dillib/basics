import { sql, type SQL } from "drizzle-orm";
import { CREATURE_STEPS, type CreatureStep } from "@shared/worksheets-data/grow";

/**
 * From visitor to account: the few steps worth counting, and keeping a quiz
 * score taken just before signing in.
 *
 * Counts are daily totals only: no visitor ids, no IP addresses, no pages.
 * New accounts come from users.created_at, so they are never counted twice.
 */

export const SIGNUP_STEPS = ["quiz_finished", "signin_quiz", "signin_other", "signin_cancelled", "score_saved"] as const;
export type SignupStep = (typeof SIGNUP_STEPS)[number];
export type SignupSummary = Record<SignupStep | "accounts", number>;

/** A quiz can be claimed for this long after it was finished. */
export const CLAIM_HOURS = 24;

const rows = async <T>(q: SQL): Promise<T[]> => (await (await import("./db")).db.execute(q)).rows as T[];

export const signinStep = (from: unknown): SignupStep => (from === "quiz" ? "signin_quiz" : "signin_other");

/** Count one step (a SignupStep, a CreatureStep or a visit, server/visits.ts). Counting is a bonus: it must never stop a sign-in or a quiz. */
export async function countStep(step: string, now = new Date()): Promise<void> {
  try {
    await rows(sql`
      INSERT INTO signup_steps_daily (day, step, count) VALUES (${now.toISOString().slice(0, 10)}, ${step}, 1)
      ON CONFLICT (day, step) DO UPDATE SET count = signup_steps_daily.count + 1`);
  } catch (err) {
    console.warn("[Signup] step not counted:", (err as Error)?.message);
  }
}

const sinceDay = (days: number, now: Date) => new Date(now.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);

/** Worksheet creatures caught and grown (shared/worksheets-data/grow.ts), in the same daily totals. */
export async function creatureSummary(days: number, now = new Date()): Promise<Record<CreatureStep, number>> {
  const steps = await rows<{ step: string; n: number }>(sql`SELECT step, SUM(count)::int AS n FROM signup_steps_daily WHERE day >= ${sinceDay(days, now)} GROUP BY step`);
  return Object.fromEntries(CREATURE_STEPS.map((s) => [s, steps.find((x) => x.step === s)?.n ?? 0])) as Record<CreatureStep, number>;
}

export async function signupSummary(days: number, now = new Date()): Promise<SignupSummary> {
  const since = sinceDay(days, now);
  const [steps, [accounts]] = await Promise.all([
    rows<{ step: string; n: number }>(sql`SELECT step, SUM(count)::int AS n FROM signup_steps_daily WHERE day >= ${since} GROUP BY step`),
    rows<{ n: number }>(sql`SELECT COUNT(*)::int AS n FROM users WHERE created_at >= ${since}::date`),
  ]);
  const found = Object.fromEntries(steps.map((s) => [s.step, s.n]));
  return {
    ...(Object.fromEntries(SIGNUP_STEPS.map((s) => [s, found[s] ?? 0])) as Record<SignupStep, number>),
    accounts: accounts?.n ?? 0,
  };
}

/**
 * Give a finished, signed-out quiz to the learner who just signed in. Only an
 * unowned quiz finished in the last day can be claimed, and only once. The
 * quiz id is random and known only to the browser that took it.
 */
export async function claimQuiz(quizId: string, userId: string): Promise<{ topicId: string; score: number } | null> {
  const [quiz] = await rows<{ topicId: string; score: number | null }>(sql`
    UPDATE quizzes SET user_id = ${userId}
    WHERE id = ${quizId} AND user_id IS NULL
      AND completed_at > ${new Date(Date.now() - CLAIM_HOURS * 3_600_000).toISOString()}::timestamp
    RETURNING topic_id AS "topicId", score`);
  return quiz ? { topicId: quiz.topicId, score: quiz.score ?? 0 } : null;
}
