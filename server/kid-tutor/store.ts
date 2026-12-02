import { randomBytes } from "crypto";
import { sql } from "drizzle-orm";
import { KID_TUTOR_LIMITS, effortFor, type ClientTutorSession, type Grade, type Subject, type TutorMessage } from "@shared/kid-tutor";
import type { TutorPlan } from "./plan";
import type { TutorState } from "./turn";

// Loaded lazily so the pure helpers work without a database.
const getDb = async () => (await import("../db")).db;

/** Sessions are deleted this long after creation (no accounts, nothing kept). */
export const SESSION_TTL_DAYS = 30;

export interface StoredSession {
  id: string;
  subject: Subject;
  grade: Grade;
  plan: TutorPlan;
  state: TutorState;
  messages: TutorMessage[];
}

/** 128 random bits, URL-safe: the session's only access control. */
export const newSessionId = () => randomBytes(16).toString("base64url");

export function toClient(s: StoredSession): ClientTutorSession {
  return {
    id: s.id,
    subject: s.subject,
    grade: s.grade,
    title: s.plan.title,
    problem: s.plan.problem,
    skill: s.plan.skill,
    steps: s.plan.steps.length,
    stepsDone: Math.min(s.state.step, s.plan.steps.length),
    status: s.state.done ? "done" : "active",
    messages: s.messages,
    turnsLeft: Math.max(0, KID_TUTOR_LIMITS.turns - s.state.turns),
    ...(s.state.done && s.state.recap ? { recap: s.state.recap } : {}),
    ...(s.state.done ? { effort: effortFor(s.state.misses ?? 0) } : {}),
    mode: s.plan.mode ?? "tutor",
    moreOnSheet: s.plan.others?.length ?? 0,
  };
}

export async function createSession(s: Omit<StoredSession, "id">): Promise<string> {
  const id = newSessionId();
  const db = await getDb();
  await db.execute(sql`
    INSERT INTO kid_tutor_sessions (id, subject, grade, plan, state, messages)
    VALUES (${id}, ${s.subject}, ${s.grade}, ${JSON.stringify(s.plan)}::jsonb, ${JSON.stringify(s.state)}::jsonb, ${JSON.stringify(s.messages)}::jsonb)`);
  return id;
}

export async function getSession(id: string): Promise<StoredSession | null> {
  const db = await getDb();
  const r = await db.execute(sql`
    SELECT id, subject, grade, plan, state, messages FROM kid_tutor_sessions
    WHERE id = ${id} AND created_at > now() - make_interval(days => ${SESSION_TTL_DAYS})`);
  const row = r.rows[0] as Record<string, any> | undefined;
  if (!row) return null;
  return { id: row.id, subject: row.subject, grade: Number(row.grade) as Grade, plan: row.plan, state: row.state, messages: row.messages ?? [] };
}

/**
 * Save a turn only if nobody else saved one since we read (`turns` unchanged):
 * a double-tap must not interleave two replies. False when it lost the race.
 */
export async function saveTurn(id: string, expectedTurns: number, state: TutorState, messages: TutorMessage[]): Promise<boolean> {
  const db = await getDb();
  const r = await db.execute(sql`
    UPDATE kid_tutor_sessions SET state = ${JSON.stringify(state)}::jsonb, messages = ${JSON.stringify(messages)}::jsonb, updated_at = now()
    WHERE id = ${id} AND (state->>'turns')::int = ${expectedTurns}`);
  return (r.rowCount ?? 0) > 0;
}

export async function purgeExpiredSessions(): Promise<number> {
  const db = await getDb();
  const r = await db.execute(sql`DELETE FROM kid_tutor_sessions WHERE created_at < now() - make_interval(days => ${SESSION_TTL_DAYS})`);
  return r.rowCount ?? 0;
}
