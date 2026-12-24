import type { Express, Request, Response, NextFunction } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./auth";
import { generateQuizQuestions, generateTutorResponse } from "./ai";
import { canStartQuiz } from "./quiz-access";
import { generateQuickTopic } from "./fastAI";
import { processGenerationJob } from "./generation";
import { getUncachableStripeClient } from "./stripeClient";
import type { ReviewSchedule } from "@shared/schema";
import { decideProposal, goalsOverview } from "./goals";
import { type AuthenticatedRequest, type StripeWebhookRequest } from "./types";
import { handleError, Errors, AppError } from "./errors";
import {
  validate,
  SupportRequestSchema,
  QuizAnswerSchema,
  TopicGenerateSchema,
  TopicUpdateSchema,
  MessageSchema,
  SupportRequestUpdateSchema,
  WaitlistSchema,
  TutorMessageSchema,
  ReviewGradeSchema,
  ReviewAnswerSchema,
  ProposalDecisionSchema,
  ProgressUpdateSchema,
  TopicFeedbackSchema,
  TopicViewSchema,
  TopicIntakeSchema,
} from "./validation";
import { decideIntake, semanticSuggestions, findExistingLesson } from "./intake";
import { checkRequest } from "./safety";
import { spendSummary } from "./ai-spend";
import { moderationOf, isBlocked } from "./moderation";
import { classifyVisit } from "./traffic";
import { countVisit, visitSummary } from "./visits";
import { buildPinFeed } from "./pins";
import { CREATURE_STEPS } from "@shared/worksheets-data/grow";
import { createHash } from "crypto";
import { restoreTopicVersion } from "./topic-content";
import { selectHealCandidates } from "./self-heal";
import { applySm2, nextMasteryScore, MASTERED_THRESHOLD } from "./spaced-repetition";
import { daysSince, getCheckQuestion, getLearnerMemory, markCheck, memoryOrEmpty, needsCheck, saveCheck, shakyIn, tutorNote } from "./learning";
import { verifyUnsubscribe } from "./email-unsubscribe";
import { buildTopicSlug } from "@shared/levels";
import { config } from "./config";
import { accessFor, isOwnerEmail } from "./admin-access";
import { adminListQuery } from "./admin-query";
import { claimQuiz, countStep, creatureSummary, signupSummary } from "./signup";
import { merchSummary, saveMerchRequest } from "./merch";
import { merchRequestError } from "@shared/merch";
import { registerTestPrepRoutes } from "./test-prep/routes";
import { registerKidTutorRoutes } from "./kid-tutor/routes";
import { summaryEmailReady } from "./kid-tutor/summary-email";
import { testPrepSummary } from "./test-prep/store";
import { photosLimiter, lessonAskLimiter, deepDiveLimiter, aiLimiter, quickSearchLimiter, formLimiter, tutorLimiter, feedbackLimiter, viewLimiter, clientIp } from "./security";
import { publicBaseUrl, buildSitemap, buildLlmsTxt, buildLlmsFullTxt, buildRobotsTxt, indexableHubPaths } from "./seo";
import { WORKSHEETS } from "@shared/worksheets";
import { INDEXNOW_KEY } from "./indexnow";
import { computeMonthlyMasteryStats, currentMonthRange } from "./mastery";
import { canAccessVisuals, getOrCreateScene } from "./visuals";
import { getOrCreateDeepDive, getStoredDeepDive } from "./deep-dive";
import { answerQuestion, getFaq, rateAnswer, saveQuestion } from "./lesson-qa";
import { getOrFindPhotos, getStoredPhotos, reportPhoto } from "./photos";
import { spendLevel } from "./ai-spend";
import { LESSON_QA_LIMITS } from "@shared/lesson-qa";
import { renderTopicOgImage } from "./og-image";
import { withLessonSummary } from "./lesson-summaries";
import { withLessonSources } from "./lesson-sources";
import Stripe from "stripe";

// Crawlers, link unfurlers, and uptime checks -- not readers.
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|quora link|whatsapp|telegram|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python-requests|axios|node-fetch|go-http/i;

const isProUser = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.claims?.sub;
    if (!userId) throw Errors.unauthorized();

    const user = await storage.getUser(userId);
    if (!user || user.plan !== "pro") {
      throw Errors.forbidden("Pro subscription required for this feature");
    }
    if (user.proExpiresAt && new Date(user.proExpiresAt) < new Date()) {
      throw Errors.forbidden("Your Pro subscription has expired. Please renew to continue using Pro features.");
    }
    next();
  } catch (error) {
    handleError(error, res, 'Pro User Check');
  }
};

// Gates the AI Tutor: during free/early-access mode (monetizationEnabled=false)
// any signed-in user gets it, matching the "sign-in for extras" model used for
// the mind map. Once monetization is turned on, it becomes Pro-only.
const requireTutorAccess = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.claims?.sub;
    if (!userId) throw Errors.unauthorized();

    if (!config.features.monetizationEnabled) return next();

    const user = await storage.getUser(userId);
    if (!user || user.plan !== "pro") {
      throw Errors.forbidden("Pro subscription required for the AI Tutor");
    }
    if (user.proExpiresAt && new Date(user.proExpiresAt) < new Date()) {
      throw Errors.forbidden("Your Pro subscription has expired. Please renew to continue using the AI Tutor.");
    }
    next();
  } catch (error) {
    handleError(error, res, 'Tutor Access Check');
  }
};

// Adds principles to a user's spaced-repetition queue, first review due
// tomorrow. Idempotent: ensureReviewsScheduled skips any principle already
// tracked, so re-learning never wipes an in-progress review streak.
async function scheduleReviews(userId: string, topicId: string, principleIds: string[]): Promise<void> {
  if (principleIds.length === 0) return;
  const dueTomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await storage.ensureReviewsScheduled(
    principleIds.map((principleId) => ({
      userId,
      topicId,
      principleId,
      dueAt: dueTomorrow,
      easeFactor: 250,
      interval: 1,
      repetitions: 0,
      status: "pending",
    })),
  );
}

/** A finished quiz counts towards the learner's progress and starts their reviews. */
async function recordQuizResult(userId: string, topicId: string, score: number): Promise<void> {
  const current = await storage.getProgress(userId, topicId);
  const principles = await storage.getPrinciplesByTopic(topicId);
  await storage.upsertProgress({
    userId,
    topicId,
    principlesCompleted: current?.principlesCompleted || principles.length,
    totalPrinciples: principles.length,
    quizzesTaken: (current?.quizzesTaken || 0) + 1,
    bestScore: Math.max(score, current?.bestScore || 0),
    completedAt: score >= config.quiz.passingScore ? new Date() : null,
  });
  // Completing a quiz means you've engaged with the whole topic -> add all its
  // principles to your spaced-repetition queue (no-op for any already
  // scheduled). This is what populates the "come back tomorrow" loop.
  await scheduleReviews(userId, topicId, principles.map((p) => p.id));
}

const learnerId = (req: Request) => (req as AuthenticatedRequest).user.claims.sub;

// Moves a review forward after an answer: next due date (SM-2) and mastery score.
async function gradeReview(review: ReviewSchedule, quality: number) {
  // SM-2: decide the next interval/ease from how well it was recalled.
  const next = applySm2(
    {
      easeFactor: review.easeFactor ?? 250,
      interval: review.interval ?? 1,
      repetitions: review.repetitions ?? 0,
    },
    quality,
  );
  await storage.updateReviewSchedule(review.id, {
    easeFactor: next.easeFactor,
    interval: next.interval,
    repetitions: next.repetitions,
    dueAt: next.dueAt,
    status: 'pending',
  });

  // Roll the principle's mastery score forward.
  const existingMastery = await storage.getPrincipleMastery(review.userId, review.principleId);
  await storage.upsertPrincipleMastery({
    userId: review.userId,
    principleId: review.principleId,
    topicId: review.topicId,
    masteryScore: nextMasteryScore(existingMastery?.masteryScore ?? 0, quality),
    timesReviewed: (existingMastery?.timesReviewed ?? 0) + 1,
    timesCorrect: (existingMastery?.timesCorrect ?? 0) + (quality >= 3 ? 1 : 0),
    lastReviewedAt: new Date(),
  });
  return next;
}

const isAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthenticatedRequest).user?.claims?.sub;
    if (!userId) throw Errors.unauthorized();

    const access = await accessFor(userId);
    if (!access.isAdmin) {
      throw Errors.forbidden("Admin access required");
    }
    next();
  } catch (error) {
    handleError(error, res, 'Admin Check');
  }
};

/** Is this request from a signed-in admin? (For admin-only views on public routes.) */
async function isAdminRequest(req: Request): Promise<boolean> {
  const userId = (req as AuthenticatedRequest).user?.claims?.sub;
  if (!userId) return false;
  return (await accessFor(userId)).isAdmin;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  setupAuth(app);

  // -- TEST PREP (server/test-prep): paste questions, learn the concepts --
  registerTestPrepRoutes(app);

  // -- KID TUTOR (server/kid-tutor): one-on-one reading, writing and math, K-8 --
  registerKidTutorRoutes(app);

  // -- STRIPE WEBHOOK --
  app.post('/api/stripe/webhook', async (req: StripeWebhookRequest, res) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!sig || !webhookSecret) {
      console.error("Missing signature or webhook secret");
      return res.status(400).send(`Webhook Error: Missing config`);
    }

    let event: Stripe.Event;
    const stripe = await getUncachableStripeClient();

    try {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
      console.error(`Webhook signature verification failed.`, err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
      if (event.type === 'checkout.session.completed') {
          const session = event.data.object as Stripe.Checkout.Session;
          await handleCheckoutSessionCompleted(session);
      }
      res.json({ received: true });
    } catch (error) {
       console.error("Error processing webhook:", error);
       res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
    const metadata = session.metadata || {};
    const userId = metadata.userId;
    
    if (!userId) return;

    if (metadata.type === 'topic_purchase' && metadata.topicId) {
      const existing = await storage.getTopicPurchase(userId, metadata.topicId);
      
      if (existing) {
         await storage.updateTopicPurchase(existing.id, {
           status: 'completed',
           stripePaymentIntentId: session.payment_intent as string,
         });
      } else {
        await storage.createTopicPurchase({
           userId,
           topicId: metadata.topicId,
           stripeSessionId: session.id,
           amount: session.amount_total || 0,
           currency: session.currency || 'usd',
           status: 'completed',
           stripePaymentIntentId: session.payment_intent as string,
        });
      }
    } else if (metadata.type === 'pro_annual') {
       const expiresAt = new Date();
       expiresAt.setFullYear(expiresAt.getFullYear() + 1);
       
       await storage.updateUser(userId, { 
         plan: 'pro', 
         proExpiresAt: expiresAt,
         stripeSubscriptionId: session.subscription as string 
       });
    }
  }

  // -- PUBLIC & AUTH API --

  app.get('/api/auth/user', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    try {
      const { user } = await accessFor(req.user.claims.sub);
      if (!user) throw Errors.notFound('User');
      res.json(user);
    } catch (error) {
      return handleError(error, res, 'Fetch User');
    }
  });

  // Public runtime configuration for the client (feature flags, etc.)
  app.get('/api/config', (_req, res) => {
    res.json({ monetizationEnabled: config.features.monetizationEnabled, parentSummaryEmail: summaryEmailReady() });
  });

  // One-click email unsubscribe (HMAC-signed link from review-reminder emails).
  // No auth: the signature proves the link was issued for this exact user.
  app.get('/api/unsubscribe', async (req: Request, res) => {
    const userId = String(req.query.u || '');
    const sig = String(req.query.sig || '');
    const ok = verifyUnsubscribe(userId, sig);
    if (ok) {
      await storage.updateUser(userId, { emailOptOut: true }).catch(() => {});
    }
    res
      .status(ok ? 200 : 400)
      .type('html')
      .send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${ok ? 'Unsubscribed' : 'Invalid link'} — BasicsTutor</title></head>
        <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0b0d12;color:#f8fafc;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0">
          <div style="text-align:center;max-width:420px;padding:24px">
            <div style="font-size:22px;font-weight:700;margin-bottom:8px">${ok ? "You're unsubscribed" : "This link is invalid"}</div>
            <p style="color:#94a3b8;line-height:1.6">${ok ? "You won't get review-reminder emails anymore. You can still review anytime from your dashboard." : "The unsubscribe link is malformed or has expired."}</p>
            <a href="${publicBaseUrl(req)}" style="display:inline-block;margin-top:16px;color:#a78bfa;text-decoration:none;font-weight:600">Back to BasicsTutor</a>
          </div>
        </body></html>`);
  });

  // -- MERCH (interest capture; nothing is for sale yet) --
  app.post('/api/merch/request', formLimiter, async (req: Request, res) => {
    try {
      const problem = merchRequestError(req.body ?? {});
      if (problem) throw Errors.badRequest(problem);
      await saveMerchRequest({ email: req.body.email, item: req.body.item, size: req.body.size || undefined });
      res.status(201).json({ success: true });
    } catch (error) {
      return handleError(error, res, 'Merch Request');
    }
  });

  // -- WAITLIST (Pro interest capture) --
  app.post('/api/waitlist', formLimiter, validate(WaitlistSchema), async (req: Request, res) => {
    try {
      const userId = (req as any).user?.claims?.sub || null;
      const { email, source } = req.body;
      await storage.addToWaitlist({ email, source: source || 'pro', userId });
      // Idempotent: whether the email is new or already present, respond success.
      res.status(201).json({ success: true });
    } catch (error) {
      return handleError(error, res, 'Waitlist Signup');
    }
  });

  // Library list (home hero + /topics): card fields only. The mind map,
  // fact-check detail, steps and short answer are ~90% of the bytes and are
  // loaded with the lesson itself (/api/topics/:slug).
  app.get('/api/topics', async (_req, res) => {
    const topics = await storage.getPublicTopics();
    res.json(topics.map(({ mindMapData: _m, validationData, practicalSteps: _p, shortAnswer: _s, ...card }) => ({
      ...card,
      hasValidation: validationData != null,
    })));
  });

  // -- SEO: robots + sitemap --

  app.get('/robots.txt', (req, res) => {
    const base = publicBaseUrl(req);
    res.type('text/plain').send(buildRobotsTxt(base));
  });

  // IndexNow key file: search engines fetch it to verify our pings (server/indexnow.ts).
  app.get(`/${INDEXNOW_KEY}.txt`, (_req, res) => {
    res.type('text/plain').send(INDEXNOW_KEY);
  });

  // llms.txt (llmstxt.org): a plain-markdown map of every lesson for AI
  // assistants -- the "AI" traffic channel in Admin > Traffic.
  app.get('/llms.txt', async (req, res) => {
    try {
      const topics = await storage.getPublicTopics();
      res.type('text/plain; charset=utf-8').send(buildLlmsTxt(publicBaseUrl(req), topics));
    } catch (error) {
      console.error('[llms.txt] Error:', error);
      res.status(500).send('Failed to build llms.txt');
    }
  });

  // llms-full.txt: every public lesson in full. Built at most once an hour
  // (one principles query per lesson), then served from memory.
  let llmsFull: { at: number; base: string; text: string } | null = null;
  let llmsFullBuilding: Promise<string> | null = null;
  app.get('/llms-full.txt', async (req, res) => {
    try {
      const base = publicBaseUrl(req);
      if (!llmsFull || llmsFull.base !== base || Date.now() - llmsFull.at > 60 * 60_000) {
        llmsFullBuilding ??= (async () => {
          const topics = await storage.getPublicTopics();
          const lessons = [];
          for (const t of topics) {
            const full = await storage.getTopicBySlug(t.slug);
            if (!full || full.redirectTo || isBlocked(full)) continue;
            lessons.push({ topic: withLessonSources(withLessonSummary(full)), principles: await storage.getPrinciplesByTopic(full.id) });
          }
          return buildLlmsFullTxt(base, lessons);
        })().finally(() => { llmsFullBuilding = null; });
        llmsFull = { at: Date.now(), base, text: await llmsFullBuilding };
      }
      res.set('Cache-Control', 'public, max-age=3600');
      res.type('text/markdown; charset=utf-8').send(llmsFull.text);
    } catch (error) {
      console.error('[llms-full.txt] Error:', error);
      res.status(500).send('Failed to build llms-full.txt');
    }
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const base = publicBaseUrl(req);
      const staticPaths = ['/', '/topics', '/homework', '/tutor', '/test-prep', '/why', '/about', '/help', '/pricing', '/support', '/contact', '/terms', '/privacy'];
      const entries: { loc: string; lastmod?: Date | null }[] = staticPaths.map((p) => ({
        loc: `${base}${p}`,
      }));

      // Merged lessons 301 elsewhere: list only the target (Search Console
      // reports redirecting sitemap URLs as "Page with redirect").
      const topics = (await storage.getPublicTopics()).filter((t) => !t.redirectTo);
      // Printable worksheets (shared/worksheets.ts).
      const worksheetDate = (d: string) => new Date(`${d}T00:00:00Z`);
      const newestWorksheet = WORKSHEETS.map((w) => w.updated).sort().at(-1);
      entries.push(
        { loc: `${base}/worksheets`, lastmod: newestWorksheet ? worksheetDate(newestWorksheet) : null },
        ...WORKSHEETS.map((w) => ({ loc: `${base}/worksheets/${w.slug}`, lastmod: worksheetDate(w.updated) })),
      );
      // Field hubs with enough lessons to be worth indexing.
      for (const path of indexableHubPaths(topics)) entries.push({ loc: `${base}${path}` });
      for (const t of topics) {
        entries.push({ loc: `${base}/topic/${t.slug}`, lastmod: t.updatedAt || t.createdAt });
      }

      res.type('application/xml').send(buildSitemap(entries));
    } catch (error) {
      console.error('[Sitemap] Error:', error);
      res.status(500).send('Failed to build sitemap');
    }
  });

  // One more worksheet a day, for Pinterest to pin (server/pins.ts).
  app.get('/feeds/worksheets.xml', (req, res) => {
    res.set('X-Robots-Tag', 'noindex').set('Cache-Control', 'public, max-age=3600');
    res.type('application/rss+xml').send(buildPinFeed(publicBaseUrl(req)));
  });

  // Per-topic Open Graph share image (1200x630 PNG). Referenced by the
  // og:image / twitter:image meta tags injected in server/seo.ts. Cached hard
  // (topic titles rarely change) so social scrapers and the CDN don't
  // re-render on every hit. Falls back to the static logo on any failure.
  app.get('/og/:slug', async (req, res) => {
    // Share images are for social cards, not search results: keep them out
    // of the index (Search Console listed /og/* as crawled-not-indexed).
    // Not disallowed in robots.txt, so social scrapers can still fetch them.
    res.set('X-Robots-Tag', 'noindex');
    try {
      const slug = req.params.slug.replace(/\.png$/, "");
      const topic = await storage.getTopicBySlug(slug);
      if (!topic) return res.redirect(302, '/android-chrome-512x512.png');

      const png = await renderTopicOgImage(topic);
      res
        .type('image/png')
        .set('Cache-Control', 'public, max-age=86400, s-maxage=604800')
        .send(png);
    } catch (error) {
      console.error('[OG Image] Error:', error);
      res.redirect(302, '/android-chrome-512x512.png');
    }
  });

  app.get('/api/sample-topics', async (_req, res) => {
    const sampleTopics = await storage.getSampleTopics();
    res.json(sampleTopics);
  });

  app.get('/api/topics/trending', async (_req, res) => {
    const trending = await storage.getTrendingTopics();
    res.json(trending);
  });

  // Search-as-you-type over the existing public library. Cheap DB query so
  // it can fire on every keystroke; the paid AI quick-search only runs on an
  // explicit user action. See ProgressiveSearch.tsx.
  // MUST be registered before /api/topics/:slug, which would otherwise
  // swallow "search" as a slug and 404 (that's exactly why /trending is up
  // here too).
  // Search intake (server/intake.ts): Jev decides open an existing lesson /
  // ask a follow-up / create, with confidence. Without Jev: { action: "create" }.
  app.post('/api/topics/intake', quickSearchLimiter, validate(TopicIntakeSchema), async (req: Request, res) => {
    try {
      const decision = await decideIntake(req.body.query, { clarified: req.body.clarified === true });
      storage.recordIntake(decision.action === "create" ? `create_${decision.source}` : decision.action).catch(() => {});
      res.json(decision);
    } catch (error) {
      console.error("[Intake] Error:", error);
      res.json({ action: "create", source: "fallback" });
    }
  });

  app.get('/api/topics/search', async (req: Request, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length < 2) return res.json([]);
      const [wordMatches, meaningMatches] = await Promise.all([
        storage.searchPublicTopics(q, 6),
        q.length >= 4 ? semanticSuggestions(q, 5).catch(() => []) : Promise.resolve([]),
      ]);
      const seen = new Set(wordMatches.map((t) => t.slug));
      const extra = meaningMatches.length
        ? (await storage.getPublicTopics()).filter((t) => meaningMatches.some((m) => m.slug === t.slug) && !seen.has(t.slug))
          .sort((a, b) => meaningMatches.findIndex((m) => m.slug === a.slug) - meaningMatches.findIndex((m) => m.slug === b.slug))
        : [];
      const matches = [...wordMatches, ...extra].slice(0, 6);
      res.json(matches.map((t) => ({
        slug: t.slug,
        title: t.title,
        description: t.description,
        category: t.category,
        level: t.level,
        estimatedMinutes: t.estimatedMinutes,
      })));
    } catch (error) {
      console.error("[Library Search] Error:", error);
      // Suggestions are an enhancement -- an empty list degrades gracefully.
      res.json([]);
    }
  });

  app.get('/api/topics/:slug', async (req, res) => {
    let topic = await storage.getTopicBySlug(req.params.slug);
    if (topic?.redirectTo) topic = await storage.getTopicBySlug(topic.redirectTo);
    if (!topic) return res.status(404).json({ message: "Topic not found" });
    if (isBlocked(topic) && !(await isAdminRequest(req))) return res.status(404).json({ message: "This lesson is being reviewed." });
    res.json(withLessonSources(withLessonSummary(topic)));
  });

  // Lesson read + where it came from (search / AI / social / classroom...).
  // Sent by the lesson page once it renders (client/src/lib/attribution.ts),
  // so crawlers and prefetches that never run the page don't count. Feeds
  // Admin > Traffic, the daily report, and self-heal priority.
  app.post('/api/topics/:topicId/view', viewLimiter, validate(TopicViewSchema), async (req: Request, res) => {
    try {
      const ua = req.get('user-agent') || '';
      if (!ua || BOT_UA.test(ua)) return res.status(204).end();
      const topic = await storage.getTopic(req.params.topicId);
      if (!topic || !topic.isPublic) return res.status(204).end();
      const ownHosts = [req.get('host') || '', new URL(publicBaseUrl(req)).host];
      await storage.recordTopicView(topic.id, classifyVisit(req.body, ownHosts));
      res.status(204).end();
    } catch (error) {
      return handleError(error, res, 'Topic View');
    }
  });

  // -- READER FEEDBACK (thumbs up/down; feeds server/self-heal-topics.ts) --
  // Anyone can vote. One vote per reader per lesson version: signed-in readers
  // by user id, others by a random browser id. The salted IP hash lets the
  // self-heal job count distinct people, so one person can't force a rewrite.
  app.post('/api/topics/:topicId/feedback', feedbackLimiter, validate(TopicFeedbackSchema), async (req: Request, res) => {
    try {
      const topic = await storage.getTopic(req.params.topicId);
      if (!topic || !topic.isPublic) throw Errors.notFound('Topic');
      const userId: string | null = (req as any).user?.claims?.sub || null;
      const { vote, reasons, comment, visitorId } = req.body;
      if (!userId && !visitorId) return res.status(400).json({ message: "Missing visitor id" });

      const salt = process.env.SESSION_SECRET || 'basicstutor';
      const ip = clientIp(req);
      const ipHash = ip ? createHash('sha256').update(salt + ip).digest('hex').slice(0, 32) : null;
      const contentVersion = topic.contentVersion ?? 1;
      await storage.upsertTopicFeedback({
        topicId: topic.id,
        contentVersion,
        voterKey: userId ? `user:${userId}` : `anon:${visitorId}`,
        userId,
        ipHash,
        vote,
        // Reasons + comment only make sense on "not helpful".
        reasons: vote === -1 && reasons?.length ? Array.from(new Set(reasons)) : null,
        comment: vote === -1 && comment ? comment : null,
      });
      res.status(201).json({ success: true, contentVersion });
    } catch (error) {
      return handleError(error, res, 'Topic Feedback');
    }
  });

  // Concept animation scene for one principle (see server/visuals.ts). Lazily
  // generated + saved on first request, then served from the DB. Always 200
  // with {spec: null} when unavailable -- the visual is an enhancement, so
  // the client just renders nothing rather than an error.
  app.get('/api/principles/:id/visual', async (req: Request, res) => {
    try {
      if (config.features.monetizationEnabled) {
        const userId = (req as AuthenticatedRequest).user?.claims?.sub;
        const user = userId ? await storage.getUser(userId) : undefined;
        if (!canAccessVisuals(true, user)) {
          // Checked before getOrCreateScene so free users never trigger
          // (or receive) a generated scene.
          return res.json({ spec: null, locked: true });
        }
      }
      const spec = await getOrCreateScene(req.params.id);
      res.json({ spec });
    } catch (error) {
      console.error("[Visuals] Error:", error);
      res.json({ spec: null });
    }
  });

  // "Go deeper" (server/deep-dive.ts). GET only reads the cache (free, not
  // rate-limited); POST writes one when there isn't one yet (rate-limited).
  // A premium feature like visuals: Pro-only once monetization is on.
  const deepDiveAccess = async (req: Request, res: Response): Promise<boolean> => {
    if (config.features.monetizationEnabled) {
      const userId = (req as AuthenticatedRequest).user?.claims?.sub;
      const user = userId ? await storage.getUser(userId) : undefined;
      if (!canAccessVisuals(true, user)) { res.json({ deeper: null, locked: true }); return false; }
    }
    const [principle] = await storage.getPrinciplesByIds([String(req.params.id)]);
    const topic = principle ? await storage.getTopic(principle.topicId) : undefined;
    if (!topic || isBlocked(topic)) { res.status(404).json({ message: "Not found" }); return false; }
    return true;
  };
  app.get('/api/principles/:id/deeper', async (req: Request, res: Response) => {
    try {
      if (!(await deepDiveAccess(req, res))) return;
      res.json({ deeper: await getStoredDeepDive(String(req.params.id)) });
    } catch (error) {
      console.error("[DeepDive] read failed:", (error as Error)?.message);
      res.json({ deeper: null });
    }
  });
  app.post('/api/principles/:id/deeper', deepDiveLimiter, async (req: Request, res: Response) => {
    try {
      if (!(await deepDiveAccess(req, res))) return;
      const deeper = await getOrCreateDeepDive(String(req.params.id));
      res.json(deeper ? { deeper } : { deeper: null, message: "We couldn't write a deeper explanation we're confident in yet. Try asking the AI Tutor instead." });
    } catch (error) {
      console.error("[DeepDive] write failed:", (error as Error)?.message);
      res.json({ deeper: null, message: "Something went wrong. Please try again." });
    }
  });

  // Photo references (server/photos.ts). GET reads the cache; POST chooses
  // them the first time (rate-limited); a report hides a photo at once.
  const photoTopic = async (req: Request, res: Response) => {
    const topic = await storage.getTopic(String(req.params.topicId));
    if (!topic || isBlocked(topic)) { res.status(404).json({ message: "Lesson not found" }); return null; }
    return topic;
  };
  app.get('/api/topics/:topicId/photos', async (req: Request, res: Response) => {
    try {
      if (!(await photoTopic(req, res))) return;
      const photos = await getStoredPhotos(String(req.params.topicId));
      res.json(photos ? { photos } : { photos: null, pending: true });
    } catch {
      res.json({ photos: [] });
    }
  });
  app.post('/api/topics/:topicId/photos', photosLimiter, async (req: Request, res: Response) => {
    try {
      if (!(await photoTopic(req, res))) return;
      res.json({ photos: (await getOrFindPhotos(String(req.params.topicId))) ?? [] });
    } catch (error) {
      console.error("[Photos] failed:", (error as Error)?.message);
      res.json({ photos: [] });
    }
  });
  app.post('/api/topics/:topicId/photos/report', feedbackLimiter, async (req: Request, res: Response) => {
    try {
      const url = typeof req.body?.url === "string" ? req.body.url.slice(0, 600) : "";
      if (!url) return res.status(422).json({ message: "Which photo?" });
      res.json({ ok: await reportPhoto(String(req.params.topicId), url) });
    } catch {
      res.json({ ok: false });
    }
  });

  // Follow-up questions (server/lesson-qa.ts): anyone can ask, no sign-in.
  app.get('/api/topics/:topicId/faq', async (req: Request, res: Response) => {
    try {
      res.json({ items: await getFaq(String(req.params.topicId)) });
    } catch {
      res.json({ items: [] });
    }
  });
  app.post('/api/topics/:topicId/ask', lessonAskLimiter, async (req: Request, res: Response) => {
    try {
      const question = typeof req.body?.question === "string" ? req.body.question.trim().slice(0, LESSON_QA_LIMITS.questionChars) : "";
      if (question.length < 3) return res.status(422).json({ message: "Type your question first." });
      const topic = await storage.getTopic(String(req.params.topicId));
      if (!topic || isBlocked(topic)) return res.status(404).json({ message: "Lesson not found" });
      // Same gate as search and the tutor; Kids lessons get the stricter check.
      const gate = await checkRequest(question, { kind: "tutor", level: topic.level === "kid" ? "kid" : undefined });
      if (!gate.allowed) return res.status(422).json({ message: "I can only help with questions about this lesson. What would you like to understand better?" });
      if ((await spendLevel()) === "hard_limit") return res.status(503).json({ message: "Questions are paused for a little while. Try the Go deeper sections, or come back later." });
      const principles = await storage.getPrinciplesByTopic(topic.id);
      const r = await answerQuestion(topic, principles, question);
      if (!r) return res.status(502).json({ message: "I couldn't answer that just now. Please try again." });
      if (!r.onTopic) return res.json({ answer: r.answer, followUps: [] });
      const id = await saveQuestion(topic.id, question, r.answer).catch(() => undefined);
      res.json({ ...(id ? { id } : {}), answer: r.answer, followUps: r.followUps });
    } catch (error) {
      console.error("[LessonQA] ask failed:", (error as Error)?.message);
      if (!res.headersSent) res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });
  app.post('/api/lesson-questions/:id/rate', viewLimiter, async (req: Request, res: Response) => {
    try {
      if (typeof req.body?.helpful !== "boolean") return res.status(422).json({ message: "helpful must be true or false" });
      res.json({ ok: await rateAnswer(String(req.params.id).slice(0, 64), req.body.helpful) });
    } catch {
      res.json({ ok: false });
    }
  });

  app.get('/api/topics/:topicId/principles', async (req, res) => {
    const owner = await storage.getTopic(req.params.topicId);
    if (owner && isBlocked(owner) && !(await isAdminRequest(req))) return res.json([]);
    const principles = await storage.getPrinciplesByTopic(req.params.topicId);
    res.json(principles);
  });

  // Related topics for internal linking (crawlability + "next lesson"). Trimmed
  // payload — no mind-map/validation blobs.
  app.get('/api/topics/:slug/related', async (req, res) => {
    const topic = await storage.getTopicBySlug(req.params.slug);
    if (!topic) return res.status(404).json({ message: "Topic not found" });
    const related = await storage.getRelatedTopics(topic.id, topic.category, 6);
    res.json(
      related.map((t) => ({
        slug: t.slug,
        title: t.title,
        description: t.description,
        category: t.category,
        difficulty: t.difficulty,
        estimatedMinutes: t.estimatedMinutes,
      }))
    );
  });

  // -- CONTENT GENERATION (User) --

  app.post('/api/topics/generate', aiLimiter, validate(TopicGenerateSchema), async (req: Request, res) => {
    try {
      const userId = req.user?.claims?.sub || null;
      const { title, level, framing } = req.body; // level validated + defaulted by TopicGenerateSchema
      const gate = await checkRequest(title, { level });
      if (!gate.allowed) return res.status(422).json({ message: gate.message, category: gate.category });

      // Each level is its own page/slug (Adults keeps the clean base slug).
      const slug = buildTopicSlug(title, level);

      // Existing topics resolve instantly — no job needed. Checked per level, so
      // requesting the Kids version of an existing Adults topic still generates.
      const existingTopic = await storage.getTopicBySlug(slug);
      if (existingTopic) {
        return res.json({ existing: true, topic: existingTopic });
      }
      // Same subject under another title (Jev): send them to that lesson
      // instead of creating a near-duplicate page. No-op without Jev.
      const sameSubject = await findExistingLesson(title, level).catch(() => null);
      if (sameSubject) {
        storage.recordIntake("dedupe_redirect").catch(() => {});
        return res.json({ existing: true, topic: sameSubject });
      }

      // No generation limits beyond rate limiting — paywall is on content
      // access, not generation. Generation runs in the background so the
      // request returns immediately and isn't subject to proxy timeouts.
      const job = await storage.createGenerationJob({ userId, title, slug, level, framing: framing ?? null, status: "pending", progress: 0 });

      // Fire-and-forget: do not await. The client polls the status endpoint.
      void processGenerationJob(job.id);

      res.status(202).json({ existing: false, jobId: job.id, status: "pending" });
    } catch (error: any) {
      console.error("[Topic Generate] Error:", error);
      res.status(500).json({ message: error?.message || "Failed to start topic generation" });
    }
  });

  // Poll the status of a background generation job.
  app.get('/api/topics/generate/status/:jobId', async (req: Request, res) => {
    try {
      const job = await storage.getGenerationJob(req.params.jobId);
      if (!job) return res.status(404).json({ message: "Job not found" });

      res.json({
        state: job.status, // pending | processing | completed | failed
        progress: job.progress ?? 0,
        result: job.status === "completed" && job.topicSlug ? { slug: job.topicSlug } : null,
        error: job.error || null,
      });
    } catch (error: any) {
      console.error("[Generation Status] Error:", error);
      res.status(500).json({ message: "Failed to fetch job status" });
    }
  });

  // -- QUICK SEARCH (Fast AI) --

  app.post('/api/topics/quick-search', quickSearchLimiter, async (req: Request, res) => {
    try {
      const { title } = req.body;
      if (!title || typeof title !== 'string') {
        return res.status(400).json({ message: "Title is required" });
      }
      const gate = await checkRequest(title);
      if (!gate.allowed) return res.status(422).json({ message: gate.message, category: gate.category });

      // Check if topic already exists
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const existingTopic = await storage.getTopicBySlug(slug);
      
      if (existingTopic) {
        // Return existing topic in quick format. Also report which audience
        // levels already exist so the client's level selector can say "Start
        // Learning" (navigate) instead of "Generate" for versions we have.
        const [principles, kidTopic, teenTopic] = await Promise.all([
          storage.getPrinciplesByTopic(existingTopic.id),
          storage.getTopicBySlug(`${slug}-kid`),
          storage.getTopicBySlug(`${slug}-teen`),
        ]);
        const existingLevels = ['adult'];
        if (kidTopic) existingLevels.push('kid');
        if (teenTopic) existingLevels.push('teen');
        return res.json({
          title: existingTopic.title,
          description: existingTopic.description,
          category: existingTopic.category,
          difficulty: existingTopic.difficulty,
          estimatedMinutes: existingTopic.estimatedMinutes,
          keyPoints: principles.slice(0, 5).map(p => p.title),
          existing: true,
          slug: existingTopic.slug,
          existingLevels,
        });
      }

      // Generate quick result (2-3 seconds)
      const quickResult = await generateQuickTopic(title);
      res.json(quickResult);
    } catch (error) {
      console.error("[Quick Search] Error:", error);
      res.status(500).json({ message: error.message || "Failed to generate quick search" });
    }
  });

  // -- QUIZZES & PROGRESS --

  app.post('/api/topics/:topicId/quiz', aiLimiter, async (req: Request, res) => {
    try {
      const { topicId } = req.params;
      const userId = req.user?.claims?.sub || null;
      const topic = await storage.getTopic(topicId);
      
      if (!topic) return res.status(404).json({ message: "Topic not found" });
      if (!canStartQuiz(config.features.monetizationEnabled, topic, userId)) {
        return res.status(401).json({ message: "Sign in required" });
      }

      const principles = await storage.getPrinciplesByTopic(topicId);
      const questions = await generateQuizQuestions(topic.title, principles, shakyIn(await memoryOrEmpty(userId), topic.id));

      const quiz = await storage.createQuiz({
        topicId,
        userId: userId || null,
        totalQuestions: questions.length,
      });

      const questionData = questions.map((q: any) => ({
        quizId: quiz.id,
        principleId: q.principleId,
        questionText: q.questionText,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
      }));

      const createdQuestions = await storage.createQuestions(questionData);
      res.json({ quiz, questions: createdQuestions });
    } catch (error) {
      res.status(500).json({ message: "Failed to create quiz" });
    }
  });

  app.post('/api/quiz/:quizId/answer', validate(QuizAnswerSchema), async (req: AuthenticatedRequest, res) => {
    try {
      const { quizId } = req.params;
      const { questionId, answer } = req.body;
      const questions = await storage.getQuestionsByQuiz(quizId);
      const question = questions.find(q => q.id === questionId);

      if (!question) throw Errors.notFound('Question');

      const isCorrect = answer === question.correctAnswer;
      await storage.updateQuestion(questionId, { userAnswer: answer, isCorrect });

      res.json({ isCorrect, correctAnswer: question.correctAnswer, explanation: question.explanation });
    } catch (error) {
      return handleError(error, res, 'Quiz Answer');
    }
  });

  app.post('/api/quiz/:quizId/complete', async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.claims?.sub || null;
    const { quizId } = req.params;
    const quiz = await storage.getQuiz(quizId);
    if (!quiz) return res.status(404).json({ message: "Quiz not found" });

    const questions = await storage.getQuestionsByQuiz(quizId);
    const correctCount = questions.filter(q => q.isCorrect).length;
    const score = Math.round((correctCount / questions.length) * 100);

    await storage.updateQuiz(quizId, { score, completedAt: new Date() });

    if (userId) await recordQuizResult(userId, quiz.topicId, score);
    else if (!quiz.completedAt) void countStep("quiz_finished");
    res.json({ score, correctCount, totalQuestions: questions.length });
  });

  // One visit to the site, by channel: daily totals, nothing about who (server/visits.ts).
  app.post('/api/visits', viewLimiter, async (req: Request, res) => {
    const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 500) : undefined);
    const b = req.body ?? {};
    await countVisit({
      referrer: text(b.referrer), utmSource: text(b.utmSource), utmMedium: text(b.utmMedium),
      worksheet: b.worksheet === true,
      visitor: b.visitor === 'new' || b.visitor === 'back' ? b.visitor : undefined,
    }, [req.hostname, 'basicstutor.com']);
    res.status(204).end();
  });

  // One more creature caught or grown: a daily total, nothing about who.
  app.post('/api/worksheets/steps', viewLimiter, async (req: Request, res) => {
    const step = CREATURE_STEPS.find((s) => s === req.body?.step);
    if (!step) return res.status(400).json({ message: 'Unknown step' });
    await countStep(step);
    res.status(204).end();
  });

  // Keep the score of a quiz taken just before signing in.
  app.post('/api/quiz/:quizId/claim', isAuthenticated, async (req: Request, res) => {
    try {
      const quiz = await claimQuiz(req.params.quizId, learnerId(req));
      if (!quiz) throw Errors.notFound('Quiz');
      await recordQuizResult(learnerId(req), quiz.topicId, quiz.score);
      void countStep("score_saved");
      res.json({ score: quiz.score });
    } catch (error) {
      return handleError(error, res, 'Quiz Claim');
    }
  });

  // Save learning progress for a topic and schedule the completed principles
  // for review. Previously this route didn't exist, so "Mark as Understood"
  // silently 404'd -- progress only advanced via quiz completion.
  app.post('/api/progress/:topicId', isAuthenticated, validate(ProgressUpdateSchema), async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user.claims.sub;
      const { topicId } = req.params;
      const { principlesCompleted, totalPrinciples } = req.body;

      const existing = await storage.getProgress(userId, topicId);
      await storage.upsertProgress({
        userId,
        topicId,
        principlesCompleted,
        totalPrinciples,
        quizzesTaken: existing?.quizzesTaken || 0,
        bestScore: existing?.bestScore || null,
        completedAt: existing?.completedAt || null,
      });

      // Schedule the first N principles (the ones marked understood) for review.
      const principles = await storage.getPrinciplesByTopic(topicId);
      const learnedIds = principles.slice(0, principlesCompleted).map(p => p.id);
      await scheduleReviews(userId, topicId, learnedIds);

      res.json({ success: true });
    } catch (error) {
      return handleError(error, res, 'Progress Update');
    }
  });

  app.get('/api/user/progress', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    const userId = req.user.claims.sub;
    const progressList = await storage.getProgressByUser(userId);
    res.json(progressList);
  });

  // Private "ahead of X% of learners this month" stat -- never a public
  // leaderboard. See server/mastery.ts for why the percentile hides itself
  // until there's a real cohort to compare against.
  app.get('/api/user/monthly-mastery', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    const userId = req.user.claims.sub;
    const { start, end } = currentMonthRange();
    const counts = await storage.getMonthlyMasteryCounts(start, end);
    res.json(computeMonthlyMasteryStats(counts, userId));
  });

  app.get('/api/user/topics', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    const userId = req.user.claims.sub;
    const createdTopics = await storage.getTopicsByUser(userId);
    const progressList = await storage.getProgressByUser(userId);
    const progressTopicIds = progressList.map(p => p.topicId).filter((id): id is string => !!id);
    const progressTopics = progressTopicIds.length > 0 ? await storage.getTopicsByIds(progressTopicIds) : [];
    
    const topicMap = new Map();
    createdTopics.forEach(t => topicMap.set(t.id, t));
    progressTopics.forEach(t => topicMap.set(t.id, t));
    res.json(Array.from(topicMap.values()));
  });

  app.get('/api/user/purchases', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    const userId = req.user.claims.sub;
    const purchases = await storage.getTopicPurchasesByUser(userId);
    res.json(purchases);
  });

  // -- SPACED REPETITION REVIEW --

  app.get('/api/reviews/stats', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user.claims.sub;
      const [dueCount, totalTracked, mastery] = await Promise.all([
        storage.getDueReviewCount(userId),
        storage.getReviewCountByUser(userId),
        storage.getPrincipleMasteryByUser(userId),
      ]);
      const masteredCount = mastery.filter((m) => (m.masteryScore || 0) >= MASTERED_THRESHOLD).length;
      const averageMastery = mastery.length
        ? Math.round(mastery.reduce((sum, m) => sum + (m.masteryScore || 0), 0) / mastery.length)
        : 0;
      res.json({ dueCount, totalTracked, averageMastery, masteredCount });
    } catch (error) {
      return handleError(error, res, 'Review Stats');
    }
  });

  app.get('/api/reviews/due', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user.claims.sub;
      const due = await storage.getDueReviews(userId, 50);

      // Enrich each due review with its principle + topic for the flashcard UI.
      const principleIds = Array.from(new Set(due.map((d) => d.principleId)));
      const topicIds = Array.from(new Set(due.map((d) => d.topicId)));
      const [principles, topics] = await Promise.all([
        storage.getPrinciplesByIds(principleIds),
        storage.getTopicsByIds(topicIds),
      ]);
      const principleById = new Map(principles.map((p) => [p.id, p]));
      const topicById = new Map(topics.map((t) => [t.id, t]));

      res.json(
        due.map((d) => {
          const p = principleById.get(d.principleId);
          const t = topicById.get(d.topicId);
          return {
            ...d,
            check: needsCheck(d),
            principle: p
              ? { id: p.id, title: p.title, explanation: p.explanation, analogy: p.analogy, keyTakeaways: p.keyTakeaways }
              : null,
            topic: t ? { id: t.id, title: t.title, slug: t.slug } : null,
          };
        }),
      );
    } catch (error) {
      return handleError(error, res, 'Due Reviews');
    }
  });

  app.post('/api/reviews/:id/grade', isAuthenticated, validate(ReviewGradeSchema), async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user.claims.sub;
      const { id } = req.params;
      const { quality } = req.body;

      const review = await storage.getReviewScheduleById(id);
      if (!review) throw Errors.notFound('Review');
      if (review.userId !== userId) throw Errors.forbidden('Not your review');

      const next = await gradeReview(review, quality);

      res.json({
        message: quality < 3 ? "We'll show this again soon" : "Nice — scheduled further out",
        nextReviewIn: next.interval,
      });
    } catch (error) {
      return handleError(error, res, 'Review Grade');
    }
  });

  // The one-week check: a real question on a due idea (server/learning.ts).
  // Null means none could be found or written; the page shows the flashcard.
  app.post('/api/reviews/:id/check', isAuthenticated, tutorLimiter, async (req: Request, res) => {
    try {
      const review = await storage.getReviewScheduleById(req.params.id);
      if (!review) throw Errors.notFound('Review');
      if (review.userId !== learnerId(req)) throw Errors.forbidden('Not your review');
      if (!needsCheck(review)) return res.json({ question: null });
      const question = await getCheckQuestion(review).catch((err) => {
        console.warn('[Learning] no check question:', (err as Error)?.message);
        return null;
      });
      res.json({ question });
    } catch (error) {
      return handleError(error, res, 'Review Check');
    }
  });

  app.post('/api/reviews/:id/answer', isAuthenticated, validate(ReviewAnswerSchema), async (req: Request, res) => {
    try {
      const review = await storage.getReviewScheduleById(req.params.id);
      if (!review) throw Errors.notFound('Review');
      if (review.userId !== learnerId(req)) throw Errors.forbidden('Not your review');
      // Answering moves the due date on, so each check counts once.
      if (!needsCheck(review) || review.dueAt > new Date()) throw Errors.badRequest('This review is not due yet');
      const marked = await markCheck(review.principleId, req.body.questionId, req.body.answer);
      if (!marked) throw Errors.notFound('Question');

      const next = await gradeReview(review, marked.correct ? 4 : 0);
      await saveCheck({
        userId: review.userId, principleId: review.principleId, topicId: review.topicId,
        questionId: req.body.questionId, correct: marked.correct, daysSinceLearned: daysSince(review.createdAt),
      });
      res.json({ ...marked, nextReviewIn: next.interval });
    } catch (error) {
      return handleError(error, res, 'Review Answer');
    }
  });

  // What this learner has shown they know, for the lesson page and dashboard.
  app.get('/api/learner/memory', isAuthenticated, async (req: Request, res) => {
    try {
      res.json({ items: await getLearnerMemory(learnerId(req)) });
    } catch (error) {
      return handleError(error, res, 'Learner Memory');
    }
  });

  // -- AI TUTOR --

  // Idempotent: finds or creates the session for this (user, topic, principle)
  // combo and returns it with its full current message history. Called both
  // when the chat is first opened and again after every message send (the
  // client invalidates this query to refetch, rather than using a separate
  // GET), so it must always reflect the latest messages.
  app.post('/api/tutor/session', isAuthenticated, requireTutorAccess, async (req: AuthenticatedRequest, res) => {
    try {
      const userId = req.user.claims.sub;
      const { topicId, principleId } = req.body;
      if (!topicId) throw Errors.badRequest('topicId is required');

      let session = await storage.getTutorSessionByTopicAndPrinciple(userId, topicId, principleId || undefined);
      if (!session) {
        const topic = await storage.getTopic(topicId);
        if (!topic) throw Errors.notFound('Topic');
        session = await storage.createTutorSession({
          userId,
          topicId,
          principleId: principleId || null,
          title: topic.title,
        });
      }

      const messages = await storage.getTutorMessagesBySession(session.id);
      res.json({ session, messages });
    } catch (error) {
      return handleError(error, res, 'Tutor Session');
    }
  });

  app.post(
    '/api/tutor/session/:sessionId/message',
    isAuthenticated,
    requireTutorAccess,
    tutorLimiter,
    validate(TutorMessageSchema),
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.user.claims.sub;
        const { sessionId } = req.params;
        const { content } = req.body;

        const session = await storage.getTutorSession(sessionId);
        if (!session) throw Errors.notFound('Tutor session');
        if (session.userId !== userId) throw Errors.forbidden('Not your session');

        const topic = await storage.getTopic(session.topicId);
        if (!topic) throw Errors.notFound('Topic');

        let principleContext: { title: string; explanation: string } | undefined;
        if (session.principleId) {
          const principles = await storage.getPrinciplesByTopic(session.topicId);
          const principle = principles.find((p) => p.id === session.principleId);
          if (principle) principleContext = { title: principle.title, explanation: principle.explanation };
        }

        // Prior turns only — the new user message is passed separately as the
        // live turn Gemini is responding to, not as part of the history.
        const priorMessages = await storage.getTutorMessagesBySession(sessionId);
        const history = priorMessages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }));

        await storage.createTutorMessage({ sessionId, role: 'user', content });
        // Tutor chats are free text, often from kids: gate before Gemini.
        const gate = await checkRequest(content, { kind: 'tutor', level: topic.level === 'kid' ? 'kid' : undefined });
        const replyText = gate.allowed
          ? await generateTutorResponse(topic.title, principleContext, history, content, tutorNote(await memoryOrEmpty(userId), topic.id))
          : "I can only help with learning questions about this topic. What would you like to understand better?";
        const assistantMessage = await storage.createTutorMessage({ sessionId, role: 'assistant', content: replyText });

        res.json({ message: assistantMessage });
      } catch (error) {
        return handleError(error, res, 'Tutor Message');
      }
    },
  );

  // -- CHECKOUT --

  app.post('/api/checkout/topic/:topicId', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    try {
      if (!config.features.monetizationEnabled) {
        return res.status(503).json({ message: "Payments aren't available yet — everything is free during early access." });
      }
      const userId = req.user.claims.sub;
      const { topicId } = req.params;
      const user = await storage.getUser(userId);
      const topic = await storage.getTopic(topicId);
      
      if (!user || !topic) return res.status(404).json({ message: "User or Topic not found" });
      if (await storage.hasUserPurchasedTopic(userId, topicId)) return res.status(400).json({ message: "Already purchased" });

      const stripe = await getUncachableStripeClient();
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [{
          price_data: {
             currency: 'usd',
             product_data: { name: `Topic: ${topic.title}`, description: 'Lifetime access' },
             unit_amount: config.pricing.topicPurchase,
          },
          quantity: 1,
        }],
        mode: 'payment',
        success_url: `${baseUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}&topic_id=${topicId}`,
        cancel_url: `${baseUrl}/checkout/cancel?topic_id=${topicId}`,
        metadata: { userId, topicId, type: 'topic_purchase' },
      });

      await storage.createTopicPurchase({
        userId, topicId, stripeSessionId: session.id, amount: config.pricing.topicPurchase, currency: 'usd', status: 'pending',
      });

      res.json({ url: session.url });
    } catch (error) {
      res.status(500).json({ message: "Checkout failed" });
    }
  });

  app.get('/api/checkout/verify/:sessionId', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    try {
      const { sessionId } = req.params;
      const stripe = await getUncachableStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      // Logic for client-side verification is minimal; we rely on webhook for actual fulfillment
      res.json({ success: session.payment_status === 'paid' });
    } catch (error) {
      res.status(500).json({ message: "Verification failed" });
    }
  });

  // Check topic access - works for both authenticated and anonymous users
  app.get('/api/user/can-access-topic/:topicId', async (req: Request, res) => {
      const userId = req.user?.claims?.sub;
      const { topicId } = req.params;
      const topic = await storage.getTopic(topicId);

      if (!topic) {
        return res.status(404).json({ canAccess: false, reason: 'Topic not found' });
      }

      // Free / early-access launch mode: everything is unlocked for everyone.
      if (!config.features.monetizationEnabled) {
        return res.json({ canAccess: true, reason: 'free_launch' });
      }

      // Sample topics are free for everyone
      if (topic?.isSample) {
        return res.json({ canAccess: true, reason: 'sample' });
      }

      // Anonymous users get preview mode only
      if (!userId) {
        return res.json({
          canAccess: false,
          previewMode: true,
          previewPrinciples: 2, // Show first 2 principles
          reason: 'anonymous',
          unlockOptions: {
            payPerTopic: config.pricing.topicPurchase,
            proMonthly: config.pricing.proMonthly
          }
        });
      }

      // Authenticated users
      const user = await storage.getUser(userId);

      // Pro users get full access
      if (user?.plan === 'pro') {
        return res.json({ canAccess: true, reason: 'pro_subscription' });
      }

      // User owns this topic
      if (topic?.userId === userId) {
        return res.json({ canAccess: true, reason: 'owner' });
      }

      // User purchased this topic
      if (await storage.hasUserPurchasedTopic(userId, topicId)) {
        return res.json({ canAccess: true, reason: 'purchased' });
      }

      // Free users get preview mode
      res.json({
        canAccess: false,
        previewMode: true,
        previewPrinciples: 2,
        reason: 'free_tier',
        unlockOptions: {
          payPerTopic: config.pricing.topicPurchase,
          proMonthly: config.pricing.proMonthly
        }
      });
  });

  // -- SUPPORT --

  app.post('/api/support', validate(SupportRequestSchema), async (req: Request, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const { email, type, priority, subject, description } = req.body;
      const request = await storage.createSupportRequest({
        userId: userId || null, email, type, priority, subject, description
      });
      res.status(201).json(request);
    } catch (error) {
      return handleError(error, res, 'Support Request Creation');
    }
  });

  app.get('/api/support/mine', isAuthenticated, async (req: AuthenticatedRequest, res) => {
    const userId = req.user.claims.sub;
    const requests = await storage.getSupportRequestsByUser(userId);
    res.json(requests);
  });

  app.get('/api/support/:id', isAuthenticated, async (req: AuthenticatedRequest, res) => {
     const userId = req.user.claims.sub;
     const request = await storage.getSupportRequest(req.params.id);
     if (!request) return res.status(404).json({message: "Not found"});
     
     const user = await storage.getUser(userId);
     if (request.userId !== userId && !user?.isAdmin) {
         return res.status(403).json({message: "Unauthorized"});
     }
     res.json(request);
  });

  app.get('/api/support/:id/messages', isAuthenticated, async (req: AuthenticatedRequest, res) => {
      const userId = req.user.claims.sub;
      const request = await storage.getSupportRequest(req.params.id);
      if (!request) return res.status(404).json({message: "Not found"});

      const user = await storage.getUser(userId);
      if (request.userId !== userId && !user?.isAdmin) {
          return res.status(403).json({message: "Unauthorized"});
      }

      const messages = await storage.getSupportMessagesByRequest(req.params.id);
      res.json(messages);
  });
  
  app.post('/api/support/:id/messages', isAuthenticated, validate(MessageSchema), async (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.user.claims.sub;
        const user = await storage.getUser(userId);
        const request = await storage.getSupportRequest(req.params.id);

        if (!request) throw Errors.notFound('Support request');

        const isAuthor = request.userId === userId;
        const isAdmin = user?.isAdmin;

        if (!isAuthor && !isAdmin) throw Errors.forbidden('You can only reply to your own support requests');

        const message = await storage.createSupportMessage({
            requestId: req.params.id,
            authorType: isAdmin ? 'admin' : 'user',
            authorId: userId,
            message: req.body.message
        });
        res.json(message);
      } catch (error) {
        return handleError(error, res, 'Support Message');
      }
  });

  // -- ADMIN ROUTES --

  app.get('/api/admin/check', isAuthenticated, async (req: AuthenticatedRequest, res) => {
      const access = await accessFor(req.user.claims.sub);
      res.json({ isAdmin: access.isAdmin, isOwner: access.isOwner });
  });

  app.get('/api/admin/stats', isAuthenticated, isAdmin, async (_req, res) => {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const sevenDaysAgo = new Date(startOfToday);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const [
        userCount, topicCount, revenueStats, waitlistCount,
        newUsersToday, newTopicsToday, newUsers7d, newTopics7d,
      ] = await Promise.all([
        storage.getUserCount(),
        storage.getTopicCount(),
        storage.getRevenueStats(),
        storage.getWaitlistCount(),
        storage.getUserCount(startOfToday),
        storage.getTopicCount(startOfToday),
        storage.getUserCount(sevenDaysAgo),
        storage.getTopicCount(sevenDaysAgo),
      ]);

      res.json({
          totalUsers: userCount,
          totalTopics: topicCount,
          totalRevenue: revenueStats.totalRevenue,
          topicPurchases: revenueStats.topicPurchases,
          proSubscriptions: revenueStats.proSubscriptions,
          waitlistCount,
          newUsersToday,
          newTopicsToday,
          newUsersLast7Days: newUsers7d,
          newTopicsLast7Days: newTopics7d,
      });
  });

  app.get('/api/admin/users', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const { limit, offset, startDate, endDate } = adminListQuery(req.query);
      const [users, total] = await Promise.all([
        storage.getAllUsers(limit, offset, startDate, endDate),
        storage.getUserCount(startDate, endDate),
      ]);
      res.json({ users, total, limit, offset });
    } catch (error) {
      return handleError(error, res, 'Admin Users');
    }
  });

  // Only owners (ADMIN_EMAILS) can give or remove admin access, and an
  // owner's own access can't be removed from the dashboard.
  const isOwner = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const access = await accessFor((req as AuthenticatedRequest).user?.claims?.sub);
      if (!access.isOwner) throw Errors.forbidden("Only the owner can change admin access");
      next();
    } catch (error) {
      handleError(error, res, 'Owner Check');
    }
  };

  const setAdmin = async (target: { id: string; email: string | null } | undefined, makeAdmin: boolean) => {
    if (!target) throw Errors.notFound('User');
    if (!makeAdmin && isOwnerEmail(target.email)) {
      throw Errors.badRequest("The owner's access can't be removed");
    }
    return storage.setUserAdmin(target.id, makeAdmin);
  };

  app.patch('/api/admin/users/:userId/admin', isAuthenticated, isOwner, async (req: Request, res) => {
    try {
      if (typeof req.body?.isAdmin !== 'boolean') throw Errors.badRequest('isAdmin must be true or false');
      const user = await setAdmin(await storage.getUser(req.params.userId), req.body.isAdmin);
      res.json(user);
    } catch (error) {
      handleError(error, res, 'Set Admin');
    }
  });

  // Give admin access by email. The person must have signed in once.
  app.post('/api/admin/admins', isAuthenticated, isOwner, async (req: Request, res) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        throw Errors.badRequest('Enter a valid email address');
      }
      const target = await storage.getUserByEmail(email);
      if (!target) {
        throw new AppError('No account with that email yet. Ask them to sign in to BasicsTutor once with Google, then try again.', 404, 'NOT_FOUND');
      }
      res.json(await setAdmin(target, true));
    } catch (error) {
      handleError(error, res, 'Add Admin');
    }
  });

  app.delete('/api/admin/admins/:userId', isAuthenticated, isOwner, async (req: Request, res) => {
    try {
      res.json(await setAdmin(await storage.getUser(req.params.userId), false));
    } catch (error) {
      handleError(error, res, 'Remove Admin');
    }
  });

  app.patch('/api/admin/users/:userId/pro', isAuthenticated, isAdmin, async (req: AuthenticatedRequest, res) => {
      const user = await storage.setUserPro(req.params.userId, req.body.isPro, req.body.expiresAt ? new Date(req.body.expiresAt) : undefined);
      res.json(user);
  });

  app.get('/api/admin/topics', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const { limit, offset, startDate, endDate } = adminListQuery(req.query);
      const [topics, total] = await Promise.all([
        storage.getAllTopics(limit, offset, startDate, endDate),
        storage.getTopicCount(startDate, endDate),
      ]);
      res.json({ topics, total, limit, offset });
    } catch (error) {
      return handleError(error, res, 'Admin Topics');
    }
  });

  app.patch('/api/admin/topics/:topicId', isAuthenticated, isAdmin, validate(TopicUpdateSchema), async (req: AuthenticatedRequest, res) => {
      try {
        const topic = await storage.updateTopic(req.params.topicId, req.body);
        if (!topic) throw Errors.notFound('Topic');
        res.json(topic);
      } catch (error) {
        return handleError(error, res, 'Admin Topic Update');
      }
  });

  app.delete('/api/admin/topics/:topicId', isAuthenticated, isAdmin, async (req: AuthenticatedRequest, res) => {
      await storage.deleteTopicById(req.params.topicId);
      res.json({ success: true });
  });
  
  // Lessons held by the publish gate (server/safety.ts), for review.
  app.get('/api/admin/held', isAuthenticated, isAdmin, async (_req: Request, res) => {
    try {
      const held = (await storage.getAllTopics(500, 0)).filter((t) => !t.isPublic && moderationOf(t)?.held);
      res.json(held.map((t) => ({ id: t.id, title: t.title, slug: t.slug, level: t.level, createdAt: t.createdAt, confidenceScore: t.confidenceScore, moderation: moderationOf(t) })));
    } catch (error) {
      return handleError(error, res, 'Admin Held');
    }
  });

  // Publish a held lesson after review (clears the hold).
  app.post('/api/admin/held/:topicId/publish', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const topic = await storage.getTopic(req.params.topicId);
      if (!topic) throw Errors.notFound('Topic');
      const mod = moderationOf(topic);
      await storage.updateTopic(topic.id, {
        isPublic: true,
        validationData: { ...((topic.validationData as object) ?? {}), moderation: { ...(mod ?? {}), held: false, status: 'approved', reviewedAt: new Date().toISOString() } },
      } as any);
      res.json({ success: true });
    } catch (error) {
      return handleError(error, res, 'Admin Publish');
    }
  });

  // Where lesson reads come from (Admin > Traffic).
  app.get('/api/admin/traffic', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const days = Math.min(90, Math.max(1, parseInt(String(req.query.days || "7"), 10) || 7));
      const [traffic, intake, spend, testPrep, signup, creatures, visits] = await Promise.all([storage.getTrafficSummary(days), storage.getIntakeSummary(days), spendSummary(days), testPrepSummary(days), signupSummary(days), creatureSummary(days), visitSummary(days)]);
      res.json({ ...traffic, intake, spend, testPrep, signup, creatures, visits });
    } catch (error) {
      return handleError(error, res, 'Admin Traffic');
    }
  });

  // Reader feedback overview + self-heal history (Admin > Feedback).
  app.get('/api/admin/feedback', isAuthenticated, isAdmin, async (_req: Request, res) => {
    try {
      const [stats, versions] = await Promise.all([
        storage.getFeedbackStats(),
        storage.getRecentTopicVersions(30),
      ]);
      const flagged = new Set(selectHealCandidates(stats).map((c) => c.stats.topicId));
      res.json({
        topics: stats.map((s) => ({ ...s, flagged: flagged.has(s.topicId) })),
        versions: versions.map(({ snapshot: _s, ...v }) => v), // snapshots are large; not needed in the list
      });
    } catch (error) {
      return handleError(error, res, 'Admin Feedback');
    }
  });

  app.get('/api/admin/topics/:topicId/feedback', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const topic = await storage.getTopic(req.params.topicId);
      if (!topic) throw Errors.notFound('Topic');
      res.json(await storage.getFeedbackComments(topic.id, topic.contentVersion ?? 1, 100));
    } catch (error) {
      return handleError(error, res, 'Admin Topic Feedback');
    }
  });

  // One-click undo of a self-heal / regeneration (the replaced content is
  // itself snapshotted first, so a restore can be undone too).
  app.post('/api/admin/topic-versions/:versionId/restore', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const topic = await restoreTopicVersion(req.params.versionId);
      res.json({ success: true, slug: topic.slug });
    } catch (error) {
      if (error instanceof Error && /not found/i.test(error.message)) return handleError(Errors.notFound('Version'), res, 'Admin Restore');
      return handleError(error, res, 'Admin Restore');
    }
  });

  // Goals and the goals agent's proposals (Admin > Goals, docs/GOALS.md).
  app.get('/api/admin/goals', isAuthenticated, isAdmin, async (_req, res) => {
    try {
      res.json(await goalsOverview());
    } catch (error) {
      return handleError(error, res, 'Admin Goals');
    }
  });

  app.post('/api/admin/proposals/:id', isAuthenticated, isAdmin, validate(ProposalDecisionSchema), async (req: Request, res) => {
    try {
      if (!(await decideProposal(req.params.id, req.body.decision))) throw Errors.badRequest('This proposal was already decided');
      res.json({ success: true });
    } catch (error) {
      return handleError(error, res, 'Admin Proposal');
    }
  });

  app.get('/api/admin/support', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const { limit, offset, ...filters } = adminListQuery(req.query);
      const [requests, total] = await Promise.all([
        storage.getAllSupportRequests(filters, limit, offset),
        storage.getSupportRequestCount(filters),
      ]);
      res.json({ requests, total, limit, offset });
    } catch (error) {
      return handleError(error, res, 'Admin Support');
    }
  });
  
  app.patch('/api/admin/support/:id', isAuthenticated, isAdmin, validate(SupportRequestUpdateSchema), async (req: AuthenticatedRequest, res) => {
      try {
        const updated = await storage.updateSupportRequest(req.params.id, req.body);
        if (!updated) throw Errors.notFound('Support request');
        res.json(updated);
      } catch (error) {
        return handleError(error, res, 'Admin Support Update');
      }
  });

  app.get('/api/admin/purchases', isAuthenticated, isAdmin, async (req: Request, res) => {
    try {
      const { limit, offset, startDate, endDate } = adminListQuery(req.query);
      res.json({ purchases: await storage.getAllTopicPurchases(limit, offset, startDate, endDate), limit, offset });
    } catch (error) {
      return handleError(error, res, 'Admin Purchases');
    }
  });
  
  app.get('/api/admin/admins', isAuthenticated, isAdmin, async (req: AuthenticatedRequest, res) => {
      const admins = await storage.getAdminUsers();
      res.json(admins.map((a) => ({ ...a, isOwner: isOwnerEmail(a.email) })));
  });

  app.get('/api/admin/merch', isAuthenticated, isAdmin, async (_req: Request, res) => {
    try {
      res.json(await merchSummary());
    } catch (error) {
      handleError(error, res, 'Merch Requests');
    }
  });

  app.get('/api/admin/waitlist', isAuthenticated, isAdmin, async (req: Request, res) => {
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;
      const entries = await storage.getWaitlist(limit, offset);
      const total = await storage.getWaitlistCount();
      res.json({ entries, total, limit, offset });
  });

  return httpServer;
}
