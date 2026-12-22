import { DEFAULT_LEVEL, isLevel, type Level } from "@shared/levels";

/** The level this reader picked last, on this device only. */
const KEY = "lesson:level";

export function loadLevel(): Level {
  try {
    const v = localStorage.getItem(KEY);
    return isLevel(v) ? v : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL;
  }
}

export function saveLevel(level: Level): void {
  try { localStorage.setItem(KEY, level); } catch { /* private mode: just not remembered */ }
}
