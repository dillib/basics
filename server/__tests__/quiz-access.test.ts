import { describe, it, expect } from 'vitest';
import { canStartQuiz } from '../quiz-access';

describe('canStartQuiz', () => {
  describe('free launch mode (monetization off)', () => {
    it('lets signed-out visitors start a quiz on a new (non-sample) lesson', () => {
      expect(canStartQuiz(false, { isSample: false }, null)).toBe(true);
      expect(canStartQuiz(false, { isSample: null }, undefined)).toBe(true);
    });

    it('lets signed-out visitors start a quiz on a sample lesson', () => {
      expect(canStartQuiz(false, { isSample: true }, null)).toBe(true);
    });

    it('lets signed-in users start any quiz', () => {
      expect(canStartQuiz(false, { isSample: false }, 'user-1')).toBe(true);
    });
  });

  describe('monetization on (unchanged behavior)', () => {
    it('lets anyone start a quiz on a sample lesson', () => {
      expect(canStartQuiz(true, { isSample: true }, null)).toBe(true);
    });

    it('requires sign-in for non-sample lessons', () => {
      expect(canStartQuiz(true, { isSample: false }, null)).toBe(false);
      expect(canStartQuiz(true, { isSample: null }, undefined)).toBe(false);
      expect(canStartQuiz(true, { isSample: false }, '')).toBe(false);
    });

    it('lets signed-in users start a quiz on non-sample lessons', () => {
      expect(canStartQuiz(true, { isSample: false }, 'user-1')).toBe(true);
    });
  });
});
