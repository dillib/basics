/**
 * "Email this to a parent": after a tutor session ends, a grown-up can send
 * themselves a short summary. The address is used once to send it and is not
 * stored. Each session can send at most SUMMARY_LIMIT summaries.
 *
 * Only offered when real email is set up: Resend's sandbox sender
 * (onboarding@resend.dev) only delivers to the Resend account owner, so
 * without a verified sending domain parents would never get it.
 */
import { sql } from "drizzle-orm";
import { SUBJECT_LABELS, gradeName, type ClientTutorSession } from "@shared/kid-tutor";

export const SUMMARY_LIMIT = 3;

const getDb = async () => (await import("../db")).db;

export function summaryEmailReady(): boolean {
  const from = process.env.RESEND_FROM_EMAIL?.trim() ?? "";
  return !!process.env.RESEND_API_KEY && !!from && !/resend\.dev/i.test(from);
}

export function isEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const EFFORT_LINE: Record<string, string> = {
  easy: "It came easily, so a harder problem next time is a good idea.",
  just_right: "It was a good level of challenge.",
  hard: "It was a real stretch, and they kept going.",
};

export function summaryEmail(s: ClientTutorSession, baseUrl: string): { subject: string; html: string } {
  const what = `${SUBJECT_LABELS[s.subject] ?? s.subject}, ${gradeName(s.grade)}`;
  const again = `${baseUrl}/?tab=${s.mode === "homework" ? "homework" : "tutor"}`;
  const subject = `How it went: ${s.title}`.slice(0, 120);
  const html = `<!doctype html><html><body style="margin:0;background:#F5F1E9;font-family:Arial,Helvetica,sans-serif;color:#0F1E33;">
  <div style="max-width:560px;margin:0 auto;padding:28px 20px;">
    <p style="font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#8a6d1f;margin:0 0 6px;">BasicsTutor · ${s.mode === "homework" ? "Homework help" : "Tutor"} summary</p>
    <h1 style="font-size:22px;margin:0 0 16px;">${esc(s.title)}</h1>
    <div style="background:#fff;border:1px solid #e6dfd2;border-radius:12px;padding:18px 20px;">
      <p style="margin:0 0 10px;color:#555;font-size:14px;">${esc(what)} · Skill: ${esc(s.skill)} · ${s.stepsDone} of ${s.steps} steps</p>
      <p style="margin:0 0 10px;font-size:15px;line-height:1.6;">${esc(s.recap ?? "")}</p>
      ${s.effort ? `<p style="margin:0;font-size:15px;line-height:1.6;">${esc(EFFORT_LINE[s.effort] ?? "")}</p>` : ""}
    </div>
    <p style="font-size:15px;line-height:1.6;margin:20px 0;">The tutor guided with questions and hints instead of giving the answer, so the work was theirs.</p>
    <p style="margin:0 0 28px;"><a href="${esc(again)}" style="display:inline-block;background:#0F1E33;color:#F5F1E9;text-decoration:none;padding:12px 20px;border-radius:999px;font-size:15px;">Practice another one</a></p>
    <p style="color:#888;font-size:12px;line-height:1.6;border-top:1px solid #e6dfd2;padding-top:12px;margin:0;">
      Someone asked us to send this summary to this address at the end of a BasicsTutor session. We used your address only to send this one email and did not save it. You won't get anything else from us.
    </p>
  </div>
</body></html>`;
  return { subject, html };
}

/** Count one more summary for this session; false once the limit is reached. */
export async function claimSummarySlot(id: string): Promise<boolean> {
  const db = await getDb();
  const r = await db.execute(sql`
    UPDATE kid_tutor_sessions
    SET state = jsonb_set(state, '{summaries}', to_jsonb(COALESCE((state->>'summaries')::int, 0) + 1))
    WHERE id = ${id} AND COALESCE((state->>'summaries')::int, 0) < ${SUMMARY_LIMIT}`);
  return (r.rowCount ?? 0) > 0;
}
