import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  approvedWork: vi.fn(), finishProposal: vi.fn(), addProposal: vi.fn(), goalHistory: vi.fn(), measureGoals: vi.fn(),
  saveSnapshot: vi.fn(), weakLessons: vi.fn(), generateJSON: vi.fn(), overBudget: vi.fn(), rewriteLesson: vi.fn(), getTopic: vi.fn(),
}));
vi.mock('../goals', async () => ({
  weekOf: () => '2026-12-21', approvedWork: h.approvedWork, finishProposal: h.finishProposal, addProposal: h.addProposal,
  goalHistory: h.goalHistory, measureGoals: h.measureGoals, saveSnapshot: h.saveSnapshot, weakLessons: h.weakLessons,
}));
vi.mock('../llm', () => ({ generateJSON: h.generateJSON }));
vi.mock('../ai', () => ({ generateQuizQuestions: vi.fn() }));
vi.mock('../ai-spend', () => ({ overBudget: h.overBudget }));
vi.mock('../research', () => ({ researchTopic: async () => null }));
vi.mock('../rewrite-lesson', () => ({ rewriteLesson: h.rewriteLesson }));
vi.mock('../storage', () => ({ storage: { getTopic: h.getTopic } }));

import { runGoalsAgent, parsePlan, goalsHtml } from '../goals-agent';
import { needsCheck, shakyIn, tutorNote, type MemoryItem } from '../learning';
import { GOALS, onTarget, weeklyTarget } from '@shared/goals';

const weak = [{ topicId: 't1', title: 'Levers', slug: 'levers', level: 'adult', correct: 4, total: 12, weakest: [{ title: 'Pivot', correct: 0, total: 4 }] }];
const values = { proven: 0, returning: 20, found: 300, trusted: 0 };

beforeEach(() => {
  Object.values(h).forEach((f) => f.mockReset());
  h.approvedWork.mockResolvedValue([]);
  h.goalHistory.mockResolvedValue([]);
  h.measureGoals.mockResolvedValue(values);
  h.weakLessons.mockResolvedValue(weak);
  h.overBudget.mockResolvedValue(false);
  h.generateJSON.mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());

describe('goals agent', () => {
  it('proposes from the evidence and changes nothing by itself', async () => {
    const run = await runGoalsAgent();
    expect(h.addProposal).toHaveBeenCalledTimes(1);
    expect(run.week?.proposals[0]).toMatchObject({ kind: 'improve_lesson', topicId: 't1', evidence: { correct: 4, total: 12 } });
    expect(h.saveSnapshot).toHaveBeenCalledWith('2026-12-21', values);
    expect(h.rewriteLesson).not.toHaveBeenCalled();
  });

  it('measures once a week', async () => {
    h.goalHistory.mockResolvedValue([{ week: '2026-12-21', goal: 'proven', value: 1 }]);
    expect((await runGoalsAgent()).week).toBeNull();
    expect(h.addProposal).not.toHaveBeenCalled();
  });

  it('carries out approved work and records what happened', async () => {
    h.approvedWork.mockResolvedValue([{ id: 'a', topicId: 't1', title: 'Rewrite', why: 'w', notes: 'n' }, { id: 'b', topicId: 't1', title: 'Rewrite', why: 'w', notes: 'n' }]);
    h.getTopic.mockResolvedValue({ id: 't1', title: 'Levers' });
    h.rewriteLesson.mockResolvedValueOnce({ replaced: true, oldScore: 80, newScore: 90 }).mockRejectedValueOnce(new Error('boom'));
    await runGoalsAgent();
    expect(h.finishProposal.mock.calls.map((c) => [c[0], c[1]])).toEqual([['a', 'done'], ['b', 'failed']]);
  });

  it('dry run, off switch and budget all hold', async () => {
    h.approvedWork.mockResolvedValue([{ id: 'a', topicId: 't1' }]);
    await runGoalsAgent({ dryRun: true });
    vi.stubEnv('GOALS_AGENT', 'off');
    await runGoalsAgent();
    vi.unstubAllEnvs();
    h.overBudget.mockResolvedValue(true);
    await runGoalsAgent();
    expect(h.rewriteLesson).not.toHaveBeenCalled();
    expect(h.addProposal).not.toHaveBeenCalled();
  });

  it('only accepts lessons it was shown, once each, and one idea', () => {
    const idea = { title: 'Idea', why: 'Because', notes: '' };
    const plan = parsePlan({ lessons: [{ number: 1, why: 'a', notes: 'n' }, { number: 1, why: 'b', notes: 'n' }, { number: 9, why: 'c', notes: 'n' }], idea }, weak, 'returning');
    expect(plan?.map((p) => [p.kind, p.goal])).toEqual([['improve_lesson', 'proven'], ['idea', 'returning']]);
    expect(parsePlan({ lessons: [], idea }, weak, null)).toEqual([]);
    expect(parsePlan('nonsense', weak, null)).toBeNull();
  });

  it('escapes what goes in the email', () => {
    const html = goalsHtml({ done: [], week: { values, last: {}, proposals: [{ goal: 'proven', kind: 'idea', topicId: null, title: '<script>', why: 'x', notes: '', evidence: {} }] } }, 'https://s');
    expect(html).toContain('&lt;script&gt;');
    expect(goalsHtml({ done: [], week: null }, 'https://s')).toBe('');
  });

  it('raises targets by 10% and never below the floor', () => {
    const [proven, , , trusted] = GOALS;
    expect([null, 0, 10, 33].map((n) => weeklyTarget(proven, n))).toEqual([5, 5, 11, 37]);
    expect(weeklyTarget(trusted, 8)).toBe(0);
    expect(onTarget(trusted, 1, 0)).toBe(false);
  });
});

describe('learner memory', () => {
  const item = (title: string, topicId: string, state: MemoryItem['state']): MemoryItem => ({ principleId: title, title, topicId, topicTitle: 'T', slug: 's', state });
  const memory = [item('Pivot', 't1', 'shaky'), item('Force', 't1', 'solid'), item('Entropy', 't2', 'proven'), item('Gravity', 't2', 'shaky')];

  it('gives the quiz only this lesson\'s shaky ideas', () => expect(shakyIn(memory, 't1')).toEqual(['Pivot']));

  it('tells the tutor what to go over, build on and compare with', () => {
    const note = tutorNote(memory, 't1');
    expect(note).toContain('Got wrong last time in this lesson: "Pivot"');
    expect(note).toContain('Answered correctly in this lesson: "Force"');
    expect(note).toContain('"Entropy"');
    expect(note).not.toContain('Gravity');
    expect(tutorNote([], 't1')).toBe('');
  });

  it('asks a real question only from 7 days on', () => {
    const now = new Date('2026-12-21T12:00:00Z');
    expect(needsCheck({ createdAt: new Date('2026-12-14T12:00:00Z') }, now)).toBe(true);
    expect(needsCheck({ createdAt: new Date('2026-12-14T13:00:00Z') }, now)).toBe(false);
    vi.stubEnv('LEARNER_MEMORY', 'off');
    expect(needsCheck({ createdAt: new Date('2026-12-01') }, now)).toBe(false);
  });
});
