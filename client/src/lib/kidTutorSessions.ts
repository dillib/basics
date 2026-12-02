import type { ClientTutorSession, Difficulty, Effort, Grade, Interest, PastProblem, Subject, TutorMode } from "@shared/kid-tutor";

/** Recent tutoring sessions on this device (no account needed). */

export interface SavedSession {
  id: string;
  title: string;
  subject: Subject;
  createdAt: string;
}

const KEY = "kidtutor:sessions";
const PREFS = "kidtutor:prefs";
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // sessions expire on the server after 30 days

export function loadSessions(): SavedSession[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as SavedSession[];
    return Array.isArray(raw) ? raw.filter((s) => s?.id && Date.now() - Date.parse(s.createdAt) < TTL_MS) : [];
  } catch {
    return [];
  }
}

function remember(s: SavedSession): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([s, ...loadSessions().filter((x) => x.id !== s.id)].slice(0, 20)));
  } catch {}
}

/** Last grade and subject, so the child doesn't pick them every time. */
type Prefs = { grade?: Grade; subject?: Subject; readAloud?: boolean; interests?: Interest[] };

export function loadPrefs(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(PREFS) || "{}");
  } catch {
    return {};
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify({ ...loadPrefs(), ...p }));
  } catch {}
}

// -- What the tutor remembers about this child: on this device only ----------

const HISTORY = "kidtutor:history";

interface Remembered extends PastProblem {
  id: string;
  subject: Subject;
  at: string;
}

function loadHistory(): Remembered[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY) || "[]") as Remembered[];
    return Array.isArray(raw) ? raw.filter((h) => h?.id && Date.now() - Date.parse(h.at) < TTL_MS * 3) : [];
  } catch {
    return [];
  }
}

/** Remember how a finished problem went (once per session). */
export function rememberFinished(s: { id: string; subject: Subject; skill: string; effort: Effort }): void {
  try {
    const rest = loadHistory().filter((h) => h.id !== s.id);
    localStorage.setItem(HISTORY, JSON.stringify([{ id: s.id, subject: s.subject, skill: s.skill, effort: s.effort, at: new Date().toISOString() }, ...rest].slice(0, 30)));
  } catch {}
}

/** Recent problems in this subject, newest first, for the tutor's memory. */
export function recentProblems(subject: Subject): PastProblem[] {
  return loadHistory().filter((h) => h.subject === subject).slice(0, 5).map(({ skill, effort }) => ({ skill, effort }));
}

/** Forget everything on this device (sessions list, history, likes). */
export function forgetEverything(): void {
  try {
    for (const k of [KEY, PREFS, HISTORY, HW_PREFS]) localStorage.removeItem(k);
  } catch {}
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong. Please try again."), { code: data.code as string | undefined });
  return data as T;
}

/** Start a session. Throws with a message a child (or parent) can read. */
export async function startSession(input: { subject: Subject; grade: Grade; text?: string; image?: string; skill?: string; difficulty?: Difficulty; mode?: TutorMode }): Promise<ClientTutorSession> {
  const s = await call<ClientTutorSession>("/api/kid-tutor", { ...input, interests: loadPrefs().interests ?? [], history: recentProblems(input.subject) });
  remember({ id: s.id, title: s.title, subject: s.subject, createdAt: new Date().toISOString() });
  // Each page remembers its own grade and subject (homework is K-12, the kids' tutor K-8).
  if (input.mode === "homework") saveHomeworkPrefs({ grade: input.grade, subject: input.subject });
  else savePrefs({ grade: input.grade, subject: input.subject });
  return s;
}

/** The next problem from the same homework. */
export async function nextProblem(id: string): Promise<ClientTutorSession> {
  const s = await call<ClientTutorSession>(`/api/kid-tutor/${encodeURIComponent(id)}/next`, {});
  remember({ id: s.id, title: s.title, subject: s.subject, createdAt: new Date().toISOString() });
  return s;
}

const HW_PREFS = "kidtutor:homework";
export function loadHomeworkPrefs(): { grade?: Grade; subject?: Subject } {
  try {
    return JSON.parse(localStorage.getItem(HW_PREFS) || "{}");
  } catch {
    return {};
  }
}
function saveHomeworkPrefs(p: { grade?: Grade; subject?: Subject }): void {
  try {
    localStorage.setItem(HW_PREFS, JSON.stringify(p));
  } catch {}
}

export const getSession = (id: string) => call<ClientTutorSession>(`/api/kid-tutor/${encodeURIComponent(id)}`);
export const sendMessage = (id: string, text: string) => call<ClientTutorSession>(`/api/kid-tutor/${encodeURIComponent(id)}/message`, { text });
