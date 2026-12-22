import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { db } from '../db';
import { claimQuiz, countStep, signinStep, signupSummary } from '../signup';
import { safePath, signIn, takeQuizToSave, takeReturnPath } from '../../client/src/lib/signIn';

// Stand in for the query itself, not with vi.mock('../db'): signupSummary loads the
// module twice at once, and vitest 1.6 then hands the second caller the real one.
const execute = vi.spyOn(db as any, 'execute') as any;
beforeEach(() => { execute.mockReset(); });

describe('signup steps', () => {
  it('knows a sign-in that came from a quiz', () => {
    expect(signinStep('quiz')).toBe('signin_quiz');
    expect(signinStep(undefined)).toBe('signin_other');
    expect(signinStep(['quiz', 'x'])).toBe('signin_other');
  });

  it('never breaks a sign-in when the count fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    execute.mockRejectedValue(new Error('db down'));
    await expect(countStep('signin_other')).resolves.toBeUndefined();
    warn.mockRestore();
  });

  it('fills missing steps with zero and adds new accounts', async () => {
    execute.mockResolvedValueOnce({ rows: [{ step: 'signin_quiz', n: 3 }] }).mockResolvedValueOnce({ rows: [{ n: 2 }] });
    expect(await signupSummary(7)).toEqual({ quiz_finished: 0, signin_quiz: 3, signin_other: 0, signin_cancelled: 0, score_saved: 0, accounts: 2 });
  });

  it('returns null when a quiz cannot be claimed', async () => {
    execute.mockResolvedValue({ rows: [] });
    expect(await claimQuiz('q', 'u')).toBeNull();
  });
});

describe('coming back after sign-in', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('only returns to pages on this site', () => {
    expect(safePath('/topic/levers?x=1')).toBe('/topic/levers?x=1');
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/api/logout', '', null]) expect(safePath(bad)).toBeNull();
  });

  it('remembers the page and the quiz once, and a later sign-in forgets the quiz', () => {
    const m = new Map<string, string>();
    const location = { pathname: '/topic/levers', search: '', href: '' };
    vi.stubGlobal('window', { location, sessionStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) } });
    signIn('q1');
    expect(location.href).toBe('/api/login?from=quiz');
    expect([takeReturnPath(), takeQuizToSave()]).toEqual(['/topic/levers', 'q1']);
    expect([takeReturnPath(), takeQuizToSave()]).toEqual([null, null]);
    signIn('q1');
    signIn();
    expect(location.href).toBe('/api/login');
    expect(takeQuizToSave()).toBeNull();
  });
});
