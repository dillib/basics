import { sql } from "drizzle-orm";
import { generateJSON } from "./llm";
import { LEVEL_GUIDANCE, SYSTEM_INSTRUCTION_HEADER } from "./ai";
import { checkAccuracy, lint } from "./safety";
import { spendLevel } from "./ai-spend";
import { storage } from "./storage";
import { isLevel, type Level } from "@shared/levels";
import type { DeepDive } from "@shared/deep-dive";

/**
 * "Go deeper" on one principle: the mechanism in precise terms, a worked
 * example, where it breaks down, common misconceptions, and what to learn
 * next. Readers who want more than the lesson get it without leaving it.
 *
 * Written once per principle and shared by every reader (cached in
 * principle_deep_dives), so spend is bounded by the number of principles.
 * Fact-checked like a lesson (checkAccuracy, a different model than the
 * writer); one with a major issue is not stored or shown.
 */

const getDb = async () => (await import("./db")).db;

const SCHEMA = {
  name: "deep_dive",
  schema: {
    type: "object",
    properties: {
      mechanism: { type: "string" },
      example: { type: "string" },
      limits: { type: "string" },
      misconceptions: {
        type: "array",
        items: { type: "object", properties: { myth: { type: "string" }, truth: { type: "string" } }, required: ["myth", "truth"], additionalProperties: false },
      },
      further: { type: "array", items: { type: "string" } },
    },
    required: ["mechanism", "example", "limits", "misconceptions", "further"],
    additionalProperties: false,
  },
};

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Accepts the model's deep dive or null. Exported for tests. */
export function parseDeepDive(v: unknown): DeepDive | null {
  const r = v as Record<string, unknown> | null;
  if (!r) return null;
  const d: DeepDive = {
    mechanism: s(r.mechanism, 2500),
    example: s(r.example, 2000),
    limits: s(r.limits, 1500),
    misconceptions: (Array.isArray(r.misconceptions) ? r.misconceptions : [])
      .map((m) => ({ myth: s((m as { myth?: unknown })?.myth, 300), truth: s((m as { truth?: unknown })?.truth, 500) }))
      .filter((m) => m.myth && m.truth)
      .slice(0, 3),
    further: (Array.isArray(r.further) ? r.further : []).map((f) => s(f, 70)).filter(Boolean).slice(0, 3),
  };
  return d.mechanism && d.example ? d : null;
}

const DEPTH: Record<Level, string> = {
  kid: "Go one level deeper than the lesson, still for a curious child: the 'but WHY?' behind it, in simple words. No formulas.",
  teen: "Go a level deeper than the lesson: the real mechanism with proper terms (each explained once), the kind of depth a strong high-school course or a good popular-science book gives. A simple formula is fine if it helps.",
  adult: "Go well beyond the lesson, to the depth of a good university intro course: the precise mechanism, correct technical terms, and the quantitative relationship where there is one (formulas written in plain text, e.g. F = m × a, with each symbol explained).",
};

export async function writeDeepDive(principleId: string): Promise<DeepDive | null> {
  const [principle] = await storage.getPrinciplesByIds([principleId]);
  if (!principle) return null;
  const topic = await storage.getTopic(principle.topicId);
  if (!topic) return null;
  const level: Level = isLevel(topic.level) ? topic.level : "adult";

  const result = await generateJSON("deep_dive", {
    system: `${SYSTEM_INSTRUCTION_HEADER}\nYou are an expert teacher writing the "Go deeper" section for one principle of a first-principles lesson.`,
    prompt: `${LEVEL_GUIDANCE[level]}
${DEPTH[level]}

Lesson: "${topic.title}"
Principle: "${principle.title}"
What the lesson already says:
${principle.explanation}
${principle.analogy ? `Analogy used: ${principle.analogy}` : ""}

Write only what the lesson does NOT already say. Plain text, no markdown or bullet characters. Readers skim on phones: every paragraph is 2-4 sentences, paragraphs are separated by a blank line (

), and you cut anything that isn't needed.
- "mechanism": how it really works underneath, step by step: 2-3 paragraphs, 120-200 words in all.
- "example": one concrete worked example with real numbers, names or steps, worked through (not a restatement of the analogy): 80-150 words, a paragraph per stage.
- "limits": where this principle stops being true or gets more complicated, and why: 1-2 paragraphs, under 100 words.
- "misconceptions": 2-3 things people commonly get wrong about it, each as {"myth", "truth"}; each truth 1-2 sentences.
- "further": 2-3 topics to learn next, each a short lesson title (e.g. "How Batteries Store Energy").
Be accurate above all: if you are not sure of a fact, leave it out.`,
    schema: SCHEMA,
    thinking: level !== "kid",
    strictSafety: level !== "adult",
    maxTokens: 4000,
    temperature: 0.4,
    timeoutMs: 60_000,
  }, parseDeepDive);
  if (!result) return null;
  const dive = result.data;

  const text = [dive.mechanism, dive.example, dive.limits, ...dive.misconceptions.flatMap((m) => [m.myth, m.truth]), ...dive.further].join("\n");
  const found = lint(text);
  if (found.explicit.length || found.profanity.length) return null;

  // Same independent accuracy check as the lesson publish gate.
  const check = await checkAccuracy({
    title: `${topic.title}: ${principle.title} (going deeper)`,
    level,
    description: topic.description,
    principles: [{ title: principle.title, explanation: [dive.mechanism, dive.example, dive.limits].join("\n\n"), keyTakeaways: dive.misconceptions.map((m) => m.truth) }],
  }).catch(() => null);
  if (check?.issues.some((i) => i.severity === "major")) {
    console.warn(`[DeepDive] ${principleId}: held, accuracy issues: ${check.issues.map((i) => i.claim).join(" | ").slice(0, 300)}`);
    return null;
  }
  return dive;
}

const inFlight = new Map<string, Promise<DeepDive | null>>();
const failed = new Map<string, number>();
const FAILURE_TTL_MS = 30 * 60_000;

export async function getStoredDeepDive(principleId: string): Promise<DeepDive | null> {
  const db = await getDb();
  const r = await db.execute(sql`SELECT content FROM principle_deep_dives WHERE principle_id = ${principleId}`);
  return ((r.rows[0] as { content?: DeepDive } | undefined)?.content) ?? null;
}

/** Cached, or written now (once at a time per principle). Null when unavailable. */
export async function getOrCreateDeepDive(principleId: string): Promise<DeepDive | null> {
  const stored = await getStoredDeepDive(principleId);
  if (stored) return stored;
  const failedAt = failed.get(principleId);
  if (failedAt && Date.now() - failedAt < FAILURE_TTL_MS) return null;
  const pending = inFlight.get(principleId);
  if (pending) return pending;
  // Runaway guard (server/ai-spend.ts): no new writing past the hard limit.
  if ((await spendLevel()) === "hard_limit") return null;

  const job = (async () => {
    try {
      const dive = await writeDeepDive(principleId);
      if (!dive) { failed.set(principleId, Date.now()); return null; }
      const db = await getDb();
      await db.execute(sql`
        INSERT INTO principle_deep_dives (principle_id, content) VALUES (${principleId}, ${JSON.stringify(dive)}::jsonb)
        ON CONFLICT (principle_id) DO UPDATE SET content = EXCLUDED.content, created_at = now()`);
      return dive;
    } catch (err) {
      console.warn(`[DeepDive] ${principleId} failed:`, (err as Error)?.message);
      failed.set(principleId, Date.now());
      return null;
    } finally {
      inFlight.delete(principleId);
    }
  })();
  inFlight.set(principleId, job);
  return job;
}
