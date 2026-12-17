import express, { type Express, type Request, type Response } from "express";
import { checkRequest, lint } from "../safety";
import { formLimiter, kidTutorLimiter, kidTutorStartLimiter } from "../security";
import { KID_TUTOR_LIMITS, isGrade, isInterest, isSubject, type Difficulty, type PastProblem, type TutorMessage, type TutorMode } from "@shared/kid-tutor";
import { makePlan } from "./plan";
import { newState, nextState, tutorTurn } from "./turn";
import { createSession, getSession, saveTurn, toClient } from "./store";
import { claimSummarySlot, isEmail, summaryEmail, summaryEmailReady } from "./summary-email";

const EXPIRED = "This tutoring session has ended or doesn't exist.";
const IMAGE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const KEEP_OUT = "I can only help with schoolwork. What are you working on in math, reading or writing?";

/** Express 4 doesn't catch async errors: without this a failed request hangs. */
const safe = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
  fn(req, res).catch((err) => {
    console.error("[KidTutor] request failed:", (err as Error)?.message);
    if (!res.headersSent) res.status(500).json({ message: "Something went wrong. Please try again." });
  });
};

/**
 * Past problems come from our own earlier replies, kept on the child's
 * device, but the request can be edited: clip them and keep only clean ones.
 */
export function parseHistory(v: unknown): PastProblem[] {
  if (!Array.isArray(v)) return [];
  const out: PastProblem[] = [];
  for (const h of v.slice(0, 10)) {
    const r = h as { skill?: unknown; effort?: unknown };
    if (typeof r?.skill !== "string" || !["easy", "just_right", "hard"].includes(r.effort as string)) continue;
    const skill = r.skill.replace(/["\r\n]/g, " ").trim().slice(0, 80);
    const found = lint(skill);
    if (skill && !found.explicit.length && !found.profanity.length) out.push({ skill, effort: r.effort as PastProblem["effort"] });
  }
  return out.slice(0, 5);
}

/**
 * Anything a student types: word lists, then the model check. Grades K-5 get
 * the stricter kid check; older students the general one, so ordinary
 * biology or history homework isn't refused.
 */
async function blocked(text: string, grade: number): Promise<boolean> {
  const found = lint(text);
  if (found.explicit.length || found.profanity.length) return true;
  return !(await checkRequest(text.slice(0, 2000), { level: grade <= 5 ? "kid" : "teen", kind: "tutor" })).allowed;
}

export function registerKidTutorRoutes(app: Express): void {
  // One optional homework photo (shrunk in the browser). It's read once to
  // make the plan and never stored.
  app.post("/api/kid-tutor", express.json({ limit: "4mb" }), kidTutorStartLimiter, safe(async (req, res) => {
    const { subject, grade } = req.body ?? {};
    if (!isSubject(subject)) return res.status(422).json({ message: "Pick math, reading or writing." });
    if (!isGrade(grade)) return res.status(422).json({ message: "Pick a grade." });
    const text = typeof req.body?.text === "string" ? req.body.text.slice(0, KID_TUTOR_LIMITS.startChars) : "";
    const skill = typeof req.body?.skill === "string" ? req.body.skill.slice(0, 80) : undefined;
    const image = typeof req.body?.image === "string" ? req.body.image : undefined;
    const interests = (Array.isArray(req.body?.interests) ? req.body.interests : []).filter(isInterest).slice(0, 3);
    const difficulty = (["easier", "same", "harder"] as const).find((d) => d === req.body?.difficulty) as Difficulty | undefined;
    const history = parseHistory(req.body?.history);
    if (image && !IMAGE.test(image)) return res.status(422).json({ message: "That photo couldn't be read. Try a PNG or JPG." });
    const mode: TutorMode = req.body?.mode === "homework" ? "homework" : "tutor";
    if ((text.trim() && await blocked(text, grade)) || (skill && await blocked(skill, grade))) return res.status(422).json({ message: KEEP_OUT });

    const made = await makePlan({ subject, grade, text, image, skill, difficulty, interests, history });
    // Only problems the student gave us carry on to "next problem".
    const plan = made && { ...made, mode, others: text.trim() || image ? made.others : [] };
    if (!plan) {
      // "notProblem": the page offers a lesson on what they typed instead.
      return text.trim() || image
        ? res.status(422).json({ code: "not_problem", message: `That doesn't look like ${subject === "math" ? "a math problem" : subject === "reading" ? "something to read" : "a writing task"}. Type the question from your homework, or tap "Pick one for me".` })
        : res.status(422).json({ message: "I couldn't get a problem ready just now. Please try again." });
    }
    const messages: TutorMessage[] = [{ role: "tutor", text: plan.opening }];
    const id = await createSession({ subject, grade, plan, state: newState(), messages });
    res.json(toClient({ id, subject, grade, plan, state: newState(), messages }));
  }));

  // The next problem from the same homework. The remaining problems were read
  // and safety-checked with the first, and stay on the server.
  app.post("/api/kid-tutor/:id/next", kidTutorStartLimiter, safe(async (req, res) => {
    const s = await getSession(String(req.params.id).slice(0, 40));
    if (!s) return res.status(404).json({ message: EXPIRED });
    const [next, ...rest] = s.plan.others ?? [];
    if (!next) return res.status(409).json({ message: "That was the last problem. Great work!" });
    const made = await makePlan({ subject: s.subject, grade: s.grade, text: next });
    if (!made) return res.status(422).json({ message: "I couldn't read the next problem. Try typing it in." });
    const plan = { ...made, mode: s.plan.mode, others: rest };
    const messages: TutorMessage[] = [{ role: "tutor", text: plan.opening }];
    const id = await createSession({ subject: s.subject, grade: s.grade, plan, state: newState(), messages });
    res.json(toClient({ id, subject: s.subject, grade: s.grade, plan, state: newState(), messages }));
  }));

  app.get("/api/kid-tutor/:id", safe(async (req, res) => {
    const s = await getSession(String(req.params.id).slice(0, 40));
    if (!s) return res.status(404).json({ message: EXPIRED });
    res.json(toClient(s));
  }));

  // "Email this to a parent" once a session is finished. The address is
  // used for this one email and not stored (see summary-email.ts).
  app.post("/api/kid-tutor/:id/summary", formLimiter, safe(async (req, res) => {
    if (!summaryEmailReady()) return res.status(503).json({ message: "Email summaries aren't available yet." });
    const email = req.body?.email;
    if (!isEmail(email)) return res.status(422).json({ message: "Enter a valid email address." });
    const s = await getSession(String(req.params.id).slice(0, 40));
    if (!s) return res.status(404).json({ message: EXPIRED });
    const client = toClient(s);
    if (client.status !== "done" || !client.recap) return res.status(409).json({ message: "Finish the problem first, then you can send the summary." });
    if (!(await claimSummarySlot(s.id))) return res.status(429).json({ message: "This summary has already been sent a few times." });
    const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
    const { subject, html } = summaryEmail(client, base);
    const { sendEmail } = await import("../email");
    await sendEmail({ to: email.trim(), subject, html });
    res.json({ sent: true });
  }));

  app.post("/api/kid-tutor/:id/message", kidTutorLimiter, safe(async (req, res) => {
    const s = await getSession(String(req.params.id).slice(0, 40));
    if (!s) return res.status(404).json({ message: EXPIRED });
    const text = typeof req.body?.text === "string" ? req.body.text.trim().slice(0, KID_TUTOR_LIMITS.messageChars) : "";
    if (!text) return res.status(422).json({ message: "Type or say something first." });
    if (s.state.done) return res.status(409).json({ message: "You finished this one! Start another to keep going." });
    if (s.state.turns >= KID_TUTOR_LIMITS.turns) return res.status(409).json({ message: "That's a long session! Take a break, then start a new one." });

    const child: TutorMessage = { role: "child", text };
    let reply: TutorMessage;
    let state = s.state;
    if (await blocked(text, s.grade)) {
      reply = { role: "tutor", text: "Let's keep our chat about the problem. Where were we?" };
      state = { ...state, turns: state.turns + 1 };
    } else {
      const out = await tutorTurn(s.subject, s.grade, s.plan, s.state, s.messages, text);
      reply = { role: "tutor", text: out.say };
      state = nextState(s.state, s.plan, out);
    }
    const messages = [...s.messages, child, reply];
    if (!(await saveTurn(s.id, s.state.turns, state, messages))) {
      return res.status(409).json({ message: "Hold on, I'm still answering your last message." });
    }
    res.json(toClient({ ...s, state, messages }));
  }));
}
