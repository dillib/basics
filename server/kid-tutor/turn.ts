import { generateJSON } from "../llm";
import { SYSTEM_INSTRUCTION_HEADER } from "../ai";
import { lint } from "../safety";
import type { Grade, Subject, TutorMessage } from "@shared/kid-tutor";
import { audienceFor, type TutorPlan } from "./plan";

/**
 * One tutor reply. The teaching rules come from what tutoring research
 * keeps finding works (Bloom's 2-sigma one-on-one studies; VanLehn's review
 * showing step-by-step tutoring is what makes the difference; expert-tutor
 * studies by Lepper and Chi): work step by step, ask instead of tell, let the
 * child try and make mistakes before helping, hints that get more specific
 * only as needed, ask the child to explain their thinking, praise effort and
 * strategy rather than "smartness", and keep the child doing the work.
 */

export interface TutorState {
  /** Index of the step being worked on (== steps.length when all done). */
  step: number;
  /** Tries on this step that weren't right: drives the hint ladder. */
  struggle: number;
  /** Misses over the whole problem (how it went, for the next one). Absent on older sessions. */
  misses?: number;
  turns: number;
  done: boolean;
  recap?: string;
}

export const newState = (): TutorState => ({ step: 0, struggle: 0, misses: 0, turns: 0, done: false });

export type StepResult = "correct" | "partly" | "incorrect" | "stuck" | "off_topic";

export interface TurnOutput {
  say: string;
  result: StepResult;
  /** The current step is complete. */
  advance: boolean;
  /** Steps (1-based) the child has now correctly completed overall, e.g. by jumping ahead; 0 = no change. */
  reached: number;
  recap: string;
}

const SCHEMA = {
  name: "tutor_turn",
  schema: {
    type: "object",
    properties: {
      result: { type: "string", enum: ["correct", "partly", "incorrect", "stuck", "off_topic"] },
      advance: { type: "boolean" },
      reached: { type: "integer" },
      say: { type: "string" },
      recap: { type: "string" },
    },
    required: ["result", "advance", "reached", "say", "recap"],
    additionalProperties: false,
  },
};

const HINT_LADDER = [
  "They haven't struggled on this step yet: don't hint. Ask a question that gets them thinking (what do they know, what is it asking).",
  "One miss: point them to the idea or the part of the problem that matters, as a question.",
  "Two misses: break the step into a smaller, easier question, or use a quick similar example with smaller numbers or simpler words.",
  "Three or more misses: show THIS step worked out (bottom-out hint), clearly and briefly, then hand the next bit back with a question so they still do work. Never the final answer unless this IS the last step.",
];

const SUBJECT_TURN_RULES: Record<Subject, string> = {
  math: "Check the child's numbers against the plan; a different but valid method is fine if the result is right. If wrong, find WHICH misconception (see the list) and ask a question that lets them see it themselves.",
  reading: "Answers must be supported by the passage: ask \"where does it say that?\" when they guess. If a message looks like a read-aloud transcript (speech-to-text), compare it with the expected sentence and gently point out at most one missed or swapped word; speech-to-text makes its own mistakes, so never scold over one word.",
  science: "For calculations, check numbers and units against the plan like math. For concepts, accept correct ideas in the student's own words; if a misconception shows up, ask a question (or suggest a quick thought experiment) that lets them test it.",
  social_studies: "Accept correct answers in the student's own words. Ask for the evidence (\"what in the text or what fact makes you say that?\"). For opinion questions, never push your view: help them back up THEIR view with evidence.",
  writing: "The child does ALL the writing. You may offer a sentence starter (3-5 words) or a choice between two ideas, never a full sentence of theirs. Respond to what they wrote first (name something specific that works), then ONE thing to improve. Don't fix spelling silently; at most, point to one word to check.",
};

/** The child's text and the transcript, compact, for the prompt. */
function transcript(messages: TutorMessage[]): string {
  return messages.slice(-12).map((m) => `${m.role === "tutor" ? "TUTOR" : "CHILD"}: ${m.text}`).join("\n");
}

export function buildPrompt(subject: Subject, grade: Grade, plan: TutorPlan, state: TutorState, history: TutorMessage[], message: string, extra = ""): string {
  const step = plan.steps[Math.min(state.step, plan.steps.length - 1)];
  const isLast = state.step >= plan.steps.length - 1;
  return `Child: ${audienceFor(grade)}

PRIVATE PLAN (never read this out; never reveal answers from it):
Problem shown to the child: ${plan.problem}
Skill: ${plan.skill}
Steps:
${plan.steps.map((s, i) => `${i + 1}. ${s.goal} -> expect: ${s.expect}${i === state.step ? "   <== CURRENT STEP" : i < state.step ? "   (done)" : ""}`).join("\n")}
${plan.answer ? `Final answer: ${plan.answer}` : "No single answer (writing)."}
Likely mistakes: ${plan.misconceptions.join("; ") || "none listed"}

CURRENT STEP: ${state.step + 1} of ${plan.steps.length}: ${step.goal}${isLast ? " (the LAST step)" : ""}
Misses on this step so far: ${state.struggle}. ${HINT_LADDER[Math.min(state.struggle, 3)]}${grade <= 2 && state.struggle >= 2 ? ' This is a young child: offer two choices to pick from (e.g. "Is it the dog or the ball?"), or show them exactly where to look, instead of another open question.' : ""}

Conversation so far:
${transcript(history)}
CHILD (new message): ${message}

How to teach:
- Judge the new message against the CURRENT STEP's expected result: "result" = correct / partly / incorrect / stuck ("I don't know", "help", gives up) / off_topic.
- "advance" = true only if the current step is now done (correct, or you just showed it worked out after 3+ misses and they followed it).
- Children skip ahead. If the message correctly does a LATER step, or gives the right final answer, count it: "reached" = the number of the last step they have now correctly done (e.g. the right final answer = ${plan.steps.length}), and don't make them go back to earlier steps. If they gave the right final answer, briefly ask how they got it only if you can't tell they understood; otherwise finish. "reached" = 0 if nothing past the current step.
- Never repeat your previous message or ask the same question the same way twice. If they aren't following, change approach: a smaller question, a simpler example, or a choice between two options.
- ${SUBJECT_TURN_RULES[subject]}
- If correct: say specifically what they did right (the strategy, not "you're so smart"), then ask the question that starts the next step. Sometimes, instead, ask "how did you work that out?" first.
- If not correct: never say "wrong" or "no". Stay warm and curious ("Let's check that together"). Follow the hint rule above.
- If off_topic: one kind sentence, then bring them back to the step with a question.
- If they sound upset or frustrated: acknowledge it in a few words, remind them mistakes help us learn, offer a smaller step. If they say they are hurt, unsafe or being hurt, tell them kindly to tell a parent, teacher or another grown-up they trust right away, and say nothing else about it.
- Never ask for their name, age, school, where they live or any personal detail. If they share one, don't repeat it.
- Never give the final answer before they reach it themselves. Never do the whole problem for them.
- "say": ${grade <= 2 ? "1-2 very short sentences" : "at most 3 short sentences (count them; cut praise and recaps first)"}, plain text, no markdown, no emoji, exactly ONE question at the end (unless finished).
- If the child has now finished (advance on the LAST step, or "reached" = ${plan.steps.length}): "say" celebrates what they did specifically and asks no question. "recap" = 2-3 sentences FOR A PARENT: what the child practised, where they needed help (if anywhere), and one thing to practise next. Otherwise "recap" = "".${extra ? `\n\n${extra}` : ""}`;
}

/** Numbers in a string ("1,200" -> "1200"; "3.5"; "1/2"). */
export function numbersIn(text: string): string[] {
  return Array.from(text.replace(/(\d),(\d{3})/g, "$1$2").matchAll(/\d+(?:[./]\d+)?/g), (m) => m[0]);
}

/**
 * Would this reply hand the child an answer they haven't reached? Math only:
 * numbers from the final answer or the current step's expected result that
 * appear in the reply, but not in the problem itself or anything the child
 * has said. Allowed after 3+ misses (a worked step is good teaching then).
 */
export function leaksAnswer(say: string, plan: TutorPlan, state: TutorState, childSaid: string[]): boolean {
  if (state.struggle >= 3) return false;
  const step = plan.steps[Math.min(state.step, plan.steps.length - 1)];
  const secret = new Set([...numbersIn(plan.answer), ...numbersIn(step?.expect ?? "")]);
  for (const n of numbersIn(plan.problem)) secret.delete(n);
  for (const t of childSaid) for (const n of numbersIn(t)) secret.delete(n);
  if (!secret.size) return false;
  const said = new Set(numbersIn(say));
  return Array.from(secret).some((n) => said.has(n));
}

function parseTurn(v: unknown): TurnOutput | null {
  const r = v as Record<string, unknown> | null;
  const results: StepResult[] = ["correct", "partly", "incorrect", "stuck", "off_topic"];
  if (!r || typeof r.say !== "string" || !r.say.trim()) return null;
  return {
    say: r.say.trim().slice(0, 700),
    result: results.includes(r.result as StepResult) ? (r.result as StepResult) : "partly",
    advance: r.advance === true,
    reached: typeof r.reached === "number" && Number.isFinite(r.reached) ? Math.max(0, Math.floor(r.reached)) : 0,
    recap: typeof r.recap === "string" ? r.recap.trim().slice(0, 800) : "",
  };
}

/** This reply completes the whole problem. */
const finishes = (out: TurnOutput, plan: TutorPlan, state: TutorState) =>
  Math.max(state.step + (out.advance ? 1 : 0), Math.min(out.reached, plan.steps.length)) >= plan.steps.length;

const FALLBACK = "Hmm, I lost my place for a second. Can you tell me what you tried for this step?";

export async function tutorTurn(subject: Subject, grade: Grade, plan: TutorPlan, state: TutorState, history: TutorMessage[], message: string): Promise<TurnOutput> {
  const childSaid = [...history.filter((m) => m.role === "child").map((m) => m.text), message];
  const call = (extra?: string) => generateJSON("kid_tutor_turn", {
    system: `${SYSTEM_INSTRUCTION_HEADER}\nYou are a patient, encouraging one-on-one tutor for a child. You lead with questions; the child does the thinking.`,
    prompt: buildPrompt(subject, grade, plan, state, history, message, extra),
    schema: SCHEMA,
    strictSafety: true,
    maxTokens: 600,
    temperature: 0.5,
    timeoutMs: 20_000,
  }, parseTurn);

  let out = (await call())?.data ?? null;
  // Any subject with a definite answer: the number guard (a no-op when the answer has no numbers).
  if (out && subject !== "writing" && !finishes(out, plan, state) && leaksAnswer(out.say, plan, state, childSaid)) {
    out = (await call("IMPORTANT: your last draft gave away the answer. Rewrite it so the child works it out: ask a guiding question instead."))?.data ?? null;
    if (out && leaksAnswer(out.say, plan, state, childSaid)) out = { ...out, say: "Let's take it one small step at a time. What do you think we should do first here?", advance: false, reached: 0 };
  }
  if (!out) return { say: FALLBACK, result: "stuck", advance: false, reached: 0, recap: "" };

  const found = lint(`${out.say} ${out.recap}`);
  if (found.explicit.length || found.profanity.length) return { say: FALLBACK, result: "stuck", advance: false, reached: 0, recap: "" };
  return out;
}

/** Moves the state on after a reply. Pure; exported for tests. */
export function nextState(state: TutorState, plan: TutorPlan, out: TurnOutput): TutorState {
  const s = { ...state, turns: state.turns + 1 };
  // A correct jump ahead counts; a step is never undone.
  const step = Math.max(state.step + (out.advance ? 1 : 0), Math.min(out.reached, plan.steps.length));
  if (step > state.step) {
    s.step = step;
    s.struggle = 0;
    if (s.step >= plan.steps.length) {
      s.done = true;
      s.recap = out.recap || `Worked through "${plan.title}" (${plan.skill}).`;
    }
  } else if (out.result !== "correct" && out.result !== "off_topic") {
    s.struggle = state.struggle + 1;
    s.misses = (state.misses ?? 0) + 1;
  }
  return s;
}
