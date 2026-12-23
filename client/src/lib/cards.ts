import { useSyncExternalStore } from "react";
import { afterCheck, canGrow, caught, isReady, type CreatureStep, type Growth } from "@shared/worksheets-data/grow";

/**
 * The worksheet cards a learner has won, with 1 to 3 stars each, and how far
 * each creature has grown. Kept only on this device: no account. All we are
 * sent is a "one more caught / grown" tick, with nothing about who or which.
 */
export type Stars = 1 | 2 | 3;
export type Cards = Record<string, Stars>;
type Growths = Record<string, Growth>;

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** One saved object. Falls back to memory when storage is blocked. */
function store<T>(key: string, valid: (v: any) => boolean) {
  const none: Record<string, T> = {};
  let raw: string | null | undefined, now = none;
  const parse = (text: string | null): Record<string, T> => {
    try {
      const saved = JSON.parse(text ?? "{}");
      if (!saved || typeof saved !== "object" || Array.isArray(saved)) return none;
      return Object.fromEntries(Object.entries(saved).filter(([, v]) => valid(v))) as Record<string, T>;
    } catch { return none; }
  };
  const get = () => {
    try {
      const text = localStorage.getItem(key);
      if (text !== raw) { raw = text; now = parse(text); }
    } catch { /* storage blocked: kept until the page closes */ }
    return now;
  };
  const set = (slug: string, v: T) => {
    now = { ...get(), [slug]: v };
    try { const text = JSON.stringify(now); localStorage.setItem(key, text); raw = text; } catch { /* as above */ }
  };
  return { get, set, none };
}

const cards = store<Stars>("bt-cards", (n) => n === 1 || n === 2 || n === 3);
const growths = store<Growth>("bt-growth", (g) => !!g && [1, 2, 3].includes(g.form) && (g.form === 3 ? g.due === null : Number.isFinite(g.due)));

/** Never waits, never fails, and carries no cookies. */
function count(step: CreatureStep) {
  try {
    void fetch("/api/worksheets/steps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step }), credentials: "omit", keepalive: true }).catch(() => {});
  } catch { /* counting is a bonus */ }
}

export const getCards = (): Cards => cards.get();

/** How far a won creature has grown, or null if it isn't won or can't grow yet. Cards won before growing existed are ready now. */
export function growthOf(slug: string): Growth | null {
  if (!canGrow(slug) || !getCards()[slug]) return null;
  return growths.get()[slug] ?? { form: 1, due: 0 };
}

export const readyToGrow = (slug: string, now = Date.now()) => { const g = growthOf(slug); return !!g && isReady(g, now); };

/** Keep the best result for a sheet. Says whether the card is new or gained a star. */
export function winCard(slug: string, stars: Stars, now = Date.now()): "new" | "better" | "same" {
  const had = getCards()[slug] ?? 0;
  if (stars <= had) return "same";
  if (!had && canGrow(slug)) { growths.set(slug, caught(now)); count("creature_caught"); }
  cards.set(slug, stars);
  changed();
  return had ? "better" : "new";
}

/** Record a growing check. Null if the creature wasn't ready, so a check never counts twice. */
export function growCard(slug: string, right: number, now = Date.now()): { grew: boolean; growth: Growth } | null {
  const before = growthOf(slug);
  if (!before || !isReady(before, now)) return null;
  const growth = afterCheck(before, right, now), grew = growth.form > before.form;
  growths.set(slug, growth);
  count(grew ? "grow_passed" : "grow_missed");
  changed();
  return { grew, growth };
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  window.addEventListener("storage", f);
  return () => { listeners.delete(f); window.removeEventListener("storage", f); };
};

/** The cards won. Read growthOf() alongside it: this re-renders when either changes. */
export function useCards(): Cards {
  useSyncExternalStore(subscribe, growths.get, () => growths.none);
  return useSyncExternalStore(subscribe, cards.get, () => cards.none);
}
