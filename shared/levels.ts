// Audience levels for topic generation. The same title can be generated at
// different levels (Kids / Teens / Adults); each level is its own page/slug so
// they don't collide and each can rank on its own. Adults is the default and
// keeps the clean, un-suffixed slug (matching all pre-level topics).

export const LEVELS = ["kid", "teen", "adult"] as const;
export type Level = (typeof LEVELS)[number];

export const DEFAULT_LEVEL: Level = "adult";

export const LEVEL_LABELS: Record<Level, string> = {
  kid: "Kids",
  teen: "Teens",
  adult: "Adults",
};

// What the pickers say. The top level is named for its difficulty, so students
// know it's for them too. LEVEL_LABELS stays as is: titles and structured data use it.
export const LEVEL_CHOICES: Record<Level, string> = {
  ...LEVEL_LABELS,
  adult: "College & adults",
};

/** Shown under each choice, always. */
export const LEVEL_HINTS: Record<Level, string> = {
  kid: "Ages 6–10",
  teen: "Middle & high school",
  adult: "Full detail",
};

export function isLevel(v: unknown): v is Level {
  return typeof v === "string" && (LEVELS as readonly string[]).includes(v);
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// Adults keeps the base slug; other levels get a suffix so the same title can
// exist at multiple levels without clobbering each other.
export function buildTopicSlug(title: string, level: Level): string {
  const base = slugifyTitle(title);
  return level === "adult" ? base : `${base}-${level}`;
}
