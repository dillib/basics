/**
 * The one way to start signing in. Remembers the page (and, after a quiz, the
 * score) so people come back to where they were instead of the home page.
 */
const RETURN_KEY = "redirectAfterLogin";
const QUIZ_KEY = "claimQuizAfterLogin";

const store = (fn: (s: Storage) => string | null | void): string | null => {
  try { return fn(window.sessionStorage) ?? null; } catch { return null; /* storage blocked */ }
};

/** Only ever a page on this site. */
export const safePath = (p: string | null): string | null => (p && /^\/(?![/\\])/.test(p) && !p.startsWith("/api/") ? p : null);

export function signIn(quizId?: string) {
  const { pathname, search } = window.location;
  store((s) => {
    s.setItem(RETURN_KEY, pathname + search);
    if (quizId) s.setItem(QUIZ_KEY, quizId);
    else s.removeItem(QUIZ_KEY);
  });
  window.location.href = `/api/login${quizId ? "?from=quiz" : ""}`;
}

const take = (key: string) => store((s) => { const v = s.getItem(key); s.removeItem(key); return v; });
export const takeReturnPath = () => safePath(take(RETURN_KEY));
export const takeQuizToSave = () => take(QUIZ_KEY);
