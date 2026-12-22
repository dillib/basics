import Anthropic from "@anthropic-ai/sdk";
import { recordSpend, spendLevel } from "./ai-spend";

/**
 * The backup text model (Claude), used only when Gemini can't be reached:
 * an outage, a timeout or a retired model. Reached through server/llm.ts.
 *
 *  - Off switch: LLM_BACKUP=off. No ANTHROPIC_API_KEY also means off.
 *  - Bounded: stops at the daily hard limit (server/ai-spend.ts).
 *  - Never a way around safety: when Gemini BLOCKS something the request
 *    fails; it is not sent here. A refusal here also ends the request.
 *  - The schema goes in the prompt, not in structured-output mode, so a
 *    keyword one vendor doesn't support can't break the backup. Every caller
 *    already validates the answer.
 */

export const BACKUP_MODEL = process.env.LLM_BACKUP_MODEL || "claude-opus-5-6";
/** USD per 1M tokens for the default model. Update it if LLM_BACKUP_MODEL changes. */
export const BACKUP_PRICE = { input: 4, output: 20 };
/** Thinking counts towards max_tokens and can't be turned off, so leave room for it. */
const THINKING_ROOM = 4000;

export const backupConfigured = () => !!process.env.ANTHROPIC_API_KEY && process.env.LLM_BACKUP !== "off";

let client: Anthropic | null = null;

export interface BackupRequest {
  system?: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
  timeoutMs?: number;
}

export async function askBackup(task: string, r: BackupRequest): Promise<string> {
  if (!backupConfigured()) throw new Error("no backup model is set up");
  if ((await spendLevel()) === "hard_limit") throw new Error("the daily AI hard limit is reached");
  client ??= new Anthropic();
  // Streamed: long answers (whole lessons) would hit the plain-request timeout.
  const response = await client.messages.stream(
    {
      model: BACKUP_MODEL,
      max_tokens: r.maxTokens + THINKING_ROOM,
      ...(r.system ? { system: r.system } : {}),
      messages: r.messages,
      output_config: { effort: "low" },
    },
    { timeout: r.timeoutMs ?? 60_000, maxRetries: 1 },
  ).finalMessage();
  const input = response.usage.input_tokens ?? 0, output = response.usage.output_tokens ?? 0;
  recordSpend(task, "anthropic", BACKUP_MODEL, input, output, (input * BACKUP_PRICE.input + output * BACKUP_PRICE.output) / 1_000_000);
  if (response.stop_reason !== "end_turn") throw new Error(`backup stopped early (${response.stop_reason})`);
  return response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}
