import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as LocalStrategy } from "passport-local";
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import session from "express-session";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";
import { users } from "@shared/schema";
import type { AuthenticatedRequest } from "./types";
import { isOwnerEmail } from "./admin-access";
import { countStep, signinStep } from "./signup";

export function setupAuth(app: Express) {
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    // connect-pg-simple defaults to a table named "session" (singular); our
    // schema/migration creates "sessions" (plural, matching shared/schema.ts).
    // Without this, every session read/write hits a nonexistent table --
    // masked until now because saveUninitialized:false means no session row
    // is ever written during anonymous browsing, only on a real login.
    tableName: 'sessions',
    createTableIfMissing: false, // Table created by migration
  });

  app.set("trust proxy", 1);
  app.use(
    session({
      secret: process.env.SESSION_SECRET!, // Validated at startup
      resave: false,
      saveUninitialized: false,
      store: sessionStore,
      cookie: {
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
      },
    })
  );

  app.use(passport.initialize());
  app.use(passport.session());

  // Google Strategy
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          callbackURL: "/api/auth/google/callback",
          proxy: true,
        },
        async (accessToken, refreshToken, profile, done) => {
          try {
            const email = profile.emails?.[0]?.value;
            const googleId = profile.id;

            // Owners (ADMIN_EMAILS) are always admins. See admin-access.ts.
            const isAdmin = isOwnerEmail(email);

            const user = await storage.upsertUser({
              id: googleId, // Use Google ID as stable ID
              email: email,
              firstName: profile.name?.givenName || "User",
              lastName: profile.name?.familyName || "",
              profileImageUrl: profile.photos?.[0]?.value,
            });

            if (isAdmin && !user.isAdmin) {
               await storage.setUserAdmin(user.id, true);
               user.isAdmin = true;
            }

            // Normalize user object for session
            const sessionUser = {
              claims: {
                sub: user.id,
                email: user.email,
                first_name: user.firstName,
                last_name: user.lastName,
                picture: user.profileImageUrl,
              },
            };
            
            return done(null, sessionUser);
          } catch (err) {
            return done(err as Error, undefined);
          }
        }
      )
    );
  }

  passport.serializeUser((user, done) => {
    done(null, user);
  });

  passport.deserializeUser((user: Express.User, done) => {
    done(null, user);
  });

  // Routes
  app.get("/api/login", (req, res) => {
    // Check if Google OAuth is configured
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(500).json({
        error: "Google OAuth not configured",
        message: "Please configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables"
      });
    }
    void countStep(signinStep(req.query.from));
    // Redirect to Google Login
    res.redirect("/api/auth/google");
  });

  app.get(
    "/api/auth/google",
    (req, res, next) => {
      // Check if Google OAuth is configured
      if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
        return res.status(500).json({
          error: "Google OAuth not configured",
          message: "Please configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Render dashboard"
        });
      }
      next();
    },
    passport.authenticate("google", { scope: ["profile", "email"] })
  );

  app.get(
    "/api/auth/google/callback",
    passport.authenticate("google", {
      failureRedirect: "/api/auth/cancelled",
    }),
    (req, res) => {
      res.redirect("/");
    }
  );

  // They pressed Cancel at Google. The app returns them to the page they were on.
  app.get("/api/auth/cancelled", (_req, res) => {
    void countStep("signin_cancelled");
    res.redirect("/?signin=cancelled");
  });

  app.get("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      res.redirect("/");
    });
  });

  app.get("/api/user", isAuthenticated, async (req: AuthenticatedRequest, res) => {
    const userId = req.user.claims.sub;
    const user = await storage.getUser(userId);
    res.json(user);
  });
}

// Middleware to check if user is authenticated
export function isAuthenticated(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated()) {
    return next();
  }
  res.status(401).json({ message: "Unauthorized" });
}
