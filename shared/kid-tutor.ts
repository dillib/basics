/**
 * Kid Tutor (/tutor): a one-on-one tutor for reading, writing and math,
 * K-8. The tutor works from a private plan (the solved problem, broken into
 * steps) that never leaves the server, and leads the child through it with
 * questions and graduated hints instead of handing over answers.
 */

export const SUBJECTS = ["math", "reading", "writing"] as const;
export type Subject = (typeof SUBJECTS)[number];

export const SUBJECT_LABELS: Record<Subject, string> = {
  math: "Math",
  reading: "Reading",
  writing: "Writing",
};

/** 0 = kindergarten. */
export const GRADES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
export type Grade = (typeof GRADES)[number];

export const gradeLabel = (g: number) => (g === 0 ? "K" : String(g));
export const gradeName = (g: number) => (g === 0 ? "Kindergarten" : `Grade ${g}`);

export function isSubject(v: unknown): v is Subject {
  return typeof v === "string" && (SUBJECTS as readonly string[]).includes(v);
}
export function isGrade(v: unknown): v is Grade {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 8;
}

export const KID_TUTOR_LIMITS = {
  /** Characters in the "what are you working on?" box. */
  startChars: 2000,
  /** Characters per chat message. */
  messageChars: 600,
  /** Child messages per session: plenty for one problem, bounds AI spend. */
  turns: 40,
  /** Longest image side after shrinking (px). */
  maxImageSide: 1600,
};

export interface TutorMessage {
  role: "tutor" | "child";
  text: string;
}

export type SessionStatus = "active" | "done";

/** What the browser sees. The plan (solution, answer) stays on the server. */
export interface ClientTutorSession {
  id: string;
  subject: Subject;
  grade: Grade;
  title: string;
  /** The problem, passage or writing prompt, in the child's words or ours. */
  problem: string;
  /** Skill being practised, for "another one like this". */
  skill: string;
  steps: number;
  /** Steps finished so far. */
  stepsDone: number;
  status: SessionStatus;
  messages: TutorMessage[];
  turnsLeft: number;
  /** For grown-ups, once done: what the child did and what to practise next. */
  recap?: string;
}
