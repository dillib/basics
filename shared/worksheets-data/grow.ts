/**
 * Growing a creature. Catching it shows a learner can do the skill today;
 * it only grows when they can still do it days later, so growing is spaced
 * practice. Nothing is ever lost: a miss just means trying again tomorrow.
 */
export type Form = 1 | 2 | 3;
/** `due` is when it can next grow (ms); null when fully grown. */
export interface Growth { form: Form; due: number | null }

export const GROW_QUESTIONS = 5;
export const GROW_PASS = 4;
/** Days to wait before growing into form 2, and then form 3. */
export const GROW_WAIT = { 1: 3, 2: 14 } as const;
export const FORM_NAMES: Record<Form, string> = { 1: "Small", 2: "Bigger", 3: "Fully grown" };

/** The new fact each growing creature tells in its second and third form. A slug in here can grow. */
export const GROWN_FACTS: Record<string, readonly [string, string]> = {
  "kindergarten-counting": ["Zero is a number too. It means there are none.", "You can count things in any order. The total stays the same."],
  "kindergarten-comparing-numbers": ["Match two groups up one by one. No leftovers means they are equal.", "When you count up, bigger numbers always come later."],
  "kindergarten-addition": ["Add zero and nothing changes.", "0 + 5, 1 + 4 and 2 + 3 all make 5."],
  "kindergarten-subtraction": ["Take away everything and you have zero.", "Subtracting undoes adding. 3 + 2 = 5, so 5 − 2 = 3."],
  "kindergarten-shapes": ["Stand a square on its corner and it is still a square.", "Honeycomb is made of hexagons, shapes with six sides."],
  "grade-1-addition-subtraction": ["Doubles help: 6 + 7 is just 6 + 6 and one more.", "There are 21 ways to make 20, from 0 + 20 all the way to 20 + 0."],
  "grade-1-place-value": ["One ten and ten ones are the same amount.", "Swap the digits of 12 and you get 21. That is 9 more!"],
  "grade-1-telling-time": ["At half past, the short hand sits halfway between two numbers.", "The long hand goes all the way around 24 times a day."],
  "grade-1-word-problems": ["“How many more” is asking for the difference.", "Some problems have extra numbers you don't need."],
  "grade-1-number-patterns": ["Ten more changes the tens and leaves the ones alone.", "After 99 comes 100, the first number with three digits."],
  "grade-2-addition-subtraction": ["To take away 19, take away 20 and put 1 back.", "Add every number from 1 to 10 and you get 55."],
  "grade-2-place-value": ["The 0 in 305 matters. Without it you get 35.", "Ten hundreds make one thousand."],
  "grade-2-telling-time": ["The long hand takes 5 minutes to get from one number to the next.", "There are 168 hours in a week."],
  "grade-2-money": ["4 quarters, 10 dimes or 20 nickels all make one dollar.", "“Cent” comes from the Latin word for a hundred."],
  "grade-2-arrays-skip-counting": ["Count by fives and every number ends in 5 or 0.", "An even number of things can always stand in two equal rows."],
};

export const canGrow = (slug: string) => slug in GROWN_FACTS;

/** Midnight on the reader's own clock, so "tomorrow" is ready at breakfast. */
export function daysFrom(now: number, days: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

export const caught = (now: number): Growth => ({ form: 1, due: daysFrom(now, GROW_WAIT[1]) });
export const isReady = (g: Growth, now: number) => g.due !== null && g.due <= now;

/** After a growing check. Not ready means nothing changes. */
export function afterCheck(g: Growth, right: number, now: number): Growth {
  if (!isReady(g, now)) return g;
  if (right < GROW_PASS) return { ...g, due: daysFrom(now, 1) };
  return g.form === 1 ? { form: 2, due: daysFrom(now, GROW_WAIT[2]) } : { form: 3, due: null };
}

/** "Ready to grow", "Grows tomorrow", "Grows in 3 days" or "Fully grown". */
export function growthNote(g: Growth, now: number): string {
  if (g.due === null) return FORM_NAMES[3];
  if (isReady(g, now)) return "Ready to grow";
  const days = Math.max(1, Math.round((g.due - daysFrom(now, 0)) / 86_400_000));
  return days === 1 ? "Can grow tomorrow" : `Can grow in ${days} days`;
}

/** The three moments we count, as daily totals with nothing about who. */
export const CREATURE_STEPS = ["creature_caught", "grow_missed", "grow_passed"] as const;
export type CreatureStep = (typeof CREATURE_STEPS)[number];
