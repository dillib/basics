/** Follow-up questions on a lesson, and what the lesson learns from them (server/lesson-qa.ts). */

/** One "Students also asked" entry: a question in general words and its answer. */
export interface FaqItem {
  q: string;
  a: string;
}

/** The reply to a reader's follow-up question. */
export interface LessonAnswer {
  /** Present when the answer was saved (lets the reader rate it). */
  id?: string;
  answer: string;
  /** Two questions to ask next. */
  followUps: string[];
}

export const LESSON_QA_LIMITS = {
  questionChars: 300,
};
