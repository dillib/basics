/**
 * Kid Tutor (/tutor) and Homework help (/homework): a one-on-one tutor,
 * K-12. The tutor works from a private plan (the solved problem, broken into
 * steps) that never leaves the server, and leads the child through it with
 * questions and graduated hints instead of handing over answers.
 */

export const SUBJECTS = ["math", "reading", "writing", "science", "social_studies"] as const;
export type Subject = (typeof SUBJECTS)[number];
/** The kids' tutor (/tutor): the three core skills. Homework help offers all. */
export const KID_SUBJECTS = ["math", "reading", "writing"] as const satisfies readonly Subject[];

export const SUBJECT_LABELS: Record<Subject, string> = {
  math: "Math",
  reading: "Reading",
  writing: "Writing",
  science: "Science",
  social_studies: "Social Studies",
};

/** 0 = kindergarten. */
export const GRADES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type Grade = (typeof GRADES)[number];
/** The kids' tutor (/tutor) is K-8; homework help is K-12. */
export const KID_GRADES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const satisfies readonly Grade[];

/** Where the session started: the kids' tutor or homework help. */
export type TutorMode = "tutor" | "homework";

export const gradeLabel = (g: number) => (g === 0 ? "K" : String(g));
export const gradeName = (g: number) => (g === 0 ? "Kindergarten" : `Grade ${g}`);

export function isSubject(v: unknown): v is Subject {
  return typeof v === "string" && (SUBJECTS as readonly string[]).includes(v);
}
export function isGrade(v: unknown): v is Grade {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 12;
}

/** Things a child can say they like; problems and passages are written around them. A fixed list: nothing free-text. */
export const INTERESTS = ["animals", "space", "sports", "dinosaurs", "cooking", "video games", "music", "art", "the ocean", "cars and trucks", "nature", "magic and fairy tales"] as const;
export type Interest = (typeof INTERESTS)[number];
export const isInterest = (v: unknown): v is Interest => typeof v === "string" && (INTERESTS as readonly string[]).includes(v);

/** Most likes a child can pick. */
export const MAX_LIKES = 3;
/** Add or remove a like. A full list stays as it is: nothing is swapped out unasked. */
export const toggleLike = (likes: Interest[], i: Interest): Interest[] =>
  likes.includes(i) ? likes.filter((x) => x !== i) : likes.length < MAX_LIKES ? [...likes, i] : likes;

/** What to say when the text or photo isn't something to work on. Only names controls that page has. */
export function notProblemMessage(subject: Subject, mode: TutorMode): string {
  const what: Record<Subject, string> = {
    math: "a math problem",
    reading: "something to read",
    writing: "a writing assignment",
    science: "a science question",
    social_studies: "a social studies question",
  };
  const next = mode === "homework" ? "Type the question from your homework, or add a photo of it." : "Type it again, add a photo, or let your tutor make one for you.";
  return `That doesn't look like ${what[subject]}. ${next}`;
}

/** How a finished problem went, from the misses along the way. */
export type Effort = "easy" | "just_right" | "hard";
export const effortFor = (misses: number): Effort => (misses === 0 ? "easy" : misses <= 3 ? "just_right" : "hard");

/** The next problem relative to the last one. */
export type Difficulty = "easier" | "same" | "harder";
export const nextDifficulty = (e: Effort): Difficulty => (e === "easy" ? "harder" : e === "hard" ? "easier" : "same");

/** One remembered problem (kept on the child's device, sent with the next start). */
export interface PastProblem {
  skill: string;
  effort: Effort;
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
  /** Once done: how it went, to pitch the next problem. */
  effort?: Effort;
  mode: TutorMode;
  /** Problems still to do from the same homework (photo or paste). */
  moreOnSheet: number;
}
