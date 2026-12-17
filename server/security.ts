import type { Express, Request } from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit, { type Options as RateLimitOptions } from "express-rate-limit";
import { config } from "./config";

/**
 * Security middleware: HTTP security headers (helmet), CORS, and a sensible
 * Content-Security-Policy that allows the resources this app actually loads
 * (Google Fonts, Google profile images, same-origin bundle).
 *
 * CSP is only enabled in production because the Vite dev server relies on
 * inline scripts / eval / websocket connections that a strict CSP would block.
 */
export function setupSecurity(app: Express): void {
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      // No configured origins => same-origin only (the SPA is served by this
      // server), which is the safe default. Add ALLOWED_ORIGINS for any
      // external clients.
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true,
    }),
  );

  app.use(
    helmet({
      contentSecurityPolicy: config.server.isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              // Cloudflare Web Analytics beacon (client/index.html) -- DNS-only
              // mode means Cloudflare can't auto-inject it via proxy, so it's a
              // real <script> tag that needs an explicit CSP allowance.
              scriptSrc: ["'self'", "https://static.cloudflareinsights.com"],
              // Tailwind + framer-motion apply inline style attributes.
              styleSrc: ["'self'", "'unsafe-inline'"],
              // Fonts are bundled (client/src/main.tsx), never loaded from Google.
              fontSrc: ["'self'", "data:"],
              imgSrc: ["'self'", "data:", "https:"],
              connectSrc: ["'self'", "https://api.stripe.com", "https://cloudflareinsights.com", "https://static.cloudflareinsights.com"],
              frameSrc: ["'self'", "https://js.stripe.com", "https://hooks.stripe.com"],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'", "https://checkout.stripe.com"],
              frameAncestors: ["'self'"],
              upgradeInsecureRequests: [],
            },
          }
        : false,
      // Allow cross-origin loading of static assets (images, fonts, PDFs).
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
}

/**
 * The visitor's real IP. Every request to Render passes through Cloudflare,
 * which sets CF-Connecting-IP to the connecting visitor (overwriting any value
 * a client sends). req.ip (trust proxy) can instead be a Cloudflare hop when
 * our own Cloudflare zone proxies in front of Render's, which would put every
 * visitor behind one rate-limit key.
 */
export function clientIp(req: Request): string | undefined {
  const cf = req.headers["cf-connecting-ip"];
  return (typeof cf === "string" && cf) || req.ip;
}

/** Identify the client by authenticated user id when available, else by IP. */
function clientKey(req: Request): string {
  const userId = (req as any).user?.claims?.sub;
  return userId ? `user:${userId}` : `ip:${clientIp(req)}`;
}

const sharedOptions: Partial<RateLimitOptions> = {
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientKey,
  // Don't rate-limit in the test environment.
  skip: () => config.server.isTest,
};

/**
 * Broad limiter for the whole API surface. Generous enough not to affect normal
 * browsing, strict enough to blunt scraping / abuse.
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  message: { message: "Too many requests. Please slow down and try again shortly." },
  ...sharedOptions,
});

/**
 * The read-only GETs a lesson page makes as it renders: the lesson, its
 * principles, FAQ, related lessons, photos, the access check and who's signed
 * in. About seven per page view. Under the general 300-per-15-minutes cap a
 * search engine's renderer (a few shared IPs fetching many lessons) got 429s,
 * the page then showed "Topic Not Found", and Search Console filed the lesson
 * as a soft 404. These are cheap database reads with no AI cost, so they get
 * their own, much higher cap instead.
 */
const LESSON_READ_PATHS = [
  /^\/topics\/(?!search$|trending$|generate$)[^/]+$/,
  /^\/topics\/[^/]+\/(principles|faq|related|photos)$/,
  /^\/user\/can-access-topic\/[^/]+$/,
  /^\/auth\/user$/,
];

/** True for a GET under /api that a lesson page makes as it renders (path is relative to /api). */
export function isLessonRead(method: string, path: string): boolean {
  return method === "GET" && LESSON_READ_PATHS.some((re) => re.test(path));
}

export const lessonReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000,
  message: { message: "Too many requests. Please slow down and try again shortly." },
  ...sharedOptions,
});

/**
 * Strict limiter for the expensive, AI-backed generation endpoints. These call
 * Gemini and write to the database, so unbounded access is both a cost and an
 * abuse risk. Keyed per user/IP.
 */
export const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.AI_RATE_LIMIT_PER_HOUR || "20", 10),
  message: {
    message:
      "You've reached the hourly limit for generating new topics. Please try again later or sign in for higher limits.",
  },
  ...sharedOptions,
});

/** Lighter limiter for the instant "quick search" preview endpoint. */
export const quickSearchLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: parseInt(process.env.QUICK_SEARCH_RATE_LIMIT_PER_MIN || "30", 10),
  message: { message: "Too many searches. Please wait a moment and try again." },
  ...sharedOptions,
});

/** Thumbs up/down + feedback on lessons: generous for real readers, not for scripts. */
export const feedbackLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 60,
  message: { message: "Too much feedback at once. Please try again later." },
  ...sharedOptions,
});

/** Lesson-view beacons: one per lesson opened, so generous, but bounds scripted inflation. */
export const viewLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 300,
  message: { message: "Too many requests." },
  ...sharedOptions,
});

/** Limiter for public write endpoints like waitlist / support submissions. */
export const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  message: { message: "Too many submissions. Please try again later." },
  ...sharedOptions,
});

/** New test-prep sets: each one is several model calls (server/test-prep). */
export const testPrepLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.TEST_PREP_RATE_LIMIT_PER_HOUR || "10", 10),
  message: { message: "You've made a lot of study sets this hour. Please try again a bit later." },
  ...sharedOptions,
});

/** Edits to a study set's questions: each one re-prepares a question (model calls). */
export const testPrepEditLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.TEST_PREP_EDIT_RATE_LIMIT_PER_HOUR || "40", 10),
  message: { message: "That's a lot of edits this hour. Please try again a bit later." },
  ...sharedOptions,
});

/** Choosing a lesson's photo references (server/photos.ts): only uncached lessons reach this. */
export const photosLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.PHOTOS_RATE_LIMIT_PER_HOUR || "20", 10),
  message: { message: "Please try again a bit later." },
  ...sharedOptions,
});

/** Follow-up questions on a lesson (server/lesson-qa.ts): one model call each. */
export const lessonAskLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.LESSON_ASK_RATE_LIMIT_PER_HOUR || "30", 10),
  message: { message: "You've asked a lot of questions this hour! Please try again a bit later." },
  ...sharedOptions,
});

/** "Go deeper" writing (server/deep-dive.ts): only uncached principles reach this. */
export const deepDiveLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.DEEP_DIVE_RATE_LIMIT_PER_HOUR || "20", 10),
  message: { message: "You've gone deep on a lot of ideas this hour. Please try again a bit later." },
  ...sharedOptions,
});

/** Kid tutor (/tutor): new problems. Each one is a planning call (the model solves it). */
export const kidTutorStartLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.KID_TUTOR_START_RATE_LIMIT_PER_HOUR || "30", 10),
  message: { message: "That's a lot of problems this hour! Take a break and come back soon." },
  ...sharedOptions,
});

/** Kid tutor chat turns (one small model call each, ~$0.001). Kids send many short messages. */
export const kidTutorLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.KID_TUTOR_RATE_LIMIT_PER_HOUR || "200", 10),
  message: { message: "We've talked a lot this hour! Take a break and come back soon." },
  ...sharedOptions,
});

/** Limiter for AI Tutor messages — each one is a Gemini call, so this is the
 * expensive endpoint; session lookup/creation itself is plain DB IO and
 * covered by the general apiLimiter instead. */
export const tutorLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: parseInt(process.env.TUTOR_RATE_LIMIT_PER_HOUR || "40", 10),
  message: { message: "You've reached the hourly limit for AI Tutor messages. Please try again later." },
  ...sharedOptions,
});
