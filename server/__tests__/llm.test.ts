import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * The task router (server/llm.ts) with the Gemini SDK mocked: zero spend.
 * Every task runs on Gemini; Inception Mercury was removed before its API
 * shut down (Dec 28, 2026).
 */

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

import { generateJSON, costOf, type LlmTask } from '../llm';
import { checkAccuracy, reviewLesson } from '../safety';

const answer = (text: string) => ({ text, usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 40 } });
const apiError = (status: number) => Object.assign(new Error(`got status: ${status}`), { status });

const req = {
  system: 'sys',
  prompt: 'Someone typed "python".',
  schema: { name: 'clarification', schema: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'], additionalProperties: false } },
};
const parseQ = (v: unknown) => (typeof (v as any)?.question === 'string' ? (v as { question: string }) : null);
const sentConfig = (i = 0) => generateContent.mock.calls[i][0].config;
const sentText = (i = 0) => {
  const c = generateContent.mock.calls[i][0].contents;
  return typeof c === 'string' ? c : c[0].parts[0].text;
};

let fetchSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  generateContent.mockReset();
  process.env.GOOGLE_API_KEY = 'test-key';
  fetchSpy = vi.spyOn(globalThis, 'fetch');
});
afterEach(() => {
  delete process.env.GOOGLE_API_KEY;
  // Nothing in the router calls another provider's HTTP API any more.
  expect(fetchSpy).not.toHaveBeenCalled();
  fetchSpy.mockRestore();
});

describe('generateJSON', () => {
  it('asks Gemini with the strict JSON schema, thinking off', async () => {
    generateContent.mockResolvedValue(answer('{"question":"Which Python?"}'));
    const r = await generateJSON('clarify', req, parseQ);
    expect(r?.provider).toBe('gemini');
    expect(r?.data.question).toBe('Which Python?');
    const config = sentConfig();
    expect(config.responseMimeType).toBe('application/json');
    expect(config.responseJsonSchema).toEqual(req.schema.schema);
    expect(config.thinkingConfig).toEqual({ thinkingBudget: 0 });
    expect(sentText()).toContain('Someone typed "python".');
  });

  it('runs every former Mercury task on Gemini', async () => {
    const tasks: LlmTask[] = ['clarify', 'quick_preview', 'source_check', 'test_prep_group', 'test_prep_verify', 'test_prep_grade', 'photo_queries'];
    for (const task of tasks) {
      generateContent.mockResolvedValueOnce(answer('{"question":"ok"}'));
      expect((await generateJSON(task, req, parseQ))?.provider).toBe('gemini');
    }
    expect(generateContent).toHaveBeenCalledTimes(tasks.length);
  });

  it('accepts JSON wrapped in a code fence', async () => {
    generateContent.mockResolvedValue(answer('```json\n{"question":"Fenced?"}\n```'));
    expect((await generateJSON('clarify', req, parseQ))?.data.question).toBe('Fenced?');
  });

  it('retries without the schema when Gemini rejects it (400)', async () => {
    generateContent.mockRejectedValueOnce(apiError(400)).mockResolvedValueOnce(answer('{"question":"Prompt only"}'));
    const r = await generateJSON('quick_preview', req, parseQ);
    expect(r?.data.question).toBe('Prompt only');
    expect(sentConfig(0).responseJsonSchema).toBeDefined();
    expect(sentConfig(1).responseJsonSchema).toBeUndefined();
    expect(sentText(1)).toContain('Return JSON matching this schema');
  });

  it('does not retry other errors, and returns null when nothing usable comes back', async () => {
    generateContent.mockRejectedValueOnce(apiError(503));
    expect(await generateJSON('clarify', req, parseQ)).toBeNull();
    expect(generateContent).toHaveBeenCalledTimes(1);
    generateContent.mockResolvedValueOnce(answer('{"nope":1}')); // parse rejects it
    expect(await generateJSON('clarify', req, parseQ)).toBeNull();
    generateContent.mockResolvedValueOnce(answer('not json'));
    expect(await generateJSON('clarify', req, parseQ)).toBeNull();
  });

  it('returns null without calling anything when no Gemini key is set', async () => {
    delete process.env.GOOGLE_API_KEY;
    expect(await generateJSON('quick_preview', req, parseQ)).toBeNull();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('sends images, thinking and strict safety when asked', async () => {
    generateContent.mockResolvedValue(answer('{"question":"x"}'));
    await generateJSON('test_prep_group', { ...req, images: [{ mimeType: 'image/png', data: 'AAAA' }], thinking: true, strictSafety: true }, parseQ);
    const sent = generateContent.mock.calls[0][0];
    expect(sent.contents[0].parts[1]).toEqual({ inlineData: { mimeType: 'image/png', data: 'AAAA' } });
    expect(sent.config.thinkingConfig).toEqual({ thinkingBudget: 2048 });
    expect(sent.config.safetySettings).toHaveLength(4);
  });
});

describe('checkAccuracy (publish gate)', () => {
  const lesson = {
    title: 'How Vaccines Work', level: 'adult' as const, description: 'd',
    principles: [{ title: 'Memory cells', explanation: 'Vaccines train memory cells.' }],
  };
  const research = {
    recognized: true, canonical_name: 'Vaccines', what_it_is: 'w', key_facts: ['Vaccines train the immune system'],
    how_it_works: 'h', fundamentals: [], misconceptions: [], ambiguity_note: null, sources: [],
  };

  it('grounds the check in the research and applies the health rule', async () => {
    generateContent.mockResolvedValue(answer('{"issues":[]}'));
    const r = await checkAccuracy({ ...lesson, research });
    expect(r).toEqual({ provider: 'gemini', grounded: true, issues: [] });
    const prompt = sentText();
    expect(prompt).toContain('VERIFIED RESEARCH');
    expect(prompt).toContain('contradicts the research');
    expect(prompt).toContain('unsafe health advice');
    expect(sentConfig().temperature).toBe(0);
  });

  it('checks stable subjects against established knowledge when there is no research', async () => {
    generateContent.mockResolvedValue(answer('{"issues":[]}'));
    const r = await checkAccuracy({ ...lesson, title: 'How Levers Work' });
    expect(r?.grounded).toBe(false);
    const prompt = sentText();
    expect(prompt).not.toContain('VERIFIED RESEARCH');
    expect(prompt).not.toContain('unsafe');
  });

  it('holds a lesson with a major issue, not a minor one', async () => {
    generateContent.mockResolvedValue(answer(JSON.stringify({ issues: [{ claim: 'Vaccines contain live virus always', problem: 'Most do not', severity: 'major' }] })));
    const held = await reviewLesson({ ...lesson, research });
    expect(held.publish).toBe(false);
    expect(held.reasons[0]).toMatch(/^accuracy: Vaccines contain live virus always/);
    generateContent.mockResolvedValue(answer(JSON.stringify({ issues: [{ claim: 'x', problem: 'slightly overstated', severity: 'minor' }] })));
    const ok = await reviewLesson({ ...lesson, research });
    expect(ok.publish).toBe(true);
    expect(ok.sourceCheck?.issues).toHaveLength(1);
  });
});

describe('costOf', () => {
  it('prices Gemini per 1M tokens, and unknown models as Gemini', () => {
    expect(costOf('gemini-2.5-flash', 1_000_000, 0)).toBeCloseTo(0.3);
    expect(costOf('gemini-2.5-flash', 0, 1_000_000)).toBeCloseTo(2.5);
    expect(costOf('mercury-2.5', 0, 1_000_000)).toBeCloseTo(2.5); // old spend rows' model: priced conservatively
  });
});
