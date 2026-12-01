import type { ClientTutorSession, Grade, Subject } from "@shared/kid-tutor";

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
export function loadPrefs(): { grade?: Grade; subject?: Subject; readAloud?: boolean } {
  try {
    return JSON.parse(localStorage.getItem(PREFS) || "{}");
  } catch {
    return {};
  }
}

export function savePrefs(p: { grade?: Grade; subject?: Subject; readAloud?: boolean }): void {
  try {
    localStorage.setItem(PREFS, JSON.stringify({ ...loadPrefs(), ...p }));
  } catch {}
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong. Please try again."), { code: data.code as string | undefined });
  return data as T;
}

/** Start a session. Throws with a message a child (or parent) can read. */
export async function startSession(input: { subject: Subject; grade: Grade; text?: string; image?: string; skill?: string }): Promise<ClientTutorSession> {
  const s = await call<ClientTutorSession>("/api/kid-tutor", input);
  remember({ id: s.id, title: s.title, subject: s.subject, createdAt: new Date().toISOString() });
  savePrefs({ grade: input.grade, subject: input.subject });
  return s;
}

export const getSession = (id: string) => call<ClientTutorSession>(`/api/kid-tutor/${encodeURIComponent(id)}`);
export const sendMessage = (id: string, text: string) => call<ClientTutorSession>(`/api/kid-tutor/${encodeURIComponent(id)}/message`, { text });
