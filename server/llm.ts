import { GoogleGenAI, type HarmCategory, type HarmBlockThreshold } from "@google/genai";
import { recordSpend } from "./ai-spend";

/**
 * The provider-neutral AI layer for short structured (JSON) jobs. Callers name
 * a TASK, never a company; ROUTES says which providers answer each task, in
 * order, and each provider is one small adapter (CALL) with an availability
 * check. Adding, swapping or dropping a provider is a change here only:
 * nothing outside this file knows which company answered (it gets the
 * provider name back for logs and the spend table).
 *
 * Today every task runs on Gemini Flash. Inception's Mercury used to go first
 * on the fast tasks; Inception shuts its API down on Dec 28, 2026, so it was
 * removed. Long-form lesson writing still lives in server/ai.ts. Every call
 * records its token usage and cost (server/ai-spend.ts).
 */

export type Provider = "gemini";
export type LlmTask =
  | "clarify" | "quick_preview" | "source_check"
  | "test_prep_parse" | "test_prep_group" | "test_prep_prepare" | "test_prep_verify" | "test_prep_grade"
  | "kid_tutor_plan" | "kid_tutor_turn"
  | "deep_dive" | "lesson_answer" | "lesson_faq" | "photo_queries" | "photo_check";

// Search: follow-up options and the instant preview (server/ai.ts, fastAI.ts).
// Publish gate: the accuracy check (server/safety.ts). Test prep, kid tutor,
// "Go deeper", reader Q&A and photo references: see each task's caller.
// Give a task a second provider here to add a fallback.
const ROUTES: Record<LlmTask, Provider[]> = {
  clarify: ["gemini"],
  quick_preview: ["gemini"],
  source_check: ["gemini"],
  test_prep_parse: ["gemini"],
  test_prep_prepare: ["gemini"],
  test_prep_group: ["gemini"],
  test_prep_verify: ["gemini"],
  test_prep_grade: ["gemini"],
  kid_tutor_plan: ["gemini"],
  kid_tutor_turn: ["gemini"],
  deep_dive: ["gemini"],
  lesson_answer: ["gemini"],
  lesson_faq: ["gemini"],
  photo_queries: ["gemini"],
  photo_check: ["gemini"],
};

const GEMINI_MODEL = "gemini-2.5-flash";

/** List prices, USD per 1M tokens. Unknown models are priced as Gemini Flash. */
export const PRICES: Record<string, { input: number; output: number }> = {
  [GEMINI_MODEL]: { input: 0.3, output: 2.5 },
};
export const costOf = (model: string, input: number, output: number) => {
  const p = PRICES[model] ?? PRICES[GEMINI_MODEL];
  return (input * p.input + output * p.output) / 1_000_000;
};

export interface JsonSchema {
  name: string;
  /** JSON Schema for the object (strict: all properties required, no extras). */
  schema: Record<string, unknown>;
}

interface Request {
  system: string;
  prompt: string;
  schema: JsonSchema;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  /** Images sent with the prompt (base64, no data-URL prefix). */
  images?: { mimeType: string; data: string }[];
  /** Gemini: allow thinking (e.g. maths); off by default for speed. */
  thinking?: boolean;
  /** Gemini: block at LOW and above (kid-facing input such as pasted images). */
  strictSafety?: boolean;
}

const available: Record<Provider, () => boolean> = {
  gemini: () => !!(process.env.GOOGLE_API_KEY || process.env.AI_INTEGRATIONS_GEMINI_API_KEY),
};

// String values of the SDK enums (type-only import: nothing extra loaded at runtime).
const STRICT_SAFETY = [
  "HARM_CATEGORY_HARASSMENT",
  "HARM_CATEGORY_HATE_SPEECH",
  "HARM_CATEGORY_SEXUALLY_EXPLICIT",
  "HARM_CATEGORY_DANGEROUS_CONTENT",
].map((category) => ({ category: category as HarmCategory, threshold: "BLOCK_LOW_AND_ABOVE" as HarmBlockThreshold }));

let gemini: GoogleGenAI | null = null;
async function callGemini(task: LlmTask, r: Request): Promise<string> {
  gemini ??= new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY || process.env.AI_INTEGRATIONS_GEMINI_API_KEY || "" });
  const text = `${r.system}\n\n${r.prompt}\n\nReturn JSON matching this schema:\n${JSON.stringify(r.schema.schema)}`;
  const ask = (strict: boolean) => gemini!.models.generateContent({
    model: GEMINI_MODEL,
    contents: r.images?.length
      ? [{ role: "user", parts: [{ text }, ...r.images.map((inlineData) => ({ inlineData }))] }]
      : text,
    config: {
      temperature: r.temperature ?? 0.5,
      maxOutputTokens: r.maxTokens ?? 800,
      responseMimeType: "application/json",
      // Constrained decoding: the answer must match the schema.
      ...(strict ? { responseJsonSchema: r.schema.schema } : {}),
      // Structured JSON: thinking only adds latency, except where asked (maths).
      thinkingConfig: { thinkingBudget: r.thinking ? 2048 : 0 },
      ...(r.strictSafety ? { safetySettings: STRICT_SAFETY } : {}),
      abortSignal: AbortSignal.timeout(r.timeoutMs ?? 8000),
    },
  });
  let response;
  try {
    response = await ask(true);
  } catch (err) {
    // A schema keyword Gemini doesn't accept is a 400: ask again with the
    // schema in the prompt only (how every call worked before), rather than
    // fail the task. Timeouts and other errors are not retried.
    if ((err as { status?: number })?.status !== 400) throw err;
    console.warn(`[LLM] ${task}: gemini rejected the "${r.schema.name}" schema (${(err as Error)?.message?.slice(0, 200)}); retrying without it.`);
    response = await ask(false);
  }
  const u = response.usageMetadata;
  recordSpend(task, "gemini", GEMINI_MODEL, u?.promptTokenCount ?? 0, u?.candidatesTokenCount ?? 0, costOf(GEMINI_MODEL, u?.promptTokenCount ?? 0, u?.candidatesTokenCount ?? 0));
  return response.text ?? "";
}

const CALL: Record<Provider, (task: LlmTask, r: Request) => Promise<string>> = { gemini: callGemini };

/**
 * Structured JSON from the first provider in the task's route that answers
 * with something `parse` accepts. Returns null when every provider fails.
 */
export async function generateJSON<T>(task: LlmTask, r: Request, parse: (value: unknown) => T | null): Promise<{ data: T; provider: Provider; ms: number } | null> {
  for (const provider of ROUTES[task]) {
    if (!available[provider]()) continue;
    const started = Date.now();
    try {
      const text = (await CALL[provider](task, r)).trim().replace(/^```json\s*/, "").replace(/\s*```$/, "");
      const data = parse(JSON.parse(text));
      if (data != null) {
        console.log(`[LLM] ${task}: ${provider} ${Date.now() - started}ms`);
        return { data, provider, ms: Date.now() - started };
      }
      // Model output only (no secrets): enough to see what shape came back.
      console.warn(`[LLM] ${task}: ${provider} returned an unusable answer (${text.length} chars: ${text.slice(0, 200)}); trying next.`);
    } catch (err) {
      console.warn(`[LLM] ${task}: ${provider} failed (${(err as Error)?.message}); trying next.`);
    }
  }
  return null;
}
