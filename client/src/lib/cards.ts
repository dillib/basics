import { useSyncExternalStore } from "react";

/**
 * The worksheet cards a learner has won, with 1 to 3 stars each. Kept only on
 * this device: no account, nothing sent to us.
 */
export type Stars = 1 | 2 | 3;
export type Cards = Record<string, Stars>;

const KEY = "bt-cards";
const listeners = new Set<() => void>();
const NONE: Cards = {};
let raw: string | null | undefined;
let cards: Cards = NONE;

function parse(text: string | null): Cards {
  try {
    const saved = JSON.parse(text ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return NONE;
    return Object.fromEntries(Object.entries(saved).filter(([, n]) => n === 1 || n === 2 || n === 3)) as Cards;
  } catch { return NONE; }
}

export function getCards(): Cards {
  try {
    const now = localStorage.getItem(KEY);
    if (now !== raw) { raw = now; cards = parse(now); }
  } catch { /* storage blocked: cards last until the page closes */ }
  return cards;
}

/** Keep the best result for a sheet. Says whether the card is new or gained a star. */
export function winCard(slug: string, stars: Stars): "new" | "better" | "same" {
  const had = getCards()[slug] ?? 0;
  if (stars <= had) return "same";
  cards = { ...getCards(), [slug]: stars };
  try { raw = JSON.stringify(cards); localStorage.setItem(KEY, raw); } catch { raw = undefined; }
  listeners.forEach((f) => f());
  return had ? "better" : "new";
}

export function useCards(): Cards {
  return useSyncExternalStore((f) => {
    listeners.add(f);
    window.addEventListener("storage", f);
    return () => { listeners.delete(f); window.removeEventListener("storage", f); };
  }, getCards, () => NONE);
}
