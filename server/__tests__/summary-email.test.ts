import { describe, it, expect, afterEach } from 'vitest';
import type { ClientTutorSession } from '@shared/kid-tutor';
import { isEmail, summaryEmail, summaryEmailReady } from '../kid-tutor/summary-email';

/** "Email this to a parent" (server/kid-tutor/summary-email.ts). */

const session = {
  id: 's1', subject: 'math', grade: 3, title: 'Sharing <cookies>', problem: 'p', skill: 'division & sharing',
  steps: 3, stepsDone: 3, status: 'done', messages: [], turnsLeft: 30,
  recap: 'Practised sharing equally. Needed a hint on remainders. Next: try 3-digit numbers.',
  effort: 'hard', mode: 'homework', moreOnSheet: 0,
} as ClientTutorSession;

const saved = { key: process.env.RESEND_API_KEY, from: process.env.RESEND_FROM_EMAIL };
afterEach(() => {
  process.env.RESEND_API_KEY = saved.key;
  process.env.RESEND_FROM_EMAIL = saved.from;
});

describe('summaryEmailReady', () => {
  it('is off without a key or a real sending address', () => {
    delete process.env.RESEND_API_KEY;
    process.env.RESEND_FROM_EMAIL = 'BasicsTutor <hello@basicstutor.com>';
    expect(summaryEmailReady()).toBe(false);
    process.env.RESEND_API_KEY = 'k';
    delete process.env.RESEND_FROM_EMAIL;
    expect(summaryEmailReady()).toBe(false);
  });

  it("is off on Resend's sandbox sender, which only reaches the account owner", () => {
    process.env.RESEND_API_KEY = 'k';
    process.env.RESEND_FROM_EMAIL = 'BasicsTutor <onboarding@resend.dev>';
    expect(summaryEmailReady()).toBe(false);
  });

  it('is on with a key and a verified domain sender', () => {
    process.env.RESEND_API_KEY = 'k';
    process.env.RESEND_FROM_EMAIL = 'BasicsTutor <hello@basicstutor.com>';
    expect(summaryEmailReady()).toBe(true);
  });
});

describe('summaryEmail', () => {
  const { subject, html } = summaryEmail(session, 'https://www.basicstutor.com');

  it('has the recap, skill, grade and progress', () => {
    expect(subject).toBe('How it went: Sharing <cookies>');
    expect(html).toContain('Needed a hint on remainders');
    expect(html).toContain('Grade 3');
    expect(html).toContain('3 of 3 steps');
    expect(html).toContain('they kept going');
  });

  it('escapes model and user text', () => {
    expect(html).toContain('Sharing &lt;cookies&gt;');
    expect(html).toContain('division &amp; sharing');
    expect(html).not.toContain('<cookies>');
  });

  it('links back to the right tab and says the address is not kept', () => {
    expect(html).toContain('https://www.basicstutor.com/?tab=homework');
    expect(html).toContain('did not save it');
  });
});

describe('isEmail', () => {
  it('accepts normal addresses and rejects junk', () => {
    expect(isEmail('parent@example.com')).toBe(true);
    expect(isEmail(' parent@example.com ')).toBe(true);
    expect(isEmail('nope')).toBe(false);
    expect(isEmail('a@b')).toBe(false);
    expect(isEmail(42)).toBe(false);
    expect(isEmail(`${'a'.repeat(250)}@b.co`)).toBe(false);
  });
});
