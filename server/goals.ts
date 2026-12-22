import { sql, type SQL } from "drizzle-orm";
import { GOALS, weeklyTarget, type GoalId, type GoalsOverview, type Proposal } from "@shared/goals";
import { PROOF_DAYS } from "./learning";

/** Goal numbers and the agent's proposals (docs/GOALS.md). Totals only: no learner is ever named. */

const rows = async <T>(q: SQL): Promise<T[]> => (await (await import("./db")).db.execute(q)).rows as T[];

/** The Monday (UTC) that starts this week, YYYY-MM-DD. */
export function weekOf(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export async function measureGoals(): Promise<Record<GoalId, number>> {
  const [r] = await rows<Record<GoalId, number>>(sql`
    WITH activity AS (
      SELECT user_id, created_at AS at FROM quizzes WHERE user_id IS NOT NULL
      UNION ALL SELECT user_id, created_at FROM learning_checks
      UNION ALL SELECT user_id, last_reviewed_at FROM principle_mastery WHERE last_reviewed_at IS NOT NULL
      UNION ALL SELECT user_id, created_at FROM review_schedule
      UNION ALL SELECT s.user_id, m.created_at FROM tutor_messages m JOIN tutor_sessions s ON s.id = m.session_id WHERE m.role = 'user'
    )
    SELECT
      (SELECT COUNT(DISTINCT user_id)::int FROM learning_checks
        WHERE correct AND days_since_learned >= ${PROOF_DAYS} AND created_at > now() - interval '7 days') AS proven,
      (SELECT COUNT(*)::int FROM (
        SELECT user_id FROM activity GROUP BY user_id
        HAVING MAX(at) > now() - interval '7 days' AND MIN(at) <= now() - interval '7 days') back) AS returning,
      (SELECT COALESCE(SUM(views), 0)::int FROM topic_daily_sources
        WHERE source IN ('search', 'ai') AND day >= to_char(now() - interval '7 days', 'YYYY-MM-DD')
          AND day < to_char(now(), 'YYYY-MM-DD')) AS found,
      (SELECT COUNT(DISTINCT t.id)::int FROM topics t
        JOIN topic_feedback f ON f.topic_id = t.id AND f.content_version = COALESCE(t.content_version, 1)
        WHERE t.is_public AND f.vote = -1 AND (f.reasons ? 'inaccurate' OR f.reasons ? 'outdated')) AS trusted`);
  return r;
}

export async function saveSnapshot(week: string, values: Record<GoalId, number>): Promise<void> {
  for (const g of GOALS) {
    await rows(sql`INSERT INTO goal_snapshots (week, goal, value) VALUES (${week}, ${g.id}, ${values[g.id]}) ON CONFLICT (week, goal) DO NOTHING`);
  }
}

export async function goalHistory(): Promise<{ week: string; goal: GoalId; value: number }[]> {
  return rows(sql`SELECT to_char(week, 'YYYY-MM-DD') AS week, goal, value FROM goal_snapshots WHERE week > now() - interval '12 weeks' ORDER BY week`);
}

export interface WeakLesson { topicId: string; title: string; slug: string; level: string | null; correct: number; total: number; weakest: { title: string; correct: number; total: number }[] }

/**
 * Public lessons whose readers answer worst: at least `minAnswers` answers on
 * the current version and under 60% right. Skips lessons with a proposal
 * waiting or decided in the last 30 days.
 */
export async function weakLessons(minAnswers = 10, limit = 5): Promise<WeakLesson[]> {
  return rows<WeakLesson>(sql`
    WITH per_idea AS (
      SELECT t.id AS topic_id, p.title, COUNT(*) FILTER (WHERE q.is_correct)::int AS correct, COUNT(*)::int AS total
      FROM questions q
      JOIN quizzes z ON z.id = q.quiz_id JOIN principles p ON p.id = q.principle_id JOIN topics t ON t.id = z.topic_id
      WHERE q.is_correct IS NOT NULL AND t.is_public
        AND z.created_at > COALESCE((SELECT MAX(v.created_at) FROM topic_versions v WHERE v.topic_id = t.id), 'epoch'::timestamp)
        AND NOT EXISTS (SELECT 1 FROM agent_proposals a WHERE a.topic_id = t.id
          AND (a.status IN ('pending', 'approved') OR a.created_at > now() - interval '30 days'))
      GROUP BY t.id, p.id, p.title
    )
    SELECT t.id AS "topicId", t.title, t.slug, t.level, SUM(i.correct)::int AS correct, SUM(i.total)::int AS total,
      json_agg(json_build_object('title', i.title, 'correct', i.correct, 'total', i.total) ORDER BY i.correct::float / i.total) AS weakest
    FROM per_idea i JOIN topics t ON t.id = i.topic_id
    GROUP BY t.id
    HAVING SUM(i.total) >= ${minAnswers} AND SUM(i.correct) < 0.6 * SUM(i.total)
    ORDER BY SUM(i.correct)::float / SUM(i.total) LIMIT ${limit}`);
}

export type NewProposal = Pick<Proposal, "goal" | "kind" | "topicId" | "title" | "why" | "notes" | "evidence">;

export async function addProposal(p: NewProposal): Promise<void> {
  await rows(sql`INSERT INTO agent_proposals (goal, kind, topic_id, title, why, notes, evidence)
    VALUES (${p.goal}, ${p.kind}, ${p.topicId}, ${p.title}, ${p.why}, ${p.notes}, ${JSON.stringify(p.evidence)}::jsonb)`);
}

const PROPOSAL = sql`
  SELECT a.id, a.goal, a.kind, a.topic_id AS "topicId", t.title AS "topicTitle", t.slug, a.title, a.why, a.notes, a.evidence,
    a.status, a.result, a.created_at AS "createdAt", a.finished_at AS "finishedAt",
    CASE WHEN a.status = 'done' AND a.kind = 'improve_lesson' THEN (
      SELECT json_build_object('correct', COUNT(*) FILTER (WHERE q.is_correct), 'total', COUNT(*))
      FROM questions q JOIN quizzes z ON z.id = q.quiz_id
      WHERE z.topic_id = a.topic_id AND q.is_correct IS NOT NULL AND z.created_at > a.finished_at) END AS after
  FROM agent_proposals a LEFT JOIN topics t ON t.id = a.topic_id`;

export const listProposals = () =>
  rows<Proposal>(sql`${PROPOSAL} WHERE a.status IN ('pending', 'approved') OR a.created_at > now() - interval '60 days' ORDER BY (a.status = 'pending') DESC, a.created_at DESC LIMIT 50`);

export const approvedWork = (limit: number) =>
  rows<Proposal>(sql`${PROPOSAL} WHERE a.status = 'approved' AND a.kind = 'improve_lesson' ORDER BY a.decided_at LIMIT ${limit}`);

/** The owner's decision. False when it was already decided. */
export async function decideProposal(id: string, decision: "approve" | "dismiss" | "done"): Promise<boolean> {
  const r = decision === "done"
    ? await rows(sql`UPDATE agent_proposals SET status = 'done', finished_at = now() WHERE id = ${id} AND status = 'approved' AND kind = 'idea' RETURNING id`)
    : await rows(sql`UPDATE agent_proposals SET status = ${decision === "approve" ? "approved" : "dismissed"}, decided_at = now() WHERE id = ${id} AND status = 'pending' RETURNING id`);
  return r.length > 0;
}

export async function finishProposal(id: string, status: "done" | "failed", result: string): Promise<void> {
  await rows(sql`UPDATE agent_proposals SET status = ${status}, result = ${result.slice(0, 1000)}, finished_at = now() WHERE id = ${id}`);
}

export async function goalsOverview(): Promise<GoalsOverview> {
  const [values, history, proposals] = await Promise.all([measureGoals(), goalHistory(), listProposals()]);
  const week = weekOf();
  return {
    goals: GOALS.map((g) => {
      const mine = history.filter((h) => h.goal === g.id).map(({ week: w, value }) => ({ week: w, value }));
      const last = mine.filter((h) => h.week <= week).at(-1)?.value ?? null;
      return { ...g, value: values[g.id], target: weeklyTarget(g, last), history: mine };
    }),
    proposals,
  };
}
