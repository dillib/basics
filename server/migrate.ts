import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../shared/schema";

async function migrate() {
  console.log("Starting database migration...");
  
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  const db = drizzle(pool, { schema });

  // Idempotent migrations for tables added after the initial bootstrap. Safe to
  // run repeatedly; these depend on users/topics already existing.
  async function runIncrementalMigrations() {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS generation_jobs (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id),
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        progress INTEGER DEFAULT 0,
        topic_id VARCHAR(255) REFERENCES topics(id),
        topic_slug TEXT,
        error TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS generation_jobs_status_idx ON generation_jobs(status);

      CREATE TABLE IF NOT EXISTS waitlist_signups (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL,
        source VARCHAR(50) DEFAULT 'pro',
        user_id VARCHAR(255) REFERENCES users(id),
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS waitlist_signups_email_unique ON waitlist_signups(email);

      ALTER TABLE topics ADD COLUMN IF NOT EXISTS is_trending BOOLEAN DEFAULT false;
      ALTER TABLE topics ADD COLUMN IF NOT EXISTS trending_rank INTEGER;
      CREATE INDEX IF NOT EXISTS idx_topics_trending ON topics(is_trending, trending_rank);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS email_opt_out BOOLEAN DEFAULT false;

      ALTER TABLE topics ADD COLUMN IF NOT EXISTS level TEXT DEFAULT 'adult';
      ALTER TABLE topics ADD COLUMN IF NOT EXISTS practical_steps JSONB;
      ALTER TABLE generation_jobs ADD COLUMN IF NOT EXISTS level TEXT DEFAULT 'adult';

      -- Reader feedback + self-heal (server/self-heal-topics.ts)
      ALTER TABLE topics ADD COLUMN IF NOT EXISTS content_version INTEGER DEFAULT 1;
      ALTER TABLE topics ADD COLUMN IF NOT EXISTS short_answer TEXT;
      ALTER TABLE topics ADD COLUMN IF NOT EXISTS redirect_to TEXT;

      -- Near-duplicate lessons merged into one (SEO audit: they competed for
      -- the same searches and taught the same principles). The old slug is
      -- unlisted and 301-redirects to the kept lesson. Only applied while the
      -- kept lesson exists and is public; re-running is a no-op.
      UPDATE topics t SET redirect_to = m.keep, is_public = false, is_trending = false
      FROM (VALUES
        ('how-nuclear-reactors-work', 'how-nuclear-energy-works'),
        ('how-compounding-works-in-math', 'how-compound-interest-works'),
        ('how-combustion-engines-work', 'how-car-engines-work'),
        ('how-the-justice-system-works', 'how-the-legal-system-works')
      ) AS m(old, keep)
      WHERE t.slug = m.old AND t.redirect_to IS NULL
        AND EXISTS (SELECT 1 FROM topics k WHERE k.slug = m.keep AND k.is_public = true);
      ALTER TABLE generation_jobs ADD COLUMN IF NOT EXISTS framing TEXT;

      -- AI spend ledger (server/ai-spend.ts): per day, task, provider, model.
      CREATE TABLE IF NOT EXISTS ai_spend_daily (
        day TEXT NOT NULL,
        task VARCHAR(40) NOT NULL,
        provider VARCHAR(20) NOT NULL,
        model VARCHAR(60) NOT NULL,
        calls INTEGER NOT NULL DEFAULT 0,
        input_tokens BIGINT NOT NULL DEFAULT 0,
        output_tokens BIGINT NOT NULL DEFAULT 0,
        cost_micros BIGINT NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS ai_spend_daily_pk ON ai_spend_daily(day, task, provider, model);

      -- Test prep study sets (server/test-prep): no accounts; the random id is
      -- the access key. Answer keys live in data and never go to the client.
      CREATE TABLE IF NOT EXISTS test_prep_sets (
        id TEXT PRIMARY KEY,
        status VARCHAR(16) NOT NULL,
        level VARCHAR(8) NOT NULL DEFAULT 'teen',
        subject TEXT,
        input_text TEXT NOT NULL DEFAULT '',
        images JSONB NOT NULL DEFAULT '[]',
        data JSONB NOT NULL DEFAULT '{}',
        attempts JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS test_prep_sets_created ON test_prep_sets(created_at);

      -- Photo references (server/photos.ts): chosen once per lesson from
      -- Wikimedia Commons; reported photos are removed and listed in reported.
      CREATE TABLE IF NOT EXISTS topic_photos (
        topic_id VARCHAR(255) PRIMARY KEY REFERENCES topics(id) ON DELETE CASCADE,
        items JSONB NOT NULL DEFAULT '[]',
        reported JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      -- Which photo rules picked them (server/photos.ts PHOTO_RULES_VERSION).
      ALTER TABLE topic_photos ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

      -- Reader follow-up questions on lessons (server/lesson-qa.ts): no user
      -- id kept; deleted after 90 days. helpful: 1 / -1 / null (not rated).
      CREATE TABLE IF NOT EXISTS lesson_questions (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        topic_id VARCHAR(255) NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        question TEXT NOT NULL,
        answer TEXT NOT NULL,
        helpful SMALLINT,
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS lesson_questions_topic ON lesson_questions(topic_id, created_at);
      -- "Students also asked", written nightly from those questions.
      CREATE TABLE IF NOT EXISTS topic_faqs (
        topic_id VARCHAR(255) PRIMARY KEY REFERENCES topics(id) ON DELETE CASCADE,
        items JSONB NOT NULL DEFAULT '[]',
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );

      -- "Go deeper" sections (server/deep-dive.ts): one per principle, written
      -- once and shared by every reader.
      CREATE TABLE IF NOT EXISTS principle_deep_dives (
        principle_id VARCHAR(255) PRIMARY KEY REFERENCES principles(id) ON DELETE CASCADE,
        content JSONB NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );

      -- Kid tutor sessions (server/kid-tutor): no accounts; the random id is
      -- the access key. The plan (solution, answers) never goes to the client.
      -- Nothing identifying is stored; rows are deleted after 30 days.
      CREATE TABLE IF NOT EXISTS kid_tutor_sessions (
        id TEXT PRIMARY KEY,
        subject VARCHAR(16) NOT NULL,
        grade SMALLINT NOT NULL,
        plan JSONB NOT NULL,
        state JSONB NOT NULL,
        messages JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS kid_tutor_sessions_created ON kid_tutor_sessions(created_at);

      -- One-week checks (server/learning.ts): a real question answered 7+ days
      -- after learning an idea. Signed-in learners only; goes with the account.
      CREATE TABLE IF NOT EXISTS learning_checks (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        principle_id VARCHAR(255) NOT NULL REFERENCES principles(id) ON DELETE CASCADE,
        topic_id VARCHAR(255) NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        question_id VARCHAR(255) REFERENCES questions(id) ON DELETE SET NULL,
        correct BOOLEAN NOT NULL,
        days_since_learned INTEGER NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS learning_checks_user ON learning_checks(user_id, created_at);
      CREATE INDEX IF NOT EXISTS learning_checks_created ON learning_checks(created_at);

      -- Steps from visitor to account (server/signup.ts): daily totals only,
      -- nothing about the visitor.
      CREATE TABLE IF NOT EXISTS signup_steps_daily (
        day TEXT NOT NULL,
        step VARCHAR(32) NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, step)
      );

      -- Goals and the goals agent (server/goals.ts, server/goals-agent.ts):
      -- weekly totals only, no learner ids.
      CREATE TABLE IF NOT EXISTS goal_snapshots (
        week DATE NOT NULL,
        goal VARCHAR(32) NOT NULL,
        value INTEGER NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        PRIMARY KEY (week, goal)
      );
      CREATE TABLE IF NOT EXISTS agent_proposals (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        goal VARCHAR(32) NOT NULL,
        kind VARCHAR(32) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        why TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        evidence JSONB NOT NULL DEFAULT '{}',
        status VARCHAR(16) NOT NULL DEFAULT 'pending',
        result TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        decided_at TIMESTAMP,
        finished_at TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS agent_proposals_status ON agent_proposals(status, created_at);

      -- Merch requests (server/merch.ts): who wants which item, before we stock it.
      CREATE TABLE IF NOT EXISTS merch_requests (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL,
        item VARCHAR(64) NOT NULL,
        size VARCHAR(32),
        created_at TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS merch_requests_email_item ON merch_requests(email, item);

      -- Search intake outcomes per day (server/intake.ts): the Jev before/after
      -- number -- how often a search ends on an existing lesson vs. new vs. clarified.
      CREATE TABLE IF NOT EXISTS search_intake_daily (
        day TEXT NOT NULL,
        action VARCHAR(32) NOT NULL,
        count INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS search_intake_daily_pk ON search_intake_daily(day, action);

      -- Reading time from the actual lesson length (~200 words/min plus a
      -- few minutes for the quiz), replacing the model's guesses (a
      -- 1,200-word lesson claimed 45 min). Cheap; recomputed every boot.
      UPDATE topics t SET estimated_minutes = w.minutes
      FROM (
        SELECT topic_id,
               GREATEST(5, ROUND(SUM(array_length(regexp_split_to_array(trim(explanation || ' ' || COALESCE(analogy, '')), '\\s+'), 1)) / 200.0) + 3)::int AS minutes
        FROM principles GROUP BY topic_id
      ) w
      WHERE w.topic_id = t.id AND t.estimated_minutes IS DISTINCT FROM w.minutes;
      CREATE TABLE IF NOT EXISTS topic_feedback (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        topic_id VARCHAR(255) NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        content_version INTEGER NOT NULL DEFAULT 1,
        voter_key VARCHAR(255) NOT NULL,
        user_id VARCHAR(255),
        ip_hash VARCHAR(64),
        vote INTEGER NOT NULL,
        reasons JSONB,
        comment TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS topic_feedback_voter_unique ON topic_feedback(topic_id, voter_key, content_version);
      CREATE INDEX IF NOT EXISTS topic_feedback_topic_idx ON topic_feedback(topic_id, content_version);
      CREATE TABLE IF NOT EXISTS topic_daily_views (
        topic_id VARCHAR(255) NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        day TEXT NOT NULL,
        views INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS topic_daily_views_pk ON topic_daily_views(topic_id, day);
      CREATE TABLE IF NOT EXISTS topic_versions (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        topic_id VARCHAR(255) NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        content_version INTEGER NOT NULL,
        snapshot JSONB NOT NULL,
        reason TEXT,
        restored_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS topic_versions_topic_idx ON topic_versions(topic_id, created_at);

      -- Traffic sources per lesson per day (server/traffic.ts)
      CREATE TABLE IF NOT EXISTS topic_daily_sources (
        topic_id VARCHAR(255) NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        day TEXT NOT NULL,
        source VARCHAR(20) NOT NULL,
        ref_host VARCHAR(100) NOT NULL DEFAULT '',
        views INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS topic_daily_sources_pk ON topic_daily_sources(topic_id, day, source, ref_host);
      CREATE INDEX IF NOT EXISTS topic_daily_sources_day_idx ON topic_daily_sources(day);
    `);
  }

  try {
    // Check if tables exist
    const checkTable = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_name = 'users'
      );
    `);

    if (checkTable.rows[0].exists) {
      console.log("Core tables already exist, applying incremental migrations.");
      await runIncrementalMigrations();
      return;
    }

    console.log("Creating tables...");

    // Create tables manually
    await pool.query(`
      -- Sessions table for express-session
      CREATE TABLE IF NOT EXISTS sessions (
        sid VARCHAR PRIMARY KEY,
        sess JSONB NOT NULL,
        expire TIMESTAMP NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON sessions(expire);

      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(255) PRIMARY KEY,
        email TEXT,
        first_name TEXT,
        last_name TEXT,
        profile_image_url TEXT,
        plan TEXT DEFAULT 'free',
        pro_expires_at TIMESTAMP,
        topics_used INTEGER DEFAULT 0,
        stripe_customer_id VARCHAR(255),
        stripe_subscription_id VARCHAR(255),
        is_admin BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS topics (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id),
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        description TEXT,
        category TEXT,
        difficulty TEXT DEFAULT 'beginner',
        estimated_minutes INTEGER DEFAULT 30,
        image_url TEXT,
        is_public BOOLEAN DEFAULT false,
        is_sample BOOLEAN DEFAULT false,
        mind_map_data JSONB,
        confidence_score INTEGER,
        validation_data JSONB,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS principles (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        order_index INTEGER NOT NULL,
        title TEXT NOT NULL,
        explanation TEXT NOT NULL,
        analogy TEXT,
        visual_type TEXT,
        visual_data JSONB,
        key_takeaways TEXT[]
      );

      CREATE TABLE IF NOT EXISTS quizzes (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        user_id VARCHAR(255) REFERENCES users(id),
        score INTEGER,
        total_questions INTEGER,
        completed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS questions (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        quiz_id VARCHAR(255) REFERENCES quizzes(id) NOT NULL,
        principle_id VARCHAR(255) REFERENCES principles(id),
        question_text TEXT NOT NULL,
        options TEXT[] NOT NULL,
        correct_answer INTEGER NOT NULL,
        explanation TEXT,
        user_answer INTEGER,
        is_correct BOOLEAN
      );

      CREATE TABLE IF NOT EXISTS progress (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        principles_completed INTEGER DEFAULT 0,
        total_principles INTEGER DEFAULT 0,
        quizzes_taken INTEGER DEFAULT 0,
        best_score INTEGER,
        last_accessed_at TIMESTAMP DEFAULT NOW(),
        completed_at TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS topic_purchases (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        stripe_session_id VARCHAR(255),
        stripe_payment_intent_id VARCHAR(255),
        amount INTEGER NOT NULL,
        currency VARCHAR(10) DEFAULT 'usd',
        status VARCHAR(50) DEFAULT 'pending',
        purchased_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS quiz_attempts (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id) NOT NULL,
        quiz_id VARCHAR(255) REFERENCES quizzes(id) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        score INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        correct_answers INTEGER NOT NULL,
        time_spent_seconds INTEGER,
        answers JSONB,
        completed_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS principle_mastery (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id) NOT NULL,
        principle_id VARCHAR(255) REFERENCES principles(id) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        mastery_score INTEGER DEFAULT 0,
        times_reviewed INTEGER DEFAULT 0,
        times_correct INTEGER DEFAULT 0,
        last_reviewed_at TIMESTAMP,
        updated_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, principle_id)
      );

      CREATE TABLE IF NOT EXISTS review_schedule (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id) NOT NULL,
        principle_id VARCHAR(255) REFERENCES principles(id) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        due_at TIMESTAMP NOT NULL,
        ease_factor INTEGER DEFAULT 250,
        interval INTEGER DEFAULT 1,
        repetitions INTEGER DEFAULT 0,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        UNIQUE(user_id, principle_id)
      );

      CREATE TABLE IF NOT EXISTS tutor_sessions (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id) NOT NULL,
        topic_id VARCHAR(255) REFERENCES topics(id) NOT NULL,
        principle_id VARCHAR(255) REFERENCES principles(id),
        title TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS tutor_messages (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id VARCHAR(255) REFERENCES tutor_sessions(id) NOT NULL,
        role VARCHAR(50) NOT NULL,
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS support_requests (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id),
        email TEXT NOT NULL,
        type VARCHAR(50) NOT NULL,
        priority VARCHAR(50) DEFAULT 'normal',
        status VARCHAR(50) DEFAULT 'open',
        subject TEXT NOT NULL,
        description TEXT NOT NULL,
        assigned_admin_id VARCHAR(255) REFERENCES users(id),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW(),
        resolved_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS support_messages (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        request_id VARCHAR(255) REFERENCES support_requests(id) NOT NULL,
        author_type VARCHAR(50) NOT NULL,
        author_id VARCHAR(255) REFERENCES users(id),
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS generation_jobs (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255) REFERENCES users(id),
        title TEXT NOT NULL,
        slug TEXT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        progress INTEGER DEFAULT 0,
        topic_id VARCHAR(255) REFERENCES topics(id),
        topic_slug TEXT,
        error TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_progress_user ON progress(user_id);
      CREATE INDEX IF NOT EXISTS idx_progress_topic ON progress(topic_id);
      CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user ON quiz_attempts(user_id);
      CREATE INDEX IF NOT EXISTS idx_quiz_attempts_topic ON quiz_attempts(topic_id);
      CREATE INDEX IF NOT EXISTS idx_principle_mastery_user ON principle_mastery(user_id);
      CREATE INDEX IF NOT EXISTS idx_review_schedule_due ON review_schedule(due_at);
      CREATE INDEX IF NOT EXISTS idx_review_schedule_user ON review_schedule(user_id);
      CREATE INDEX IF NOT EXISTS idx_tutor_sessions_user ON tutor_sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_tutor_sessions_topic ON tutor_sessions(topic_id);
      CREATE INDEX IF NOT EXISTS idx_tutor_messages_session ON tutor_messages(session_id);
      CREATE INDEX IF NOT EXISTS idx_support_requests_user ON support_requests(user_id);
      CREATE INDEX IF NOT EXISTS idx_support_requests_status ON support_requests(status);
      CREATE TABLE IF NOT EXISTS waitlist_signups (
        id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL,
        source VARCHAR(50) DEFAULT 'pro',
        user_id VARCHAR(255) REFERENCES users(id),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_support_messages_request ON support_messages(request_id);
      CREATE INDEX IF NOT EXISTS generation_jobs_status_idx ON generation_jobs(status);
      CREATE UNIQUE INDEX IF NOT EXISTS waitlist_signups_email_unique ON waitlist_signups(email);
    `);

    // Also applies anything added after this initial bootstrap was written
    // (e.g. columns added to `topics` later) — safe no-op if already present.
    await runIncrementalMigrations();

    console.log("Migration completed successfully!");
  } catch (error) {
    console.error("Migration failed:", error);
    throw error;
  } finally {
    await pool.end();
  }
}

migrate()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Fatal migration error:", error);
    process.exit(1);
  });
