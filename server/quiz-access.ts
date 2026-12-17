/**
 * Who can start a quiz on a lesson. Mirrors /api/user/can-access-topic, which
 * the lesson page uses to decide whether to show the "Start Quiz" button:
 *
 * - Free launch mode (monetization off): everyone, signed in or not.
 * - Sample lessons: everyone.
 * - Otherwise (monetization on): signed-in users only, as before.
 *
 * Before this, the quiz endpoint required sign-in for every non-sample lesson
 * even in free launch mode, so signed-out visitors saw "Start Quiz" on new
 * lessons and then "Could not load quiz" (the server answered 401).
 */
export function canStartQuiz(
  monetizationEnabled: boolean,
  topic: { isSample?: boolean | null },
  userId: string | null | undefined,
): boolean {
  if (!monetizationEnabled) return true;
  if (topic.isSample) return true;
  return !!userId;
}
