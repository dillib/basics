import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { getStripePublishableKey } from "./stripeClient";
import { config, validateConfig, printConfigSummary } from "./config";
import { registerShutdownHandlers } from "./shutdown";
import { setupSecurity, apiLimiter, lessonReadLimiter, isLessonRead } from "./security";
import { canonicalHostRedirect } from "./seo";

const app = express();
const httpServer = createServer(app);

// Security headers, CORS, and CSP (must run before routes).
setupSecurity(app);

// Use raw body for Stripe webhook (signature verification needs the raw bytes).
app.use((req, res, next) => {
  if (req.originalUrl === "/api/stripe/webhook") {
    express.raw({ type: "application/json" })(req, res, next);
  } else if (req.method === "POST" && req.originalUrl === "/api/test-prep") {
    // Pasted homework can include up to 10 shrunk images (server/test-prep/routes.ts).
    express.json({ limit: "12mb" })(req, res, next);
  } else {
    express.json({ limit: "1mb" })(req, res, next);
  }
});

app.use(express.urlencoded({ extended: false, limit: "1mb" }));

// One host for search engines: basicstutor.com -> www.basicstutor.com (301).
// Pages only; /api keeps its host (see canonicalHostRedirect).
app.use((req, res, next) => {
  const to = canonicalHostRedirect(req.method, req.get("host"), req.originalUrl);
  return to ? res.redirect(301, to) : next();
});

// General API rate limit (specific endpoints like AI generation and the
// tutor add their own, stricter limiters on top of this). Stripe's webhook
// is signature-verified, not user-driven, so it's exempt.
app.use('/api', (req, res, next) => {
  if (req.path === '/stripe/webhook') return next();
  // A lesson page's own reads have a separate, higher cap (see isLessonRead).
  if (isLessonRead(req.method, req.path)) return lessonReadLimiter(req, res, next);
  return apiLimiter(req, res, next);
});

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  // Validate configuration
  try {
    validateConfig();
    if (!config.server.isProduction) {
      printConfigSummary();
    }
  } catch (error) {
    console.error('❌ Configuration Error:');
    console.error(error instanceof Error ? error.message : error);
    console.error('\nPlease check your .env file or environment configuration.');
    console.error('See .env.example for required variables.');
    process.exit(1);
  }

  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    // Log server-side; never re-throw from an error handler (that would crash
    // the process / trigger shutdown after the response has already been sent).
    if (status >= 500) {
      console.error("[Unhandled Error]", err);
    }

    if (!res.headersSent) {
      res.status(status).json({ message });
    }
  });

  if (config.server.isProduction) {
    serveStatic(app);
  } else {
    // Serve static files from client/public in development mode
    const path = await import("path");
    app.use(express.static(path.resolve(import.meta.dirname, "..", "client", "public")));

    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  httpServer.listen(
    {
      port: config.server.port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${config.server.port}`);

      // Register graceful shutdown handlers
      registerShutdownHandlers(httpServer);

      // One-time approved lesson fixes (server/content-fixes.ts); no-op once done.
      import("./content-fixes").then((m) => m.scheduleContentFixes()).catch((err) => console.warn("[ContentFixes] not scheduled:", err?.message));

      // IndexNow: announce recently changed worksheet and subject hub pages (server/indexnow.ts).
      Promise.all([import("./indexnow"), import("./seo"), import("./storage")])
        .then(([{ scheduleSitePagesAnnouncement }, { indexableHubPaths }, { storage }]) =>
          scheduleSitePagesAnnouncement(async () =>
            process.env.DATABASE_URL ? indexableHubPaths((await storage.getPublicTopics()).filter((t) => !t.redirectTo)) : []))
        .catch((err) => console.warn("[IndexNow] announcement not scheduled:", err?.message));

      // Test prep sets expire after 30 days (server/test-prep/store.ts).
      if (process.env.DATABASE_URL) {
        const purge = () => import("./test-prep/store")
          .then(({ purgeExpired }) => purgeExpired())
          .then((n) => { if (n) log(`[TestPrep] purged ${n} expired set(s)`); })
          .catch((err) => console.warn("[TestPrep] purge failed:", err?.message))
          // Kid tutor sessions too (server/kid-tutor/store.ts).
          .then(() => import("./kid-tutor/store"))
          .then(({ purgeExpiredSessions }) => purgeExpiredSessions())
          .then((n) => { if (n) log(`[KidTutor] purged ${n} expired session(s)`); })
          .catch((err) => console.warn("[KidTutor] purge failed:", err?.message))
          // Raw reader questions on lessons: 90 days (server/lesson-qa.ts).
          .then(() => import("./lesson-qa"))
          .then(({ purgeOldQuestions }) => purgeOldQuestions())
          .then((n) => { if (n) log(`[LessonQA] purged ${n} old question(s)`); })
          .catch((err) => console.warn("[LessonQA] purge failed:", err?.message));
        purge();
        setInterval(purge, 24 * 60 * 60 * 1000).unref();
      }
    },
  );
})();
