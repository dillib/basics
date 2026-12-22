# BasicsTutor vision

**Goal (Pranav, Dec 2026):** BasicsTutor is the world's leading AI tutoring platform for the next 25 years, and it is AI-native: AI agents teach, check, measure and improve it every day, and people decide what matters.

Twenty-five years is longer than any AI model, AI company or search engine ranking will last. So we build on what lasts: our own curriculum, our own learner data, proof that people learn, and a name people and AI assistants trust. Models are tools we swap; they are never the product.

If a plan, PR or prompt conflicts with this file, this file wins, or the conflict goes to Pranav.

## The six principles

### 1. Durable architecture

Boring, well-known parts that will still run in ten years: TypeScript, Postgres, plain HTML pages, markdown. Every outside service sits behind one small module with an off switch, so it can be replaced without touching the rest.

- **Rule:** a new outside dependency needs a reason, an owner module, an env off switch and a fallback, written in the PR.
- **Where we stand:** stack is React/Vite, Express, Neon Postgres + Drizzle, Render behind Cloudflare. Kill switches already used: `LESSON_SUMMARIES`, `LESSON_SOURCES`, `CONTENT_FIXES`, `INDEXNOW_DISABLED`.

### 2. No load-bearing dying API

No single AI company should be load-bearing. Every AI call goes through one provider-neutral layer that names a task, not a company, so a provider can be added, swapped or dropped in one file.

- **Rule:** new AI calls go through `server/llm.ts` (task routes, where a second provider is a one-line fallback). No direct vendor SDK calls in feature code.
- **Rule:** once a month, check the deprecation pages of every provider we use and log it in the factory log.
- **Where we stand:** small tasks route through `server/llm.ts`. Other providers: Perplexity (research and sources, `server/research.ts`), TypeSafe Jev (safety decisions, optional), Anthropic (concept animations, and the backup text model in `server/llm-backup.ts`, optional).
- **Backup (Dec 2026):** Gemini 2.5 Flash answers first. If it can't be reached, Claude takes over for lesson writing, fact checks, quizzes, the lesson tutor, search help, "Go deeper" and reader Q&A. Off switch: `LLM_BACKUP=off`. A request Gemini blocks for safety is never sent to the backup.
- **Known exception:** the kids' tutor, test prep, photo checks and the nightly jobs still have only Gemini. The first three carry children's words, learners' papers or images, so giving them a second company needs Pranav's decision and a privacy policy change.

### 3. We own the curriculum, the data and the learner model

The value lives in what we store, not in the model that drafted it.

- **Curriculum:** lessons, principles, quizzes, worksheets, summaries and sources live in our database and repo, versioned (`topic_versions`), and are served as our own pages and markdown. Over time they map to recognised standards (for example Common Core codes on worksheets) so the library is a curriculum, not a pile of answers.
- **Learner model:** what each learner knows lives in our tables (`progress`, quiz answers, `learning_checks`, `principle_mastery`, `review_schedule`, tutor sessions). `server/learning.ts` turns it into one memory that lessons, quizzes and the tutor share. It is kept under the learner's account and our privacy policy. It is never sent to train an outside model.
- **Rule:** switching AI providers must never lose content or learner history. Anonymous analytics (counts) and the personal learner model stay separate.

### 4. Trust and safety

Many learners are children. Trust is the moat and one bad lesson can cost years.

- **Rule:** every lesson passes the publish gate before it is listed (word lists that need no AI, kid suitability, accuracy check). Failing lessons are held, never silently shown.
- **Rule:** the accuracy check runs on a different model family than the writer when possible, the same "no one grades its own work" rule the Software Factory uses for code. Today both are Gemini (part of the known exception under principle 2).
- **Rule:** lessons show checkable sources. We never claim a source we did not check.
- **Rule:** collect the least data that works. No third-party trackers. Auth, billing, signup and learner data changes are high risk and need Pranav's approval.

### 5. Measurable learning outcomes

We win by proving people learn, not only by traffic or sales.

- **Rule:** a feature that claims to help learning names the outcome it moves and how we measure it.
- **Outcome metrics (anonymous counts first):** quiz pass rate per lesson, spaced-repetition reviews completed (retention), mastery gained per learner per month, and later before/after checks on the same principle.
- **Where we stand:** from 7 days after learning an idea, its review asks a real question. Learners who get it right are counted each week as the first company goal, in Admin > Goals. The goals, and the agents that work on them, are in [GOALS.md](GOALS.md).

### 6. SEO/AEO distribution

Learners and AI assistants worldwide should find us first and cite us.

- **Rule:** public lessons and worksheets are server-rendered, cached at the edge, in the sitemap, available as markdown (`/topic/<slug>.md`, `llms.txt`, `llms-full.txt`), answer-first, and cite sources.
- **Rule:** any change to robots, canonicals, sitemap, redirects, caching or llms output gets an SEO/AEO check after deploy.
- **Where we stand:** baseline 15 pages indexed (Dec 17, 2026); cache HIT verified; IndexNow on; answer-first summaries and sources on the top 30 lessons.

## How we use this file

- Every proposal states its phase, expected traffic/revenue impact, metric, rollback, and which principle it serves.
- The PR reviewer checks the "Long-term fit" line in the checklist (CLAUDE.md / AGENTS.md).
- Muse reviews this file once a quarter and updates the "Where we stand" lines with real numbers. Changing a principle needs Pranav's approval.
