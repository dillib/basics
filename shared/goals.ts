/**
 * The company goals the AI agents work toward (docs/GOALS.md). One place, so
 * the agent, the Admin page and the docs can't disagree.
 */
export const GOAL_IDS = ["proven", "returning", "found", "trusted"] as const;
export type GoalId = (typeof GOAL_IDS)[number];

export interface GoalDef {
  id: GoalId;
  title: string;
  /** Exactly what is counted. */
  measure: string;
  /** The agent that works on it, and what it does. */
  agent: string;
  better: "up" | "down";
  /** Smallest weekly target while numbers are small. A starting guess. */
  floor: number;
}

export const GOALS: GoalDef[] = [
  {
    id: "proven", title: "Learners who still know it a week later", better: "up", floor: 5,
    measure: "In the last 7 days: signed-in learners who answered a real question correctly 7 or more days after learning the idea",
    agent: "Goals agent: finds the lessons people answer worst on and proposes a rewrite",
  },
  {
    id: "returning", title: "Learners who come back", better: "up", floor: 10,
    measure: "Signed-in learners active in the last 7 days and also before that",
    agent: "Goals agent: proposes one change for you to approve",
  },
  {
    id: "found", title: "Lesson visits from search and AI assistants", better: "up", floor: 100,
    measure: "In the last 7 days: lesson page visits that came from a search engine or an AI assistant",
    agent: "Trending and refresh agents: add timely lessons and keep old ones current",
  },
  {
    id: "trusted", title: "Lessons readers say are wrong or out of date", better: "down", floor: 0,
    measure: "Right now: public lessons whose current version a reader marked inaccurate or outdated",
    agent: "Self-heal agent: checks each complaint nightly and fixes the ones that hold up",
  },
];

/** Next week's target: 10% better than last week, never under the floor. "down" goals always aim for the floor. */
export function weeklyTarget(goal: GoalDef, last: number | null): number {
  if (goal.better === "down") return goal.floor;
  return Math.max(goal.floor, Math.ceil(((last ?? 0) * 11) / 10));
}

export const onTarget = (goal: GoalDef, value: number, target: number) => (goal.better === "up" ? value >= target : value <= target);

export type ProposalStatus = "pending" | "approved" | "dismissed" | "done" | "failed";
export interface Proposal {
  id: string;
  goal: GoalId;
  /** improve_lesson: the agent does it once approved. idea: needs building. */
  kind: "improve_lesson" | "idea";
  topicId: string | null;
  topicTitle?: string | null;
  slug?: string | null;
  title: string;
  why: string;
  notes: string;
  evidence: { correct?: number; total?: number };
  /** Answers on the lesson since the change, to see if it worked. */
  after?: { correct: number; total: number } | null;
  status: ProposalStatus;
  result: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface GoalsOverview {
  goals: (GoalDef & { value: number; target: number; history: { week: string; value: number }[] })[];
  proposals: Proposal[];
}
