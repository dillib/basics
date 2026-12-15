import { 
  users, topics, principles, quizzes, questions, progress, topicPurchases,
  quizAttempts, principleMastery, reviewSchedule, tutorSessions, tutorMessages,
  supportRequests, supportMessages, generationJobs, waitlistSignups,
  topicFeedback, topicDailyViews, topicVersions, topicDailySources, TRAFFIC_SOURCES,
  type TrafficSource,
  type TopicFeedback, type TopicVersion, type TopicSnapshot, type FeedbackReason,
  type GenerationJob, type InsertGenerationJob,
  type WaitlistSignup, type InsertWaitlistSignup,
  type User, type InsertUser,
  type Topic, type InsertTopic,
  type Principle, type InsertPrinciple,
  type Quiz, type InsertQuiz,
  type Question, type InsertQuestion,
  type Progress, type InsertProgress,
  type TopicPurchase, type InsertTopicPurchase,
  type QuizAttempt, type InsertQuizAttempt,
  type PrincipleMastery, type InsertPrincipleMastery,
  type ReviewSchedule, type InsertReviewSchedule,
  type TutorSession, type InsertTutorSession,
  type TutorMessage, type InsertTutorMessage,
  type SupportRequest, type InsertSupportRequest,
  type SupportMessage, type InsertSupportMessage
} from "@shared/schema";
import { db } from "./db";
import { eq, ne, and, desc, inArray, sql, lte, gte, lt, asc, ilike } from "drizzle-orm";
import { escapeLikePattern } from "./search-utils";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<InsertUser>): Promise<User | undefined>;
  
  getTopic(id: string): Promise<Topic | undefined>;
  getTopicBySlug(slug: string): Promise<Topic | undefined>;
  getTopicsByUser(userId: string): Promise<Topic[]>;
  getTopicsByIds(ids: string[]): Promise<Topic[]>;
  getPublicTopics(): Promise<Topic[]>;
  searchPublicTopics(query: string, limit?: number): Promise<Topic[]>;
  getSampleTopics(): Promise<Topic[]>;
  getRelatedTopics(topicId: string, category: string | null, limit?: number): Promise<Topic[]>;
  getTrendingTopics(): Promise<Topic[]>;
  clearTrendingFlags(): Promise<void>;
  createTopic(topic: InsertTopic): Promise<Topic>;
  updateTopic(id: string, updates: Partial<InsertTopic>): Promise<Topic | undefined>;
  
  getPrinciplesByTopic(topicId: string): Promise<Principle[]>;
  getPrinciplesByIds(ids: string[]): Promise<Principle[]>;
  updatePrincipleVisual(id: string, visualType: string, visualData: unknown): Promise<void>;
  createPrinciple(principle: InsertPrinciple): Promise<Principle>;
  createPrinciples(principles: InsertPrinciple[]): Promise<Principle[]>;
  deletePrinciplesByTopic(topicId: string): Promise<void>;
  replaceTopicPrinciples(topicId: string, next: InsertPrinciple[]): Promise<void>;

  // Reader feedback, views, and content versions (self-heal)
  recordTopicView(topicId: string, visit?: { source: TrafficSource; refHost: string }): Promise<void>;
  getTrafficSummary(days: number): Promise<TrafficSummary>;
  recordIntake(action: string): Promise<void>;
  getIntakeSummary(days: number): Promise<Record<string, number>>;
  upsertTopicFeedback(entry: NewTopicFeedback): Promise<TopicFeedback>;
  getFeedbackStats(opts?: { topicIds?: string[] }): Promise<TopicFeedbackStats[]>;
  getFeedbackComments(topicId: string, contentVersion: number, limit?: number): Promise<Pick<TopicFeedback, "vote" | "reasons" | "comment" | "createdAt">[]>;
  createTopicVersion(entry: { topicId: string; contentVersion: number; snapshot: TopicSnapshot; reason: string }): Promise<TopicVersion>;
  getTopicVersion(id: string): Promise<TopicVersion | undefined>;
  getRecentTopicVersions(limit?: number): Promise<(TopicVersion & { title: string; slug: string })[]>;
  markTopicVersionRestored(id: string): Promise<void>;

  getQuiz(id: string): Promise<Quiz | undefined>;
  getQuizzesByTopic(topicId: string): Promise<Quiz[]>;
  createQuiz(quiz: InsertQuiz): Promise<Quiz>;
  updateQuiz(id: string, updates: Partial<Quiz>): Promise<Quiz | undefined>;
  
  getQuestionsByQuiz(quizId: string): Promise<Question[]>;
  createQuestions(questions: InsertQuestion[]): Promise<Question[]>;
  updateQuestion(id: string, updates: Partial<Question>): Promise<Question | undefined>;
  
  getProgress(userId: string, topicId: string): Promise<Progress | undefined>;
  getProgressByUser(userId: string): Promise<Progress[]>;
  upsertProgress(progress: InsertProgress): Promise<Progress>;
  getMonthlyMasteryCounts(monthStart: Date, monthEnd: Date): Promise<{ userId: string; count: number }[]>;

  getTopicPurchase(userId: string, topicId: string): Promise<TopicPurchase | undefined>;
  getTopicPurchasesByUser(userId: string): Promise<TopicPurchase[]>;
  createTopicPurchase(purchase: InsertTopicPurchase): Promise<TopicPurchase>;
  updateTopicPurchase(id: string, updates: Partial<TopicPurchase>): Promise<TopicPurchase | undefined>;
  hasUserPurchasedTopic(userId: string, topicId: string): Promise<boolean>;
  updateUserStripeInfo(userId: string, stripeInfo: { stripeCustomerId?: string; stripeSubscriptionId?: string }): Promise<User | undefined>;
  
  // Quiz Attempts & Analytics
  createQuizAttempt(attempt: InsertQuizAttempt): Promise<QuizAttempt>;
  getQuizAttemptsByUser(userId: string): Promise<QuizAttempt[]>;
  getQuizAttemptsByTopic(userId: string, topicId: string): Promise<QuizAttempt[]>;
  
  // Principle Mastery
  getPrincipleMastery(userId: string, principleId: string): Promise<PrincipleMastery | undefined>;
  getPrincipleMasteryByUser(userId: string): Promise<PrincipleMastery[]>;
  getPrincipleMasteryByTopic(userId: string, topicId: string): Promise<PrincipleMastery[]>;
  upsertPrincipleMastery(mastery: InsertPrincipleMastery): Promise<PrincipleMastery>;
  
  // Spaced Repetition
  getReviewSchedule(userId: string, principleId: string): Promise<ReviewSchedule | undefined>;
  getReviewScheduleById(id: string): Promise<ReviewSchedule | undefined>;
  getDueReviews(userId: string, limit?: number): Promise<ReviewSchedule[]>;
  getDueReviewCount(userId: string): Promise<number>;
  getReviewCountByUser(userId: string): Promise<number>;
  getUsersWithDueReviews(): Promise<{ id: string; email: string; firstName: string | null; dueCount: number }[]>;
  ensureReviewsScheduled(rows: InsertReviewSchedule[]): Promise<void>;
  upsertReviewSchedule(schedule: InsertReviewSchedule): Promise<ReviewSchedule>;
  updateReviewSchedule(id: string, updates: Partial<ReviewSchedule>): Promise<ReviewSchedule | undefined>;
  
  // Tutor Sessions
  createTutorSession(session: InsertTutorSession): Promise<TutorSession>;
  getTutorSession(sessionId: string): Promise<TutorSession | undefined>;
  getTutorSessionsByUser(userId: string): Promise<TutorSession[]>;
  getTutorSessionByTopicAndPrinciple(userId: string, topicId: string, principleId?: string): Promise<TutorSession | undefined>;
  
  // Tutor Messages
  createTutorMessage(message: InsertTutorMessage): Promise<TutorMessage>;
  getTutorMessagesBySession(sessionId: string): Promise<TutorMessage[]>;
  
  // Admin Methods
  getAllUsers(limit?: number, offset?: number, startDate?: Date, endDate?: Date): Promise<User[]>;
  getUserCount(startDate?: Date, endDate?: Date): Promise<number>;
  getAllTopics(limit?: number, offset?: number, startDate?: Date, endDate?: Date): Promise<Topic[]>;
  getTopicCount(startDate?: Date, endDate?: Date): Promise<number>;
  getAllTopicPurchases(limit?: number, offset?: number, startDate?: Date, endDate?: Date): Promise<TopicPurchase[]>;
  getRevenueStats(): Promise<{ totalRevenue: number; topicPurchases: number; proSubscriptions: number }>;
  setUserAdmin(userId: string, isAdmin: boolean): Promise<User | undefined>;
  setUserPro(userId: string, isPro: boolean, expiresAt?: Date): Promise<User | undefined>;
  deleteTopicById(id: string): Promise<void>;
  
  // Support Requests
  createSupportRequest(request: InsertSupportRequest): Promise<SupportRequest>;
  getSupportRequest(id: string): Promise<SupportRequest | undefined>;
  getSupportRequestsByUser(userId: string): Promise<SupportRequest[]>;
  getAllSupportRequests(filters?: { status?: string; type?: string; priority?: string; startDate?: Date; endDate?: Date }, limit?: number, offset?: number): Promise<SupportRequest[]>;
  getSupportRequestCount(filters?: { status?: string; type?: string; priority?: string; startDate?: Date; endDate?: Date }): Promise<number>;
  updateSupportRequest(id: string, updates: Partial<SupportRequest>): Promise<SupportRequest | undefined>;
  
  // Support Messages
  createSupportMessage(message: InsertSupportMessage): Promise<SupportMessage>;
  getSupportMessagesByRequest(requestId: string): Promise<SupportMessage[]>;
  
  // Admin Users (for assignment dropdown)
  getAdminUsers(): Promise<User[]>;
  getUserByEmail(email: string): Promise<User | undefined>;

  // Generation Jobs (async topic generation)
  createGenerationJob(job: InsertGenerationJob): Promise<GenerationJob>;
  getGenerationJob(id: string): Promise<GenerationJob | undefined>;
  updateGenerationJob(id: string, updates: Partial<GenerationJob>): Promise<GenerationJob | undefined>;

  // Waitlist
  addToWaitlist(entry: InsertWaitlistSignup): Promise<WaitlistSignup | undefined>;
  getWaitlist(limit?: number, offset?: number): Promise<WaitlistSignup[]>;
  getWaitlistCount(): Promise<number>;
}

export interface NewTopicFeedback {
  topicId: string;
  contentVersion: number;
  voterKey: string;
  userId: string | null;
  ipHash: string | null;
  vote: 1 | -1;
  reasons: FeedbackReason[] | null;
  comment: string | null;
}

export interface TrafficSummary {
  days: number;
  since: string;
  total: number;
  bySource: Record<TrafficSource, number>;
  topSites: { host: string; source: TrafficSource; views: number }[];
  topLessons: { topicId: string; title: string; slug: string; total: number; bySource: Record<TrafficSource, number> }[];
}

export interface TopicFeedbackStats {
  topicId: string;
  title: string;
  slug: string;
  level: string | null;
  isTrending: boolean;
  confidenceScore: number | null;
  contentVersion: number;
  up: number;
  down: number;
  /** Distinct people (by salted IP) who voted down -- resists one person spamming. */
  downPeople: number;
  reasons: Record<Exclude<FeedbackReason, "other">, number>;
  comments: number;
  views7d: number;
  lastFeedbackAt: Date | null;
  lastReplacedAt: Date | null;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async upsertUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          email: insertUser.email,
          firstName: insertUser.firstName,
          lastName: insertUser.lastName,
          profileImageUrl: insertUser.profileImageUrl,
        },
      })
      .returning();
    return user;
  }

  async updateUser(id: string, updates: Partial<InsertUser>): Promise<User | undefined> {
    const [user] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    return user || undefined;
  }

  async getTopic(id: string): Promise<Topic | undefined> {
    const [topic] = await db.select().from(topics).where(eq(topics.id, id));
    return topic || undefined;
  }

  async getTopicBySlug(slug: string): Promise<Topic | undefined> {
    const [topic] = await db.select().from(topics).where(eq(topics.slug, slug));
    return topic || undefined;
  }

  async getTopicsByUser(userId: string): Promise<Topic[]> {
    return db.select().from(topics).where(eq(topics.userId, userId)).orderBy(desc(topics.createdAt));
  }

  async getTopicsByIds(ids: string[]): Promise<Topic[]> {
    if (ids.length === 0) return [];
    return db.select().from(topics).where(inArray(topics.id, ids));
  }

  async getPublicTopics(): Promise<Topic[]> {
    return db.select().from(topics).where(eq(topics.isPublic, true)).orderBy(desc(topics.createdAt));
  }

  // Instant library search for the hero search-as-you-type suggestions.
  // Pure DB, no AI -- this is the free tier of the tiered search; the AI
  // quick-search only runs when the user explicitly asks for a new lesson.
  // Prefix matches sort above substring matches ("Entro" puts "Entropy"
  // before "Negentropy").
  async searchPublicTopics(query: string, limit = 6): Promise<Topic[]> {
    const escaped = escapeLikePattern(query);
    const prefix = `${escaped}%`;
    return db
      .select()
      .from(topics)
      .where(and(eq(topics.isPublic, true), ilike(topics.title, `%${escaped}%`)))
      .orderBy(sql`CASE WHEN ${topics.title} ILIKE ${prefix} THEN 0 ELSE 1 END`, asc(topics.title))
      .limit(limit);
  }

  async getSampleTopics(): Promise<Topic[]> {
    return db.select().from(topics).where(eq(topics.isSample, true)).orderBy(desc(topics.createdAt));
  }

  // Related topics for internal linking (crawlability + "next lesson" UX):
  // same category first, then top up with other public topics so a page is
  // never a dead end for either readers or Googlebot.
  async getRelatedTopics(topicId: string, category: string | null, limit = 6): Promise<Topic[]> {
    const results: Topic[] = [];
    const seen = new Set<string>([topicId]);

    if (category) {
      const sameCat = await db
        .select()
        .from(topics)
        .where(and(eq(topics.isPublic, true), eq(topics.category, category), ne(topics.id, topicId)))
        .orderBy(desc(topics.createdAt))
        .limit(limit);
      for (const t of sameCat) {
        if (!seen.has(t.id)) {
          results.push(t);
          seen.add(t.id);
        }
      }
    }

    if (results.length < limit) {
      const fill = await db
        .select()
        .from(topics)
        .where(and(eq(topics.isPublic, true), ne(topics.id, topicId)))
        .orderBy(desc(topics.createdAt))
        .limit(limit * 4);
      for (const t of fill) {
        if (results.length >= limit) break;
        if (!seen.has(t.id)) {
          results.push(t);
          seen.add(t.id);
        }
      }
    }

    return results.slice(0, limit);
  }

  async getTrendingTopics(): Promise<Topic[]> {
    return db.select().from(topics).where(and(eq(topics.isTrending, true), eq(topics.isPublic, true))).orderBy(asc(topics.trendingRank));
  }

  async clearTrendingFlags(): Promise<void> {
    await db.update(topics).set({ isTrending: false, trendingRank: null }).where(eq(topics.isTrending, true));
  }

  async createTopic(topic: InsertTopic): Promise<Topic> {
    const [newTopic] = await db.insert(topics).values(topic).returning();
    return newTopic;
  }

  async updateTopic(id: string, updates: Partial<InsertTopic>): Promise<Topic | undefined> {
    const [topic] = await db.update(topics).set(updates).where(eq(topics.id, id)).returning();
    return topic || undefined;
  }

  async getPrinciplesByTopic(topicId: string): Promise<Principle[]> {
    return db.select().from(principles).where(eq(principles.topicId, topicId)).orderBy(principles.orderIndex);
  }

  async getPrinciplesByIds(ids: string[]): Promise<Principle[]> {
    if (ids.length === 0) return [];
    return db.select().from(principles).where(inArray(principles.id, ids));
  }

  async updatePrincipleVisual(id: string, visualType: string, visualData: unknown): Promise<void> {
    await db.update(principles).set({ visualType, visualData }).where(eq(principles.id, id));
  }

  async createPrinciple(principle: InsertPrinciple): Promise<Principle> {
    const [newPrinciple] = await db.insert(principles).values(principle).returning();
    return newPrinciple;
  }

  async createPrinciples(principleList: InsertPrinciple[]): Promise<Principle[]> {
    if (principleList.length === 0) return [];
    return db.insert(principles).values(principleList).returning();
  }

  // Used by the regeneration script to replace a topic's principles wholesale
  // (delete old, insert fresh) without touching the topic row / slug.
  async deletePrinciplesByTopic(topicId: string): Promise<void> {
    await db.delete(principles).where(eq(principles.topicId, topicId));
  }

  /**
   * Swap in a lesson's new principles without breaking what points at the old
   * ones. Quiz questions, mastery, review schedules and tutor sessions
   * reference principle ids, so a plain delete fails (FK) for any lesson
   * someone has studied. Instead: rewrite existing rows in place (ids -- and
   * learners' progress -- survive), insert any extra, and only for principles
   * that no longer exist detach their references before deleting them.
   */
  async replaceTopicPrinciples(topicId: string, next: InsertPrinciple[]): Promise<void> {
    await db.transaction(async (tx) => {
      const current = await tx.select().from(principles)
        .where(eq(principles.topicId, topicId)).orderBy(asc(principles.orderIndex));
      for (let i = 0; i < next.length; i++) {
        const { topicId: _t, ...fields } = next[i];
        if (i < current.length) {
          await tx.update(principles).set({ ...fields, orderIndex: i }).where(eq(principles.id, current[i].id));
        } else {
          await tx.insert(principles).values({ ...next[i], topicId, orderIndex: i });
        }
      }
      const surplus = current.slice(next.length).map((p) => p.id);
      if (surplus.length) {
        await tx.delete(principleMastery).where(inArray(principleMastery.principleId, surplus));
        await tx.delete(reviewSchedule).where(inArray(reviewSchedule.principleId, surplus));
        await tx.update(questions).set({ principleId: null }).where(inArray(questions.principleId, surplus));
        await tx.update(tutorSessions).set({ principleId: null }).where(inArray(tutorSessions.principleId, surplus));
        await tx.delete(principles).where(inArray(principles.id, surplus));
      }
    });
  }

  async recordTopicView(topicId: string, visit?: { source: TrafficSource; refHost: string }): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    await db.insert(topicDailyViews).values({ topicId, day, views: 1 })
      .onConflictDoUpdate({
        target: [topicDailyViews.topicId, topicDailyViews.day],
        set: { views: sql`${topicDailyViews.views} + 1` },
      });
    if (visit) {
      await db.insert(topicDailySources).values({ topicId, day, source: visit.source, refHost: visit.refHost, views: 1 })
        .onConflictDoUpdate({
          target: [topicDailySources.topicId, topicDailySources.day, topicDailySources.source, topicDailySources.refHost],
          set: { views: sql`${topicDailySources.views} + 1` },
        });
    }
  }

  async recordIntake(action: string): Promise<void> {
    const day = new Date().toISOString().slice(0, 10);
    await db.execute(sql`
      INSERT INTO search_intake_daily (day, action, count) VALUES (${day}, ${action.slice(0, 32)}, 1)
      ON CONFLICT (day, action) DO UPDATE SET count = search_intake_daily.count + 1`);
  }

  async getIntakeSummary(days: number): Promise<Record<string, number>> {
    const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
    const r = await db.execute(sql`SELECT action, SUM(count)::int AS n FROM search_intake_daily WHERE day >= ${since} GROUP BY action`);
    return Object.fromEntries((r.rows as { action: string; n: number }[]).map((x) => [x.action, x.n]));
  }

  /** Lesson reads by source over the last `days` days (UTC, including today). */
  async getTrafficSummary(days: number): Promise<TrafficSummary> {
    const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
    const bySourceRows = await db.select({ source: topicDailySources.source, views: sql<number>`SUM(${topicDailySources.views})::int` })
      .from(topicDailySources).where(gte(topicDailySources.day, since)).groupBy(topicDailySources.source);
    const bySource = Object.fromEntries(TRAFFIC_SOURCES.map((s) => [s, 0])) as Record<TrafficSource, number>;
    for (const r of bySourceRows) if (r.source in bySource) bySource[r.source as TrafficSource] = r.views;

    const topSites = await db.select({
        host: topicDailySources.refHost, source: topicDailySources.source,
        views: sql<number>`SUM(${topicDailySources.views})::int`,
      })
      .from(topicDailySources)
      .where(and(gte(topicDailySources.day, since), ne(topicDailySources.refHost, "")))
      .groupBy(topicDailySources.refHost, topicDailySources.source)
      .orderBy(desc(sql`SUM(${topicDailySources.views})`))
      .limit(15);

    const perSource = TRAFFIC_SOURCES.map((s) => sql`, COALESCE(SUM(v.views) FILTER (WHERE v.source = ${s}), 0)::int AS ${sql.identifier(s)}`);
    const lessons = await db.execute(sql`
      SELECT t.id, t.title, t.slug, SUM(v.views)::int AS total ${sql.join(perSource, sql``)}
      FROM topic_daily_sources v JOIN topics t ON t.id = v.topic_id
      WHERE v.day >= ${since}
      GROUP BY t.id
      ORDER BY total DESC
      LIMIT 20
    `);

    return {
      days,
      since,
      total: Object.values(bySource).reduce((a, b) => a + b, 0),
      bySource,
      topSites: topSites as TrafficSummary["topSites"],
      topLessons: (lessons.rows as any[]).map((r) => ({
        topicId: r.id, title: r.title, slug: r.slug, total: r.total,
        bySource: Object.fromEntries(TRAFFIC_SOURCES.map((s) => [s, r[s] ?? 0])) as Record<TrafficSource, number>,
      })),
    };
  }

  async upsertTopicFeedback(entry: NewTopicFeedback): Promise<TopicFeedback> {
    const [row] = await db.insert(topicFeedback).values(entry)
      .onConflictDoUpdate({
        target: [topicFeedback.topicId, topicFeedback.voterKey, topicFeedback.contentVersion],
        set: { vote: entry.vote, reasons: entry.reasons, comment: entry.comment, ipHash: entry.ipHash, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  /** Per-topic feedback on each topic's CURRENT content version, plus 7-day views. */
  async getFeedbackStats(opts: { topicIds?: string[] } = {}): Promise<TopicFeedbackStats[]> {
    const filter = opts.topicIds?.length
      ? sql`AND t.id IN (${sql.join(opts.topicIds.map((id) => sql`${id}`), sql`, `)})`
      : sql``;
    const result = await db.execute(sql`
      SELECT t.id, t.title, t.slug, t.level, t.is_trending, t.confidence_score,
             COALESCE(t.content_version, 1) AS content_version,
             COUNT(*) FILTER (WHERE f.vote = 1)::int AS up,
             COUNT(*) FILTER (WHERE f.vote = -1)::int AS down,
             COUNT(DISTINCT COALESCE(f.ip_hash, f.voter_key)) FILTER (WHERE f.vote = -1)::int AS down_people,
             COUNT(*) FILTER (WHERE f.reasons ? 'inaccurate')::int AS inaccurate,
             COUNT(*) FILTER (WHERE f.reasons ? 'outdated')::int AS outdated,
             COUNT(*) FILTER (WHERE f.reasons ? 'confusing')::int AS confusing,
             COUNT(*) FILTER (WHERE f.reasons ? 'too_basic')::int AS too_basic,
             COUNT(*) FILTER (WHERE f.reasons ? 'too_advanced')::int AS too_advanced,
             COUNT(*) FILTER (WHERE f.comment IS NOT NULL AND f.comment <> '')::int AS comments,
             MAX(f.updated_at) AS last_feedback_at,
             (SELECT COALESCE(SUM(v.views), 0)::int FROM topic_daily_views v
               WHERE v.topic_id = t.id AND v.day >= to_char(NOW() - INTERVAL '7 days', 'YYYY-MM-DD')) AS views_7d,
             (SELECT MAX(tv.created_at) FROM topic_versions tv WHERE tv.topic_id = t.id) AS last_replaced_at
      FROM topics t
      JOIN topic_feedback f ON f.topic_id = t.id AND f.content_version = COALESCE(t.content_version, 1)
      WHERE TRUE ${filter}
      GROUP BY t.id
      ORDER BY down DESC, up DESC
      LIMIT 500
    `);
    return (result.rows as any[]).map((r) => ({
      topicId: r.id, title: r.title, slug: r.slug, level: r.level, isTrending: !!r.is_trending,
      confidenceScore: r.confidence_score, contentVersion: Number(r.content_version),
      up: r.up, down: r.down, downPeople: r.down_people,
      reasons: { inaccurate: r.inaccurate, outdated: r.outdated, confusing: r.confusing, too_basic: r.too_basic, too_advanced: r.too_advanced },
      comments: r.comments, views7d: r.views_7d,
      lastFeedbackAt: r.last_feedback_at ? new Date(r.last_feedback_at) : null,
      lastReplacedAt: r.last_replaced_at ? new Date(r.last_replaced_at) : null,
    }));
  }

  async getFeedbackComments(topicId: string, contentVersion: number, limit = 25) {
    return db.select({ vote: topicFeedback.vote, reasons: topicFeedback.reasons, comment: topicFeedback.comment, createdAt: topicFeedback.createdAt })
      .from(topicFeedback)
      .where(and(eq(topicFeedback.topicId, topicId), eq(topicFeedback.contentVersion, contentVersion), eq(topicFeedback.vote, -1)))
      .orderBy(desc(topicFeedback.updatedAt))
      .limit(limit);
  }

  async createTopicVersion(entry: { topicId: string; contentVersion: number; snapshot: TopicSnapshot; reason: string }): Promise<TopicVersion> {
    const [row] = await db.insert(topicVersions).values(entry).returning();
    return row;
  }

  async getTopicVersion(id: string): Promise<TopicVersion | undefined> {
    const [row] = await db.select().from(topicVersions).where(eq(topicVersions.id, id));
    return row || undefined;
  }

  async getRecentTopicVersions(limit = 30) {
    const rows = await db.select({ v: topicVersions, title: topics.title, slug: topics.slug })
      .from(topicVersions).innerJoin(topics, eq(topics.id, topicVersions.topicId))
      .orderBy(desc(topicVersions.createdAt)).limit(limit);
    return rows.map((r) => ({ ...r.v, title: r.title, slug: r.slug }));
  }

  async markTopicVersionRestored(id: string): Promise<void> {
    await db.update(topicVersions).set({ restoredAt: new Date() }).where(eq(topicVersions.id, id));
  }

  async getQuiz(id: string): Promise<Quiz | undefined> {
    const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, id));
    return quiz || undefined;
  }

  async getQuizzesByTopic(topicId: string): Promise<Quiz[]> {
    return db.select().from(quizzes).where(eq(quizzes.topicId, topicId)).orderBy(desc(quizzes.createdAt));
  }

  async createQuiz(quiz: InsertQuiz): Promise<Quiz> {
    const [newQuiz] = await db.insert(quizzes).values(quiz).returning();
    return newQuiz;
  }

  async updateQuiz(id: string, updates: Partial<Quiz>): Promise<Quiz | undefined> {
    const [quiz] = await db.update(quizzes).set(updates).where(eq(quizzes.id, id)).returning();
    return quiz || undefined;
  }

  async getQuestionsByQuiz(quizId: string): Promise<Question[]> {
    return db.select().from(questions).where(eq(questions.quizId, quizId));
  }

  async createQuestions(questionList: InsertQuestion[]): Promise<Question[]> {
    if (questionList.length === 0) return [];
    return db.insert(questions).values(questionList).returning();
  }

  async updateQuestion(id: string, updates: Partial<Question>): Promise<Question | undefined> {
    const [question] = await db.update(questions).set(updates).where(eq(questions.id, id)).returning();
    return question || undefined;
  }

  async getProgress(userId: string, topicId: string): Promise<Progress | undefined> {
    const [prog] = await db.select().from(progress).where(
      and(eq(progress.userId, userId), eq(progress.topicId, topicId))
    );
    return prog || undefined;
  }

  async getProgressByUser(userId: string): Promise<Progress[]> {
    return db.select().from(progress).where(eq(progress.userId, userId)).orderBy(desc(progress.lastAccessedAt));
  }

  async upsertProgress(insertProgress: InsertProgress): Promise<Progress> {
    const [prog] = await db
      .insert(progress)
      .values(insertProgress)
      .onConflictDoUpdate({
        target: [progress.userId, progress.topicId],
        set: {
          principlesCompleted: insertProgress.principlesCompleted,
          totalPrinciples: insertProgress.totalPrinciples,
          quizzesTaken: insertProgress.quizzesTaken,
          bestScore: insertProgress.bestScore,
          lastAccessedAt: new Date(),
          completedAt: insertProgress.completedAt,
        },
      })
      .returning();
    return prog;
  }

  // Counts, per user, how many topics they mastered (progress.completedAt
  // set -- only true once a quiz clears the passing score) within
  // [monthStart, monthEnd). Feeds computeMonthlyMasteryStats() in
  // server/mastery.ts for the private "ahead of X% this month" stat.
  async getMonthlyMasteryCounts(monthStart: Date, monthEnd: Date): Promise<{ userId: string; count: number }[]> {
    const rows = await db
      .select({ userId: progress.userId, count: sql<number>`count(*)` })
      .from(progress)
      .where(and(gte(progress.completedAt, monthStart), lt(progress.completedAt, monthEnd)))
      .groupBy(progress.userId);
    return rows.map((r) => ({ userId: r.userId, count: Number(r.count) }));
  }

  async getTopicPurchase(userId: string, topicId: string): Promise<TopicPurchase | undefined> {
    const [purchase] = await db.select().from(topicPurchases).where(
      and(eq(topicPurchases.userId, userId), eq(topicPurchases.topicId, topicId))
    );
    return purchase || undefined;
  }

  async getTopicPurchasesByUser(userId: string): Promise<TopicPurchase[]> {
    return db.select().from(topicPurchases)
      .where(eq(topicPurchases.userId, userId))
      .orderBy(desc(topicPurchases.purchasedAt));
  }

  async createTopicPurchase(purchase: InsertTopicPurchase): Promise<TopicPurchase> {
    const [newPurchase] = await db.insert(topicPurchases).values(purchase).returning();
    return newPurchase;
  }

  async updateTopicPurchase(id: string, updates: Partial<TopicPurchase>): Promise<TopicPurchase | undefined> {
    const [purchase] = await db.update(topicPurchases).set(updates).where(eq(topicPurchases.id, id)).returning();
    return purchase || undefined;
  }

  async hasUserPurchasedTopic(userId: string, topicId: string): Promise<boolean> {
    const [purchase] = await db.select().from(topicPurchases).where(
      and(
        eq(topicPurchases.userId, userId), 
        eq(topicPurchases.topicId, topicId),
        eq(topicPurchases.status, "completed")
      )
    );
    return !!purchase;
  }

  async updateUserStripeInfo(userId: string, stripeInfo: { stripeCustomerId?: string; stripeSubscriptionId?: string }): Promise<User | undefined> {
    const [user] = await db.update(users).set(stripeInfo).where(eq(users.id, userId)).returning();
    return user || undefined;
  }

  async getStripeProduct(productId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE id = ${productId}`
    );
    return result.rows[0] || null;
  }

  async listStripeProducts(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.products WHERE active = ${active} LIMIT ${limit} OFFSET ${offset}`
    );
    return result.rows;
  }

  async listStripeProductsWithPrices(active = true, limit = 20, offset = 0) {
    const result = await db.execute(
      sql`
        WITH paginated_products AS (
          SELECT id, name, description, metadata, active
          FROM stripe.products
          WHERE active = ${active}
          ORDER BY id
          LIMIT ${limit} OFFSET ${offset}
        )
        SELECT 
          p.id as product_id,
          p.name as product_name,
          p.description as product_description,
          p.active as product_active,
          p.metadata as product_metadata,
          pr.id as price_id,
          pr.unit_amount,
          pr.currency,
          pr.recurring,
          pr.active as price_active,
          pr.metadata as price_metadata
        FROM paginated_products p
        LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
        ORDER BY p.id, pr.unit_amount
      `
    );
    return result.rows;
  }

  async getStripePrice(priceId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.prices WHERE id = ${priceId}`
    );
    return result.rows[0] || null;
  }

  async getStripeSubscription(subscriptionId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }

  // Quiz Attempts & Analytics
  async createQuizAttempt(attempt: InsertQuizAttempt): Promise<QuizAttempt> {
    const [newAttempt] = await db.insert(quizAttempts).values(attempt).returning();
    return newAttempt;
  }

  async getQuizAttemptsByUser(userId: string): Promise<QuizAttempt[]> {
    return db.select().from(quizAttempts)
      .where(eq(quizAttempts.userId, userId))
      .orderBy(desc(quizAttempts.completedAt));
  }

  async getQuizAttemptsByTopic(userId: string, topicId: string): Promise<QuizAttempt[]> {
    return db.select().from(quizAttempts)
      .where(and(eq(quizAttempts.userId, userId), eq(quizAttempts.topicId, topicId)))
      .orderBy(desc(quizAttempts.completedAt));
  }

  // Principle Mastery
  async getPrincipleMastery(userId: string, principleId: string): Promise<PrincipleMastery | undefined> {
    const [mastery] = await db.select().from(principleMastery)
      .where(and(eq(principleMastery.userId, userId), eq(principleMastery.principleId, principleId)));
    return mastery || undefined;
  }

  async getPrincipleMasteryByUser(userId: string): Promise<PrincipleMastery[]> {
    return db.select().from(principleMastery)
      .where(eq(principleMastery.userId, userId))
      .orderBy(desc(principleMastery.updatedAt));
  }

  async getPrincipleMasteryByTopic(userId: string, topicId: string): Promise<PrincipleMastery[]> {
    return db.select().from(principleMastery)
      .where(and(eq(principleMastery.userId, userId), eq(principleMastery.topicId, topicId)))
      .orderBy(asc(principleMastery.masteryScore));
  }

  async upsertPrincipleMastery(insertMastery: InsertPrincipleMastery): Promise<PrincipleMastery> {
    const [mastery] = await db
      .insert(principleMastery)
      .values(insertMastery)
      .onConflictDoUpdate({
        target: [principleMastery.userId, principleMastery.principleId],
        set: {
          masteryScore: insertMastery.masteryScore,
          timesReviewed: insertMastery.timesReviewed,
          timesCorrect: insertMastery.timesCorrect,
          lastReviewedAt: insertMastery.lastReviewedAt,
          updatedAt: new Date(),
        },
      })
      .returning();
    return mastery;
  }

  // Spaced Repetition
  async getReviewSchedule(userId: string, principleId: string): Promise<ReviewSchedule | undefined> {
    const [schedule] = await db.select().from(reviewSchedule)
      .where(and(eq(reviewSchedule.userId, userId), eq(reviewSchedule.principleId, principleId)));
    return schedule || undefined;
  }

  async getReviewScheduleById(id: string): Promise<ReviewSchedule | undefined> {
    const [schedule] = await db.select().from(reviewSchedule).where(eq(reviewSchedule.id, id));
    return schedule || undefined;
  }

  async getDueReviewCount(userId: string): Promise<number> {
    const [row] = await db.select({ count: sql<number>`count(*)` }).from(reviewSchedule)
      .where(and(
        eq(reviewSchedule.userId, userId),
        lte(reviewSchedule.dueAt, new Date()),
        eq(reviewSchedule.status, "pending"),
      ));
    return Number(row?.count || 0);
  }

  async getReviewCountByUser(userId: string): Promise<number> {
    const [row] = await db.select({ count: sql<number>`count(*)` }).from(reviewSchedule)
      .where(eq(reviewSchedule.userId, userId));
    return Number(row?.count || 0);
  }

  // Users who have >=1 principle due for review right now and haven't opted
  // out of emails -- the audience for the weekly review-reminder email.
  async getUsersWithDueReviews(): Promise<{ id: string; email: string; firstName: string | null; dueCount: number }[]> {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        dueCount: sql<number>`count(${reviewSchedule.id})`,
      })
      .from(users)
      .innerJoin(
        reviewSchedule,
        and(
          eq(reviewSchedule.userId, users.id),
          lte(reviewSchedule.dueAt, new Date()),
          eq(reviewSchedule.status, "pending"),
        ),
      )
      .where(and(sql`${users.email} is not null`, eq(users.emailOptOut, false)))
      .groupBy(users.id, users.email, users.firstName);

    return rows
      .filter((r) => !!r.email)
      .map((r) => ({ id: r.id, email: r.email as string, firstName: r.firstName, dueCount: Number(r.dueCount) }));
  }

  // Insert review rows only for principles not already scheduled for this user
  // (the unique (userId, principleId) index makes onConflictDoNothing a no-op
  // for anything already tracked, so re-learning never resets someone's progress).
  async ensureReviewsScheduled(rows: InsertReviewSchedule[]): Promise<void> {
    if (rows.length === 0) return;
    await db.insert(reviewSchedule).values(rows).onConflictDoNothing({
      target: [reviewSchedule.userId, reviewSchedule.principleId],
    });
  }

  async getDueReviews(userId: string, limit = 20): Promise<ReviewSchedule[]> {
    return db.select().from(reviewSchedule)
      .where(and(
        eq(reviewSchedule.userId, userId),
        lte(reviewSchedule.dueAt, new Date()),
        eq(reviewSchedule.status, "pending")
      ))
      .orderBy(asc(reviewSchedule.dueAt))
      .limit(limit);
  }

  async upsertReviewSchedule(insertSchedule: InsertReviewSchedule): Promise<ReviewSchedule> {
    const [schedule] = await db
      .insert(reviewSchedule)
      .values(insertSchedule)
      .onConflictDoUpdate({
        target: [reviewSchedule.userId, reviewSchedule.principleId],
        set: {
          dueAt: insertSchedule.dueAt,
          easeFactor: insertSchedule.easeFactor,
          interval: insertSchedule.interval,
          repetitions: insertSchedule.repetitions,
          status: insertSchedule.status,
          updatedAt: new Date(),
        },
      })
      .returning();
    return schedule;
  }

  async updateReviewSchedule(id: string, updates: Partial<ReviewSchedule>): Promise<ReviewSchedule | undefined> {
    const [schedule] = await db.update(reviewSchedule)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(reviewSchedule.id, id))
      .returning();
    return schedule || undefined;
  }

  // Tutor Sessions
  async createTutorSession(session: InsertTutorSession): Promise<TutorSession> {
    const [newSession] = await db.insert(tutorSessions).values(session).returning();
    return newSession;
  }

  async getTutorSession(sessionId: string): Promise<TutorSession | undefined> {
    const [session] = await db.select().from(tutorSessions).where(eq(tutorSessions.id, sessionId));
    return session || undefined;
  }

  async getTutorSessionsByUser(userId: string): Promise<TutorSession[]> {
    return db.select().from(tutorSessions)
      .where(eq(tutorSessions.userId, userId))
      .orderBy(desc(tutorSessions.updatedAt));
  }

  async getTutorSessionByTopicAndPrinciple(userId: string, topicId: string, principleId?: string): Promise<TutorSession | undefined> {
    const conditions = principleId
      ? and(eq(tutorSessions.userId, userId), eq(tutorSessions.topicId, topicId), eq(tutorSessions.principleId, principleId))
      : and(eq(tutorSessions.userId, userId), eq(tutorSessions.topicId, topicId));
    const [session] = await db.select().from(tutorSessions).where(conditions);
    return session || undefined;
  }

  // Tutor Messages
  async createTutorMessage(message: InsertTutorMessage): Promise<TutorMessage> {
    const [newMessage] = await db.insert(tutorMessages).values(message).returning();
    return newMessage;
  }

  async getTutorMessagesBySession(sessionId: string): Promise<TutorMessage[]> {
    return db.select().from(tutorMessages)
      .where(eq(tutorMessages.sessionId, sessionId))
      .orderBy(asc(tutorMessages.createdAt));
  }

  // Admin Methods
  async getAllUsers(limit = 50, offset = 0, startDate?: Date, endDate?: Date): Promise<User[]> {
    const conditions = [];
    if (startDate) conditions.push(gte(users.createdAt, startDate));
    if (endDate) conditions.push(lte(users.createdAt, endDate));
    
    const query = db.select().from(users);
    if (conditions.length > 0) {
      return query.where(and(...conditions))
        .orderBy(desc(users.createdAt))
        .limit(limit)
        .offset(offset);
    }
    return query.orderBy(desc(users.createdAt)).limit(limit).offset(offset);
  }

  async getUserCount(startDate?: Date, endDate?: Date): Promise<number> {
    const conditions = [];
    if (startDate) conditions.push(gte(users.createdAt, startDate));
    if (endDate) conditions.push(lte(users.createdAt, endDate));
    
    const query = db.select({ count: sql<number>`count(*)` }).from(users);
    if (conditions.length > 0) {
      const result = await query.where(and(...conditions));
      return Number(result[0]?.count || 0);
    }
    const result = await query;
    return Number(result[0]?.count || 0);
  }

  async getAllTopics(limit = 50, offset = 0, startDate?: Date, endDate?: Date): Promise<Topic[]> {
    const conditions = [];
    if (startDate) conditions.push(gte(topics.createdAt, startDate));
    if (endDate) conditions.push(lte(topics.createdAt, endDate));
    
    const query = db.select().from(topics);
    if (conditions.length > 0) {
      return query.where(and(...conditions))
        .orderBy(desc(topics.createdAt))
        .limit(limit)
        .offset(offset);
    }
    return query.orderBy(desc(topics.createdAt)).limit(limit).offset(offset);
  }

  async getTopicCount(startDate?: Date, endDate?: Date): Promise<number> {
    const conditions = [];
    if (startDate) conditions.push(gte(topics.createdAt, startDate));
    if (endDate) conditions.push(lte(topics.createdAt, endDate));
    
    const query = db.select({ count: sql<number>`count(*)` }).from(topics);
    if (conditions.length > 0) {
      const result = await query.where(and(...conditions));
      return Number(result[0]?.count || 0);
    }
    const result = await query;
    return Number(result[0]?.count || 0);
  }

  async getAllTopicPurchases(limit = 50, offset = 0, startDate?: Date, endDate?: Date): Promise<TopicPurchase[]> {
    const conditions = [];
    if (startDate) conditions.push(gte(topicPurchases.purchasedAt, startDate));
    if (endDate) conditions.push(lte(topicPurchases.purchasedAt, endDate));
    
    const query = db.select().from(topicPurchases);
    if (conditions.length > 0) {
      return query.where(and(...conditions))
        .orderBy(desc(topicPurchases.purchasedAt))
        .limit(limit)
        .offset(offset);
    }
    return query.orderBy(desc(topicPurchases.purchasedAt)).limit(limit).offset(offset);
  }

  async getRevenueStats(): Promise<{ totalRevenue: number; topicPurchases: number; proSubscriptions: number }> {
    const completedPurchases = await db.select({ 
      sum: sql<number>`COALESCE(SUM(amount), 0)`,
      count: sql<number>`count(*)`
    }).from(topicPurchases).where(eq(topicPurchases.status, "completed"));
    
    const proUsers = await db.select({ count: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.plan, "pro"));
    
    const topicRevenue = Number(completedPurchases[0]?.sum || 0);
    const topicCount = Number(completedPurchases[0]?.count || 0);
    const proCount = Number(proUsers[0]?.count || 0);
    const proRevenue = proCount * 9900; // $99 per pro subscription
    
    return {
      totalRevenue: topicRevenue + proRevenue,
      topicPurchases: topicCount,
      proSubscriptions: proCount,
    };
  }

  async setUserAdmin(userId: string, isAdmin: boolean): Promise<User | undefined> {
    const [user] = await db.update(users)
      .set({ isAdmin })
      .where(eq(users.id, userId))
      .returning();
    return user || undefined;
  }

  async setUserPro(userId: string, isPro: boolean, expiresAt?: Date): Promise<User | undefined> {
    const updates: Partial<User> = {
      plan: isPro ? "pro" : "free",
      proExpiresAt: isPro ? (expiresAt || null) : null,
    };
    const [user] = await db.update(users)
      .set(updates)
      .where(eq(users.id, userId))
      .returning();
    return user || undefined;
  }

  // Nothing references topics with ON DELETE CASCADE (except the feedback /
  // views / versions tables), so remove dependents children-first -- otherwise
  // deleting any lesson someone studied, quizzed on or chatted about fails.
  async deleteTopicById(id: string): Promise<void> {
    await db.transaction(async (tx) => {
      const sessionIds = tx.select({ id: tutorSessions.id }).from(tutorSessions).where(eq(tutorSessions.topicId, id));
      const quizIds = tx.select({ id: quizzes.id }).from(quizzes).where(eq(quizzes.topicId, id));
      await tx.delete(tutorMessages).where(inArray(tutorMessages.sessionId, sessionIds));
      await tx.delete(tutorSessions).where(eq(tutorSessions.topicId, id));
      await tx.delete(reviewSchedule).where(eq(reviewSchedule.topicId, id));
      await tx.delete(principleMastery).where(eq(principleMastery.topicId, id));
      await tx.delete(quizAttempts).where(eq(quizAttempts.topicId, id));
      await tx.delete(questions).where(inArray(questions.quizId, quizIds));
      await tx.delete(quizzes).where(eq(quizzes.topicId, id));
      await tx.delete(principles).where(eq(principles.topicId, id));
      await tx.delete(progress).where(eq(progress.topicId, id));
      await tx.delete(topicPurchases).where(eq(topicPurchases.topicId, id));
      await tx.update(generationJobs).set({ topicId: null }).where(eq(generationJobs.topicId, id));
      await tx.delete(topics).where(eq(topics.id, id));
    });
  }

  // Support Request Methods
  async createSupportRequest(request: InsertSupportRequest): Promise<SupportRequest> {
    const [created] = await db.insert(supportRequests).values(request).returning();
    return created;
  }

  async getSupportRequest(id: string): Promise<SupportRequest | undefined> {
    const [request] = await db.select().from(supportRequests).where(eq(supportRequests.id, id));
    return request || undefined;
  }

  async getSupportRequestsByUser(userId: string): Promise<SupportRequest[]> {
    return db.select().from(supportRequests)
      .where(eq(supportRequests.userId, userId))
      .orderBy(desc(supportRequests.createdAt));
  }

  async getAllSupportRequests(
    filters?: { status?: string; type?: string; priority?: string; startDate?: Date; endDate?: Date },
    limit = 50,
    offset = 0
  ): Promise<SupportRequest[]> {
    const conditions = [];
    if (filters?.status) conditions.push(eq(supportRequests.status, filters.status));
    if (filters?.type) conditions.push(eq(supportRequests.type, filters.type));
    if (filters?.priority) conditions.push(eq(supportRequests.priority, filters.priority));
    if (filters?.startDate) conditions.push(gte(supportRequests.createdAt, filters.startDate));
    if (filters?.endDate) conditions.push(lte(supportRequests.createdAt, filters.endDate));

    const query = db.select().from(supportRequests);
    if (conditions.length > 0) {
      return query.where(and(...conditions))
        .orderBy(desc(supportRequests.createdAt))
        .limit(limit)
        .offset(offset);
    }
    return query.orderBy(desc(supportRequests.createdAt)).limit(limit).offset(offset);
  }

  async getSupportRequestCount(
    filters?: { status?: string; type?: string; priority?: string; startDate?: Date; endDate?: Date }
  ): Promise<number> {
    const conditions = [];
    if (filters?.status) conditions.push(eq(supportRequests.status, filters.status));
    if (filters?.type) conditions.push(eq(supportRequests.type, filters.type));
    if (filters?.priority) conditions.push(eq(supportRequests.priority, filters.priority));
    if (filters?.startDate) conditions.push(gte(supportRequests.createdAt, filters.startDate));
    if (filters?.endDate) conditions.push(lte(supportRequests.createdAt, filters.endDate));

    const query = db.select({ count: sql<number>`count(*)` }).from(supportRequests);
    if (conditions.length > 0) {
      const result = await query.where(and(...conditions));
      return Number(result[0]?.count || 0);
    }
    const result = await query;
    return Number(result[0]?.count || 0);
  }

  async updateSupportRequest(id: string, updates: Partial<SupportRequest>): Promise<SupportRequest | undefined> {
    const [updated] = await db.update(supportRequests)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(supportRequests.id, id))
      .returning();
    return updated || undefined;
  }

  // Support Message Methods
  async createSupportMessage(message: InsertSupportMessage): Promise<SupportMessage> {
    const [created] = await db.insert(supportMessages).values(message).returning();
    return created;
  }

  async getSupportMessagesByRequest(requestId: string): Promise<SupportMessage[]> {
    return db.select().from(supportMessages)
      .where(eq(supportMessages.requestId, requestId))
      .orderBy(asc(supportMessages.createdAt));
  }

  // Admin Users
  async getAdminUsers(): Promise<User[]> {
    return db.select().from(users).where(eq(users.isAdmin, true));
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users)
      .where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`)
      .limit(1);
    return user || undefined;
  }

  // Generation Jobs
  async createGenerationJob(job: InsertGenerationJob): Promise<GenerationJob> {
    const [created] = await db.insert(generationJobs).values(job).returning();
    return created;
  }

  async getGenerationJob(id: string): Promise<GenerationJob | undefined> {
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, id));
    return job || undefined;
  }

  async updateGenerationJob(id: string, updates: Partial<GenerationJob>): Promise<GenerationJob | undefined> {
    const [job] = await db
      .update(generationJobs)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(generationJobs.id, id))
      .returning();
    return job || undefined;
  }

  // Waitlist
  async addToWaitlist(entry: InsertWaitlistSignup): Promise<WaitlistSignup | undefined> {
    const [created] = await db
      .insert(waitlistSignups)
      .values(entry)
      .onConflictDoNothing({ target: waitlistSignups.email })
      .returning();
    return created || undefined; // undefined when the email already existed
  }

  async getWaitlist(limit = 100, offset = 0): Promise<WaitlistSignup[]> {
    return db.select().from(waitlistSignups)
      .orderBy(desc(waitlistSignups.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async getWaitlistCount(): Promise<number> {
    const [row] = await db.select({ count: sql<number>`count(*)` }).from(waitlistSignups);
    return Number(row?.count || 0);
  }
}

export const storage = new DatabaseStorage();
