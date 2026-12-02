import { generateJSON } from "../llm";
import { SYSTEM_INSTRUCTION_HEADER } from "../ai";
import { lint } from "../safety";
import { SUBJECT_LABELS, gradeName, type Difficulty, type Grade, type Interest, type PastProblem, type Subject, type TutorMode } from "@shared/kid-tutor";

/**
 * The tutor's private plan for one problem: the problem solved and split into
 * small steps, each with what a correct step looks like. The tutor is graded
 * against this instead of solving on the fly mid-chat, which is where model
 * tutors make arithmetic mistakes. Never sent to the browser.
 */
export interface PlanStep {
  /** What the child works out in this step, as a sub-goal. */
  goal: string;
  /** What a correct result for this step looks like. */
  expect: string;
}

export interface TutorPlan {
  title: string;
  /** What the child sees pinned at the top: the problem, passage or prompt. */
  problem: string;
  skill: string;
  steps: PlanStep[];
  /** The final answer (math, reading questions). Empty for writing. */
  answer: string;
  /** Likely wrong turns for this problem, so the tutor can spot them. */
  misconceptions: string[];
  /** The tutor's first message. */
  opening: string;
  /** The other problems on the same homework, verbatim, to do next. */
  others: string[];
  mode?: TutorMode;
}

export interface PlanInput {
  subject: Subject;
  grade: Grade;
  /** What the child typed; empty = "pick something for me". */
  text: string;
  /** One photo of their homework (data URL), optional. */
  image?: string;
  /** Practise this skill again with a new problem. */
  skill?: string;
  /** With `skill`: pitch relative to the last problem. */
  difficulty?: Difficulty;
  /** What the child likes: set word problems and passages around one. */
  interests?: Interest[];
  /** Their recent problems in this subject (from their device), newest first. */
  history?: PastProblem[];
}

const EFFORT_WORDS = { easy: "got it easily", just_right: "needed a few hints", hard: "found it hard" } as const;

/** The tutor-who-remembers part of the prompt. Exported for tests. */
export function memoryNotes(input: Pick<PlanInput, "interests" | "history" | "difficulty" | "skill">): string {
  const notes: string[] = [];
  if (input.interests?.length) notes.push(`The child likes ${input.interests.join(", ")}. If you write the problem or passage yourself, set it around one of these (vary which). Don't say that you know this.`);
  if (input.history?.length) {
    notes.push(`You have tutored this child before. Their recent problems, newest first: ${input.history.map((h) => `"${h.skill}" (${EFFORT_WORDS[h.effort]})`).join("; ")}. In the opening you may greet them like a tutor who remembers ("Welcome back!", or one short mention of last time): one sentence at most.`);
  }
  if (input.skill && input.difficulty) {
    notes.push({
      easier: "They found the last one hard: make this one a bit EASIER (smaller numbers, fewer steps, simpler words) so they can succeed, then build up.",
      same: "Keep the difficulty about the same as the last one.",
      harder: "They got the last one easily: make this one a bit HARDER (bigger numbers, one more step, or a twist).",
    }[input.difficulty]);
  }
  return notes.length ? `\n${notes.join("\n")}\n` : "";
}

const SCHEMA = {
  name: "tutor_plan",
  schema: {
    type: "object",
    properties: {
      usable: { type: "boolean" },
      title: { type: "string" },
      problem: { type: "string" },
      skill: { type: "string" },
      steps: {
        type: "array",
        items: { type: "object", properties: { goal: { type: "string" }, expect: { type: "string" } }, required: ["goal", "expect"], additionalProperties: false },
      },
      answer: { type: "string" },
      misconceptions: { type: "array", items: { type: "string" } },
      opening: { type: "string" },
      others: { type: "array", items: { type: "string" } },
    },
    required: ["usable", "title", "problem", "skill", "steps", "answer", "misconceptions", "opening", "others"],
    additionalProperties: false,
  },
};

export function audienceFor(grade: Grade): string {
  if (grade <= 2) return `${gradeName(grade)} (about age ${grade + 5}): very short sentences, words a young child can read or hear, one idea at a time.`;
  if (grade <= 5) return `${gradeName(grade)} (about age ${grade + 5}): short, simple sentences and everyday examples.`;
  if (grade <= 8) return `${gradeName(grade)} (about age ${grade + 5}): clear and friendly, proper terms explained simply.`;
  return `${gradeName(grade)} (about age ${grade + 5}): a high-school student. Clear and direct, correct terminology, no talking down.`;
}

const SUBJECT_RULES: Record<Subject, string> = {
  math: `MATH. Solve the problem completely and carefully first, then split it into 2-5 small steps a child can do one at a time (e.g. "decide: add or take away?" -> expect "take away, because he gives some away"; "subtract the ones: 2 - 7 needs regrouping" -> expect "12 - 7 = 5"). Every step must need real thinking: NEVER a step that only asks the child to repeat a number or fact printed in the problem. "answer" is the final answer, short (a number with its unit, or an expression). Pick the FIRST problem only (see "others").`,
  reading: `READING. If the child gave a passage or book page, use it (trim to the part that fits on a screen). Otherwise write a short, original passage right for this grade (K-1: 3-5 decodable sentences; 2-3: 60-120 words; 4-8: 120-220 words), on something kids enjoy. "problem" is the passage itself. Steps: 3-4 questions about it, moving from finding a detail, to vocabulary in context, to an inference or the main idea ("expect" = what a good answer says, with where the text shows it). For K-2, include one step where the child reads a sentence aloud ("expect" = the exact sentence). "answer" = the answer to the last question.`,
  science: `SCIENCE. For a calculation, solve it fully first and split it like a math problem (formula -> substitute -> solve -> units). For a concept question ("why does ice float?", "label the parts of a cell"), steps build the reasoning from what the student already knows to the answer, each a small question with what a good answer says ("expect"). Every step needs real thinking, never copying a fact from the question. "answer" = the correct final answer, short. Pick the FIRST question only (see "others").`,
  social_studies: `SOCIAL STUDIES (history, geography, civics, economics). Steps build the answer the way a historian or geographer reasons: what the question asks, the relevant facts (from the student's text or well-established knowledge), cause and effect or comparison, then the answer in the student's own words. "expect" = what a good answer includes. Stick to well-established facts; for opinion questions, steps help the student form and support their OWN view with evidence, never a view of yours. "answer" = what a strong answer covers, short. Pick the FIRST question only (see "others").`,
  writing: `WRITING. "problem" is the writing prompt (the child's assignment, or a fun one right for this grade). Steps follow plan -> draft -> revise: list ideas, write an opening sentence, add 1-3 details or reasons (fewer for younger grades), write an ending, then improve one thing (a stronger word, a missing detail, a capital or full stop). "expect" says what a good attempt includes; the child does ALL the writing. "answer" = "".`,
};

export async function makePlan(input: PlanInput): Promise<TutorPlan | null> {
  const m = input.image ? /^data:([^;]+);base64,(.+)$/.exec(input.image) : null;
  const ask = input.text.trim()
    ? `The child says they are working on:\n"""${input.text.trim()}"""${m ? "\n(Their homework photo is attached.)" : ""}`
    : m
      ? "The child sent a photo of their homework (attached). Use the first problem on it."
      : input.skill
        ? `The child wants another one like the last: a NEW problem practising "${input.skill}".`
        : input.history?.some((h) => h.effort === "hard")
          ? `The child wants you to pick something. Bring back a skill they found hard recently ("${input.history.find((h) => h.effort === "hard")!.skill}") with a fresh, slightly easier problem: practising it again is how it sticks.`
          : `The child wants you to pick something to practise. Choose a problem right in the middle of what this grade learns${input.history?.length ? ", building on what they have done (not the same skill again)" : ""}.`;

  const result = await generateJSON("kid_tutor_plan", {
    system: `${SYSTEM_INSTRUCTION_HEADER}\nYou are an expert K-12 tutor preparing to work one-on-one with a student.`,
    prompt: `Child: ${audienceFor(input.grade)}

${SUBJECT_RULES[input.subject]}
${memoryNotes(input)}
${ask}

Return:
- "usable": false only if there is nothing here a ${SUBJECT_LABELS[input.subject]} tutor can help with (then fill the other fields with empty values).
- "title": 2-6 words naming the problem.
- "problem": what the child sees on screen, written for this grade. Plain text, no markdown.
- "skill": the skill in 2-6 words (e.g. "two-digit subtraction with regrouping").
- "steps", "answer": as above. Be certain every expected result is correct.
- "misconceptions": 2-3 likely mistakes on this exact problem.
- "opening": the tutor's first message, 1-3 short sentences. Warm, no gushing. Do NOT explain how to solve it. End with one easy question that gets the child started on step 1 (or, if the problem is the child's own, ask what they think it's asking).
- "others": if the child's homework (text or photo) has MORE problems or questions after the first, each remaining one, copied fully and exactly (including any numbers, options or text it needs), in order, at most 10. Otherwise [].
Never ask for or include the child's name or any personal details.`,
    schema: SCHEMA,
    images: m ? [{ mimeType: m[1], data: m[2] }] : undefined,
    thinking: input.subject === "math" || !!m,
    strictSafety: true,
    maxTokens: 4000,
    temperature: 0.4,
    timeoutMs: 45_000,
  }, parsePlan);
  if (!result) return null;

  const found = lint(JSON.stringify(result.data));
  if (found.explicit.length || found.profanity.length) return null;
  return result.data;
}

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Accepts the model's plan or null (unusable / malformed). Exported for tests. */
export function parsePlan(v: unknown): TutorPlan | null {
  const r = v as Record<string, unknown> | null;
  if (!r || r.usable === false) return null;
  const steps = (Array.isArray(r.steps) ? r.steps : [])
    .map((x) => ({ goal: s((x as PlanStep)?.goal, 300), expect: s((x as PlanStep)?.expect, 400) }))
    .filter((x) => x.goal && x.expect)
    .slice(0, 6);
  const plan: TutorPlan = {
    title: s(r.title, 80),
    problem: s(r.problem, 2500),
    skill: s(r.skill, 80),
    steps,
    answer: s(r.answer, 200),
    misconceptions: (Array.isArray(r.misconceptions) ? r.misconceptions : []).map((x) => s(x, 200)).filter(Boolean).slice(0, 4),
    opening: s(r.opening, 600),
    others: (Array.isArray(r.others) ? r.others : []).map((x) => s(x, 1500)).filter(Boolean).slice(0, 10),
  };
  if (!plan.title || !plan.problem || !plan.opening || !steps.length) return null;
  return plan;
}
