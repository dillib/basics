import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/** The backup model (server/llm-backup.ts), both SDKs mocked: zero spend. */

const h = vi.hoisted(() => ({ gemini: vi.fn(), oldGemini: vi.fn(), send: vi.fn(), claude: vi.fn(), level: vi.fn() }));
vi.mock('@google/genai', () => ({ GoogleGenAI: class { models = { generateContent: h.gemini }; } }));
vi.mock('@google/generative-ai', async (original) => ({
  ...(await original<object>()),
  GoogleGenerativeAI: class {
    getGenerativeModel() { return { generateContent: h.oldGemini, startChat: () => ({ sendMessage: h.send }) }; }
  },
}));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class { messages = { stream: (...a: unknown[]) => ({ finalMessage: () => h.claude(...a) }) }; },
}));
vi.mock('../ai-spend', () => ({ recordSpend: vi.fn(), spendLevel: h.level }));

import { generateJSON, type LlmTask } from '../llm';
import { BACKUP_MODEL } from '../llm-backup';
import { recordSpend } from '../ai-spend';
import { generateQuizQuestions, generateTutorResponse } from '../ai';

const down = Object.assign(new Error('503 overloaded'), { status: 503 });
const says = (text: string, stop_reason = 'end_turn') => ({ stop_reason, usage: { input_tokens: 100, output_tokens: 50 }, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });
const req = { system: 'sys', prompt: 'p', schema: { name: 'q', schema: { type: 'object' } } };
const parse = (v: any) => (typeof v?.q === 'string' ? (v as { q: string }) : null);

beforeEach(() => {
  Object.values(h).forEach((f) => f.mockReset());
  vi.mocked(recordSpend).mockClear();
  h.level.mockResolvedValue('ok');
  vi.stubEnv('GOOGLE_API_KEY', 'g');
  vi.stubEnv('ANTHROPIC_API_KEY', 'a');
});
afterEach(() => vi.unstubAllEnvs());

describe('backup model for short tasks', () => {
  it('is not called while Gemini works', async () => {
    h.gemini.mockResolvedValue({ text: '{"q":"hi"}' });
    expect((await generateJSON('clarify', req, parse))?.provider).toBe('gemini');
    expect(h.claude).not.toHaveBeenCalled();
  });

  it('answers when Gemini is down, and records what it cost', async () => {
    h.gemini.mockRejectedValue(down);
    h.claude.mockResolvedValue(says('```json\n{"q":"backup"}\n```'));
    const r = await generateJSON('clarify', req, parse);
    expect(r).toMatchObject({ provider: 'anthropic', data: { q: 'backup' } });
    expect(recordSpend).toHaveBeenCalledWith('clarify', 'anthropic', BACKUP_MODEL, 100, 50, expect.closeTo(0.0014));
  });

  it('never sends a safety-blocked request to the backup', async () => {
    h.gemini.mockResolvedValue({ text: '', promptFeedback: { blockReason: 'SAFETY' } });
    expect(await generateJSON('clarify', req, parse)).toBeNull();
    h.gemini.mockResolvedValue({ text: '', candidates: [{ finishReason: 'SAFETY' }] });
    expect(await generateJSON('clarify', req, parse)).toBeNull();
    expect(h.claude).not.toHaveBeenCalled();
  });

  it("keeps children's and test-prep work with one company", async () => {
    h.gemini.mockRejectedValue(down);
    const tasks: LlmTask[] = ['kid_tutor_plan', 'kid_tutor_turn', 'test_prep_parse', 'test_prep_group', 'test_prep_prepare', 'test_prep_verify', 'test_prep_grade', 'photo_check'];
    for (const t of tasks) expect(await generateJSON(t, req, parse)).toBeNull();
    expect(h.claude).not.toHaveBeenCalled();
  });

  it('stays off with LLM_BACKUP=off, without a key, and past the hard limit', async () => {
    h.gemini.mockRejectedValue(down);
    vi.stubEnv('LLM_BACKUP', 'off');
    expect(await generateJSON('clarify', req, parse)).toBeNull();
    vi.stubEnv('LLM_BACKUP', '');
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    expect(await generateJSON('clarify', req, parse)).toBeNull();
    vi.stubEnv('ANTHROPIC_API_KEY', 'a');
    h.level.mockResolvedValue('hard_limit');
    expect(await generateJSON('clarify', req, parse)).toBeNull();
    expect(h.claude).not.toHaveBeenCalled();
  });

  it('gives up when the backup refuses or is cut off', async () => {
    h.gemini.mockRejectedValue(down);
    for (const stop of ['refusal', 'max_tokens']) {
      h.claude.mockResolvedValue(says('{"q":"x"}', stop));
      expect(await generateJSON('clarify', req, parse)).toBeNull();
    }
  });
});

describe('backup model for lessons, quizzes and the tutor', () => {
  const quiz = '[{"principleIndex":0,"questionText":"Q","options":["a","b","c","d"],"correctAnswer":1,"explanation":"E"}]';

  it('writes the quiz when Gemini is down', async () => {
    h.oldGemini.mockRejectedValue(down);
    h.claude.mockResolvedValue(says(quiz));
    const qs = await generateQuizQuestions('Levers', [{ id: 'p1', title: 'T', explanation: 'x' } as any]);
    expect(qs[0]).toMatchObject({ principleId: 'p1', correctAnswer: 1 });
  });

  it('keeps the conversation when the tutor switches', async () => {
    h.send.mockRejectedValue(down);
    h.claude.mockResolvedValue(says('Sure.'));
    expect(await generateTutorResponse('Levers', undefined, [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }], 'why?')).toBe('Sure.');
    const sent = h.claude.mock.calls[0][0];
    expect(sent.system).toContain('BasicsTutor AI Tutor');
    expect(sent.messages.map((m: any) => m.content)).toEqual(['hi', 'hello', 'why?']);
  });

  it('does not switch when Gemini blocked the answer', async () => {
    h.send.mockResolvedValue({ response: { text: () => { throw new Error('blocked due to SAFETY'); } } });
    await expect(generateTutorResponse('Levers', undefined, [], 'x')).rejects.toThrow('SAFETY');
    expect(h.claude).not.toHaveBeenCalled();
  });

  it('fails as before when no backup is set up', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    h.send.mockRejectedValue(down);
    await expect(generateTutorResponse('Levers', undefined, [], 'x')).rejects.toThrow('503');
  });
});
