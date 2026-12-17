import type { Request } from "express";
import type { Topic, Principle } from "@shared/schema";
import type { FaqItem } from "@shared/lesson-qa";
import { isLevel, LEVEL_LABELS } from "@shared/levels";
import { canonicalCategory, CANONICAL_ORDER } from "../client/src/lib/categories";
import { lessonTitleTag, cleanLessonTitle, lessonByline } from "@shared/lessonTitle";
import { adviceKind, ADVICE_NOTE } from "@shared/advice";
import { faqCategories } from "../client/src/data/helpFaqs";
import { FOUNDER, HOW_LESSONS_ARE_MADE, LIMITS } from "../client/src/data/aboutContent";

export { lessonTitleTag };

const SITE_NAME = "BasicsTutor";
/** Public founder name (a pen name; never the founder's legal name). */
export const FOUNDER_NAME = "Pranav Tej";
const DEFAULT_DESCRIPTION =
  "Understand anything, explained from first principles. Get instant AI-generated breakdowns with quizzes, mind maps, and printable reference sheets.";

/**
 * The public-facing base URL. Prefer an explicit PUBLIC_URL (correct behind
 * proxies / custom domains); otherwise derive it from the request.
 */
export function publicBaseUrl(req: Request): string {
  const fromEnv = process.env.PUBLIC_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

/** Escape a string for safe interpolation into an HTML attribute / text node. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface PageMeta {
  /** e.g. "noindex" for private pages. */
  robots?: string;
  title: string;
  description: string;
  url: string;
  image?: string;
  type?: string; // og:type
  jsonLd?: Record<string, unknown>;
  /** Other formats of the same page, e.g. the lesson's markdown copy. */
  alternates?: { type: string; href: string }[];
}

/** Sources saved by the research step (validationData.sources), if any. */
function topicSources(topic: Topic): { title: string; url: string; date?: string }[] {
  const raw = (topic.validationData as { sources?: unknown } | null)?.sources;
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is { title: string; url: string; date?: string } =>
    !!s && typeof s.url === "string" && /^https?:\/\//i.test(s.url) && typeof s.title === "string").slice(0, 8);
}

function practicalSteps(topic: Topic): string[] {
  return Array.isArray(topic.practicalSteps) ? (topic.practicalSteps as unknown[]).filter((s): s is string => typeof s === "string") : [];
}

/** Lesson text may carry **bold** / *italic* (see client InlineText). Strip for plain-text fields. */
function plain(value: string): string {
  return value.replace(/\*\*([^*\n]+?)\*\*/g, "$1").replace(/\*([^*\s](?:[^*\n]*?[^*\s])?)\*/g, "$1");
}

/** Escape, then render **bold** / *italic* as real tags (for the crawler snapshot). */
function richText(value: string): string {
  return escapeHtml(value)
    .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\s](?:[^*\n]*?[^*\s])?)\*/g, "<em>$1</em>");
}

/** Snippets over ~155 chars get cut mid-word; end on a word boundary instead. */
export function clampDescription(text: string, max = 155): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:.\-–—]+$/, "") + "…";
}

export function buildTopicMeta(topic: Topic, baseUrl: string, principles: Principle[] = [], faq: FaqItem[] = []): PageMeta {
  const url = `${baseUrl}/topic/${topic.slug}`;
  // Kid/Teen/Adult variants of the same title are separate indexable URLs --
  // without the level in the tag, they'd carry near-identical titles, which
  // reads to search engines as duplicate content rather than three distinct pages.
  const levelSuffix =
    isLevel(topic.level) && topic.level !== "adult" ? ` for ${LEVEL_LABELS[topic.level]}` : "";
  const title = lessonTitleTag(`${topic.title}${levelSuffix}`);
  const description = clampDescription(plain(
    topic.description ||
    `Learn ${topic.title} from first principles: clear explanations, real-world analogies, and a quiz to test your understanding.`,
  ));
  const image = `${baseUrl}/og/${topic.slug}`;
  // Same Organization/Person nodes as the site-wide block in index.html, so
  // one @id never carries two different definitions.
  const org = {
    "@type": "Organization",
    "@id": `${baseUrl}/#organization`,
    name: SITE_NAME,
    url: `${baseUrl}/`,
    founder: { "@id": `${baseUrl}/#founder` },
    logo: { "@type": "ImageObject", url: `${baseUrl}/logo-512.png`, width: 512, height: 512 },
  };
  const founder = { "@type": "Person", "@id": `${baseUrl}/#founder`, name: FOUNDER_NAME, jobTitle: "Founder", url: `${baseUrl}/about` };
  const lessonName = cleanLessonTitle(topic.title);
  const level = isLevel(topic.level) ? topic.level : "adult";
  const sources = topicSources(topic);

  // One graph per page: the lesson (Article + LearningResource, so it's
  // eligible for article features AND described as learning material), the
  // breadcrumb trail shown in results, and the publisher. dateModified moves
  // when the content is rewritten (self-heal / regenerate), which tells
  // search engines the page was refreshed.
  const lesson: Record<string, unknown> = {
    "@type": ["Article", "LearningResource"],
    "@id": `${url}#lesson`,
    headline: lessonName.slice(0, 110),
    name: lessonName,
    description,
    url,
    mainEntityOfPage: url,
    image: [image],
    inLanguage: "en",
    isAccessibleForFree: true,
    learningResourceType: "Concept explainer",
    educationalLevel: LEVEL_LABELS[level],
    audience: { "@type": "EducationalAudience", educationalRole: "student", audienceType: LEVEL_LABELS[level] },
    ...(topic.category ? { about: topic.category, articleSection: topic.category } : {}),
    ...(topic.estimatedMinutes ? { timeRequired: `PT${topic.estimatedMinutes}M` } : {}),
    ...(topic.createdAt ? { datePublished: new Date(topic.createdAt).toISOString() } : {}),
    ...(topic.updatedAt || topic.createdAt ? { dateModified: new Date((topic.updatedAt || topic.createdAt)!).toISOString() } : {}),
    ...(principles.length ? { teaches: principles.map((p) => plain(p.title)) } : {}),
    ...(sources.length
      ? { citation: sources.map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url, ...(s.date ? { datePublished: s.date } : {}) })) }
      : {}),
    author: { "@id": org["@id"] },
    publisher: { "@id": org["@id"] },
  };
  const breadcrumbs = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
      { "@type": "ListItem", position: 2, name: "Topic Library", item: `${baseUrl}/topics` },
      { "@type": "ListItem", position: 3, name: lessonName, item: url },
    ],
  };

  return {
    title,
    description,
    url,
    // Per-topic 1200x630 share card (server/og-image.ts via /og/:slug).
    image,
    type: "article",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        lesson, breadcrumbs, org, founder,
        ...(faq.length
          ? [{ "@type": "FAQPage", "@id": `${url}#students-asked`, mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }]
          : []),
      ],
    },
  };
}

/**
 * Inject page metadata into an HTML document. Strips the existing title and
 * description/OG/Twitter/canonical tags, then writes a fresh block before
 * </head>. All dynamic values are HTML-escaped; JSON-LD is made script-safe.
 */
export function injectMeta(html: string, meta: PageMeta): string {
  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, "")
    .replace(/<meta\s+property=["']og:[^"']*["'][^>]*>/gi, "")
    .replace(/<meta\s+name=["']twitter:[^"']*["'][^>]*>/gi, "")
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<link\s+rel=["']alternate["'][^>]*>/gi, "");

  const image = meta.image ? escapeHtml(meta.image) : "";
  // We now generate a proper 1200x630 card per topic, so use the large card.
  const cardType = meta.image ? "summary_large_image" : "summary";

  const jsonLd = meta.jsonLd
    ? `\n    <script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c")}</script>`
    : "";

  const tags =
    `\n    <title>${escapeHtml(meta.title)}</title>` +
    `\n    <meta name="description" content="${escapeHtml(meta.description)}" />` +
    `\n    <link rel="canonical" href="${escapeHtml(meta.url)}" />` +
    `\n    <meta property="og:site_name" content="${SITE_NAME}" />` +
    `\n    <meta property="og:title" content="${escapeHtml(meta.title)}" />` +
    `\n    <meta property="og:description" content="${escapeHtml(meta.description)}" />` +
    `\n    <meta property="og:type" content="${meta.type || "website"}" />` +
    `\n    <meta property="og:url" content="${escapeHtml(meta.url)}" />` +
    (image ? `\n    <meta property="og:image" content="${image}" />` : "") +
    (image ? `\n    <meta property="og:image:width" content="1200" />\n    <meta property="og:image:height" content="630" />` : "") +
    `\n    <meta name="twitter:card" content="${cardType}" />` +
    `\n    <meta name="twitter:title" content="${escapeHtml(meta.title)}" />` +
    `\n    <meta name="twitter:description" content="${escapeHtml(meta.description)}" />` +
    (image ? `\n    <meta name="twitter:image" content="${image}" />` : "") +
    jsonLd +
    (meta.alternates ?? []).map((a) => `\n    <link rel="alternate" type="${escapeHtml(a.type)}" href="${escapeHtml(a.href)}" />`).join("") +
    (meta.robots ? `\n    <meta name="robots" content="${escapeHtml(meta.robots)}" />` : "") +
    "\n  ";

  return stripped.replace(/<\/head>/i, `${tags}</head>`);
}

/**
 * Server-rendered content snapshot for a topic page, injected into #root so
 * crawlers that don't execute JavaScript (or delay their JS-render pass) get
 * the actual lesson -- not just the title and meta description. React's
 * createRoot().render() cleanly replaces this on mount for real visitors, so
 * there's no hydration to keep in sync; it's a pre-render shell, not SSR.
 * Classnames are reused verbatim from TopicLearningPage.tsx so the compiled
 * Tailwind CSS (already shipped in the stylesheet <link>) styles it before
 * any JS runs, instead of a flash of unstyled text.
 */
/** "The short answer" box: the stored answer, else the lesson's principles as a list. */
function renderShortAnswer(topic: Topic, principles: Principle[]): string {
  const answer = (topic as { shortAnswer?: string | null }).shortAnswer;
  if (answer) return `<section class="mb-4"><h2 class="text-lg font-semibold mb-1">The short answer</h2><p>${richText(answer)}</p></section>`;
  if (!principles.length) return "";
  return `<section class="mb-4"><h2 class="text-lg font-semibold mb-1">The short answer</h2><p>It comes down to ${principles.length} ideas:</p><ol class="list-decimal pl-5">${principles.map((p) => `<li>${richText(p.title)}</li>`).join("")}</ol></section>`;
}

/** A lesson linked from a snapshot. */
export interface LessonLink {
  title: string;
  slug: string;
  category?: string | null;
  description?: string | null;
}

const lessonAnchor = (t: LessonLink) => `<a href="/topic/${encodeURIComponent(t.slug)}">${escapeHtml(cleanLessonTitle(t.title))}</a>`;

export function renderContentSnapshot(topic: Topic, principles: Principle[], related: LessonLink[] = [], faq: FaqItem[] = []): string {
  const badges = [
    topic.category,
    topic.difficulty,
    topic.estimatedMinutes ? `${topic.estimatedMinutes} min` : null,
  ]
    .filter(Boolean)
    .map((b) => `<span class="text-xs text-muted-foreground">${escapeHtml(b as string)}</span>`)
    .join('<span class="text-muted-foreground/30">&middot;</span>');

  const sections = principles
    .map((p) => {
      const analogy = p.analogy
        ? `\n      <p class="text-base italic text-muted-foreground mb-4">${richText(p.analogy)}</p>`
        : "";
      const takeaways =
        p.keyTakeaways && p.keyTakeaways.length > 0
          ? `\n      <ul class="list-disc pl-5 space-y-1 text-sm text-muted-foreground">${p.keyTakeaways
              .map((t) => `<li>${richText(t)}</li>`)
              .join("")}</ul>`
          : "";
      return `    <section class="mb-10 pb-10 border-b border-border">
      <h2 class="text-2xl font-semibold mb-3">${richText(p.title)}</h2>
      <p class="text-base leading-relaxed text-foreground/90 mb-4">${richText(p.explanation)}</p>${analogy}${takeaways}
    </section>`;
    })
    .join("\n");

  // Same extra sections the page shows, so crawlers index them too.
  const steps = practicalSteps(topic);
  const stepsHtml = steps.length
    ? `\n    <section class="mb-10">
      <h2 class="text-xl font-semibold mb-3">Put it into practice</h2>
      <ul class="list-disc pl-5 space-y-2">${steps.map((s) => `<li>${richText(s)}</li>`).join("")}</ul>
    </section>`
    : "";
  const faqHtml = faq.length
    ? `\n    <section class="mb-10">
      <h2 class="text-xl font-semibold mb-3">Students also asked</h2>
      ${faq.map((f) => `<h3 class="font-semibold mt-4 mb-1">${escapeHtml(f.q)}</h3>\n      <p class="text-foreground/90">${escapeHtml(f.a)}</p>`).join("\n      ")}
    </section>`
    : "";
  const sources = topicSources(topic);
  const sourcesHtml = sources.length
    ? `\n    <section class="mb-10">
      <h2 class="text-xl font-semibold mb-3">Sources</h2>
      <ol class="list-decimal pl-5 space-y-1 text-sm">${sources
        .map((s) => `<li><a href="${escapeHtml(s.url)}" rel="noopener nofollow">${escapeHtml(s.title)}</a>${s.date ? ` · ${escapeHtml(s.date)}` : ""}</li>`)
        .join("")}</ol>
    </section>`
    : "";

  // Crawlable links: where this lesson sits, and where to go next. Without
  // them, crawlers that don't run JavaScript (and link equity) dead-end here.
  const field = canonicalCategory(topic.category);
  const crumbs = `<nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted-foreground"><a href="/">Home</a> › <a href="/topics">Topic Library</a> › <span>${escapeHtml(field)}</span></nav>`;
  const relatedHtml = related.length
    ? `\n    <section class="mb-10">
      <h2 class="text-xl font-semibold mb-3">Keep learning</h2>
      <ul class="list-disc pl-5 space-y-1">${related.map((t) => `<li>${lessonAnchor(t)}</li>`).join("")}</ul>
      <p class="mt-3"><a href="/topics">Browse all lessons</a></p>
    </section>`
    : `\n    <p><a href="/topics">Browse all lessons</a></p>`;

  return `<main class="container mx-auto px-6 py-12">
    ${crumbs}
    <header class="mb-8">
      <h1 class="text-3xl sm:text-4xl font-bold mb-3">${escapeHtml(cleanLessonTitle(topic.title))}</h1>
      ${renderShortAnswer(topic, principles)}
      ${topic.description ? `<p class="text-lg text-muted-foreground leading-relaxed mb-3">${escapeHtml(plain(topic.description))}</p>` : ""}
      ${adviceKind(topic.slug) ? `<p class="text-sm text-muted-foreground mb-3">${escapeHtml(ADVICE_NOTE[adviceKind(topic.slug)!])}</p>` : ""}
      <p class="text-sm text-muted-foreground mb-3">${escapeHtml(lessonByline(topic))} · <a href="/about#how-lessons-are-made">How we make lessons</a></p>
      <div class="flex flex-wrap items-center gap-3">${badges}</div>
    </header>
${sections}${stepsHtml}${faqHtml}${sourcesHtml}${relatedHtml}
  </main>`;
}

// -- Non-lesson pages -------------------------------------------------------

const DEFAULT_IMAGE = "/og-default.png";

/** Title/description per public page (each unique; titles ≤ 60 chars). */
export const PAGE_META: Record<string, { title: string; description: string }> = {
  "/": {
    title: "BasicsTutor: Understand Anything from First Principles",
    description: "Type any topic and get a lesson that breaks it down to its fundamentals and rebuilds it until it clicks. Free, with quizzes and printable sheets.",
  },
  "/topics": {
    title: "Topic Library: Lessons Explained Simply | BasicsTutor",
    description: "Browse every BasicsTutor lesson by field: science, technology, money, health, the mind and more, each explained from first principles.",
  },
  "/why": {
    title: "The Method: Learning from First Principles | BasicsTutor",
    description: "Why BasicsTutor teaches the few truths a subject rests on, then builds back up, and how that differs from asking an AI chatbot.",
  },
  "/about": {
    title: "About BasicsTutor: Who We Are & How Lessons Are Made",
    description: "BasicsTutor is built by founder Pranav Tej. How every lesson is researched, written with AI, fact-checked and corrected by readers.",
  },
  "/help": { title: "Help & FAQ | BasicsTutor", description: "Answers to common questions about BasicsTutor: lessons, levels, quizzes, reference sheets, accounts and privacy." },
  "/contact": { title: "Contact Us | BasicsTutor", description: "Get in touch with the BasicsTutor team. We read every message." },
  "/support": { title: "Support & Feedback | BasicsTutor", description: "Report a problem, request a topic or share feedback on BasicsTutor." },
  "/pricing": { title: "Pricing: Free During Early Access | BasicsTutor", description: "BasicsTutor is free while it's early. No credit card needed to start learning." },
  "/terms": { title: "Terms of Service | BasicsTutor", description: "The plain-language terms for using BasicsTutor." },
  "/privacy": { title: "Privacy Policy | BasicsTutor", description: "What BasicsTutor collects, why, and the choices you have." },
  "/homework": {
    title: "Free Homework Help, Step by Step | BasicsTutor",
    description: "Snap or type your homework. A patient tutor guides you through each problem with questions and hints, K-12 math, science, reading, writing and more.",
  },
  "/tutor": {
    title: "Free AI Tutor for Kids: Math, Reading, Writing | BasicsTutor",
    description: "A patient one-on-one tutor for kids K-8. It asks questions and gives hints so your child works it out, never just the answer. No sign-up.",
  },
  "/test-prep": {
    title: "Test Prep Help: Learn the Concepts | BasicsTutor",
    description: "Paste your homework or test questions, images too. Learn the concepts behind them, try each one with hints, and see answers after you try.",
  },
};

/** Signed-in or transactional pages: never index them. */
export const NOINDEX_PATHS = ["/dashboard", "/account", "/admin", "/checkout/success", "/checkout/cancel", "/merch"];

/** A student's study set: private (unguessable link), never indexed. */
const STUDY_SET = /^\/test-prep\/[A-Za-z0-9_-]+$/;
/** A lesson's printable reference sheet: the lesson itself is the indexed page. */
const REFERENCE_SHEET = /^\/topic\/[^/]+\/sheet$/;
/** A child's tutoring session: private, never indexed. */
const TUTOR_SESSION = /^\/tutor\/[A-Za-z0-9_-]+$/;

export function isNoindexPath(path: string): boolean {
  return NOINDEX_PATHS.includes(path) || STUDY_SET.test(path) || TUTOR_SESSION.test(path) || REFERENCE_SHEET.test(path);
}

/** Every client route; anything else is a real 404 (not a soft-404 200). */
export function isKnownPath(path: string): boolean {
  return path in PAGE_META || isNoindexPath(path) || /^\/topic\/[^/]+$/.test(path);
}

export function buildPageMeta(path: string, baseUrl: string): PageMeta | null {
  const page = PAGE_META[path];
  if (!page) return null;
  return {
    title: page.title,
    description: page.description,
    url: `${baseUrl}${path === "/" ? "/" : path}`,
    image: `${baseUrl}${DEFAULT_IMAGE}`,
    type: "website",
    ...(path === "/topics"
      ? { jsonLd: { "@context": "https://schema.org", "@type": "CollectionPage", name: "Topic Library", url: `${baseUrl}/topics`, isPartOf: { "@id": `${baseUrl}/#website` } } }
      : {}),
  };
}

/** Group lessons by canonical field, in the library's display order. */
function byField(lessons: LessonLink[]): [string, LessonLink[]][] {
  const groups = new Map<string, LessonLink[]>();
  for (const t of lessons) {
    const f = canonicalCategory(t.category);
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f)!.push(t);
  }
  return CANONICAL_ORDER.filter((f) => groups.has(f)).map((f) => [f, groups.get(f)!.sort((a, b) => a.title.localeCompare(b.title))]);
}

/** Crawlable Topic Library: every public lesson, linked, grouped by field. */
export function renderLibrarySnapshot(lessons: LessonLink[]): string {
  const groups = byField(lessons)
    .map(([field, ts]) => `    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-2">${escapeHtml(field)}</h2>
      <ul class="list-disc pl-5 space-y-1">${ts.map((t) => `<li>${lessonAnchor(t)}</li>`).join("")}</ul>
    </section>`)
    .join("\n");
  return `<main class="container mx-auto px-6 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold mb-3">Topic Library</h1>
    <p class="text-lg text-muted-foreground mb-8">${lessons.length} lessons, each explained from first principles.</p>
${groups}
  </main>`;
}

/**
 * Crawlable home page: what BasicsTutor is, a real search form, the featured
 * lessons (the same sample lessons the React home page shows) and a few
 * lessons per subject, so every field is one link from the home page.
 */
export function renderHomeSnapshot(featured: LessonLink[], all: LessonLink[] = []): string {
  const fields = byField(all)
    .map(([field, ts]) => `<li><strong>${escapeHtml(field)}:</strong> ${ts.slice(0, 3).map(lessonAnchor).join(", ")}</li>`)
    .join("");
  // Visually hidden: the real home page (hero) looks nothing like this list, so
  // showing it for the moment before the app loads read as a broken page.
  // Crawlers and screen readers still get it.
  return `<main class="sr-only">
  <div class="container mx-auto px-6 py-12">
    <h1 class="text-4xl font-bold mb-4">Understand anything, explained from first principles</h1>
    <p class="text-lg text-muted-foreground mb-8">Stop memorizing. Start understanding. Type any topic and BasicsTutor breaks it down to the few truths it rests on, then rebuilds it step by step until it clicks, with a live visual for each idea, a quiz and a printable reference sheet. Free while it's early.</p>
    <form action="/topics" method="get" role="search"><label for="ssr-q">Search lessons</label> <input id="ssr-q" name="q" type="search" /> <button type="submit">Search</button></form>
    <nav class="mb-8"><a href="/topics">Browse the Topic Library</a> · <a href="/why">The Method</a> · <a href="/homework">Homework help</a> · <a href="/tutor">Tutor for kids</a> · <a href="/help">Help</a></nav>
    <section>
      <h2 class="text-xl font-semibold mb-3">How it works</h2>
      <ol class="list-decimal pl-5 space-y-1"><li>Type any topic, from quantum physics to baking bread.</li><li>BasicsTutor finds the few fundamental truths it rests on.</li><li>It rebuilds the idea principle by principle, with a live visual, a quiz and a printable sheet.</li></ol>
    </section>
    <section>
      <h2 class="text-xl font-semibold mb-3">Popular lessons</h2>
      <ul class="list-disc pl-5 space-y-1">${featured.map((t) => `<li>${lessonAnchor(t)}${t.description ? `: ${escapeHtml(clampDescription(plain(t.description), 140))}` : ""}</li>`).join("")}</ul>
    </section>${fields ? `
    <section>
      <h2 class="text-xl font-semibold mb-3">Browse by subject</h2>
      <ul class="list-disc pl-5 space-y-1">${fields}</ul>
    </section>` : ""}
  </div>
  </main>`;
}

/** Home page JSON-LD: the featured lessons as an ItemList (site-wide WebSite/Organization live in index.html). */
export function buildHomeJsonLd(baseUrl: string, featured: LessonLink[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${baseUrl}/#popular-lessons`,
    name: "Popular lessons",
    itemListElement: featured.map((t, i) => ({
      "@type": "ListItem", position: i + 1, name: cleanLessonTitle(t.title), url: `${baseUrl}/topic/${t.slug}`,
    })),
  };
}

/** Lessons whose title or description contains q (the server side of /topics?q=). */
export function filterLessons(lessons: LessonLink[], q: string): LessonLink[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return lessons;
  return lessons.filter((t) => t.title.toLowerCase().includes(needle) || (t.description ?? "").toLowerCase().includes(needle));
}

// Crawlable text for the static pages (same copy the app renders).

const page = (h1: string, intro: string, body: string) => `<main class="container mx-auto px-6 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold mb-3">${escapeHtml(h1)}</h1>
    <p class="text-lg text-muted-foreground mb-8">${escapeHtml(intro)}</p>
${body}
  </main>`;

export function renderAboutSnapshot(): string {
  const steps = HOW_LESSONS_ARE_MADE.map((s) => `<li><strong>${escapeHtml(s.title)}.</strong> ${escapeHtml(s.body)}</li>`).join("");
  return page("About BasicsTutor", "One founder, one idea: understanding beats memorizing.", `    <section class="mb-10">
      <h2 class="text-2xl font-semibold mb-3">The founder</h2>
      <blockquote>${FOUNDER.note.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</blockquote>
      <p>— ${escapeHtml(FOUNDER.name)}, ${escapeHtml(FOUNDER.title)}</p>
    </section>
    <section id="how-lessons-are-made" class="mb-10">
      <h2 class="text-2xl font-semibold mb-3">How lessons are made</h2>
      <ol class="list-decimal pl-5 space-y-2">${steps}</ol>
    </section>
    <section>
      <h2 class="text-2xl font-semibold mb-3">What to keep in mind</h2>
      <ul class="list-disc pl-5 space-y-1">${LIMITS.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>
      <p><a href="/contact">Contact us</a> · <a href="/topics">Browse the Topic Library</a></p>
    </section>`);
}

export function renderHelpSnapshot(): string {
  const cats = faqCategories.map((c) => `    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-2">${escapeHtml(c.title)}</h2>
${c.faqs.map((q) => `      <h3 class="font-semibold">${escapeHtml(q.question)}</h3>
      <p class="mb-3">${escapeHtml(q.answer)}</p>`).join("\n")}
    </section>`).join("\n");
  return page("Help Center", "Answers to common questions about BasicsTutor.", cats + `\n    <p><a href="/contact">Still stuck? Contact us</a></p>`);
}

export function renderWhySnapshot(): string {
  return page(
    "AI gives you answers. BasicsTutor gives you understanding.",
    "AI chatbots are great for quick answers. To truly understand a subject, you need its fundamentals, built up in order, and a way to check you've got it.",
    `    <section class="mb-8">
      <h2 class="text-2xl font-semibold mb-3">The method</h2>
      <ol class="list-decimal pl-5 space-y-2">
        <li><strong>Strip it to fundamentals.</strong> Start from what must be true: the handful of facts everything else rests on.</li>
        <li><strong>Rebuild principle by principle.</strong> Each principle is derived from the ones before it, with a precise analogy.</li>
        <li><strong>See each idea in motion.</strong> Principles come with live visuals: a simulation, a process, a feedback loop.</li>
        <li><strong>Test it, then review it.</strong> A quiz checks real understanding; spaced review brings ideas back before you forget.</li>
      </ol>
    </section>
    <p><a href="/topics">Browse the Topic Library</a> · <a href="/about#how-lessons-are-made">How lessons are made</a></p>`,
  );
}

export function renderContactSnapshot(): string {
  return page("Talk to a human", "Questions, feedback, or something not working? Send a note. We reply within 24–48 hours.",
    `    <p><a href="/help">Help Center</a> · <a href="/support">Support &amp; feedback</a> · <a href="/about">About BasicsTutor</a></p>`);
}

export function renderTestPrepSnapshot(): string {
  return page("Paste your questions. Learn what they're testing.",
    "Copy your homework or practice test (images too) and paste it here. You'll learn the ideas behind each question, try them yourself with hints, and see the answers after you've had a go.",
    `    <ul class="list-disc pl-5 space-y-1">
      <li><strong>Learn the ideas.</strong> Your questions are grouped by the concepts they test, each with a short explanation and a worked example.</li>
      <li><strong>Try it yourself.</strong> Answer each question, get hints when you're stuck, and see the answer after you've had a go.</li>
      <li><strong>Know you're ready.</strong> Practice what you missed, take it as a test, and see which topics you've got.</li>
    </ul>`);
}

export function renderHomeworkSnapshot(): string {
  return page("Stuck on homework? Work it out, step by step.",
    "Take a photo of your homework or type the question. A patient tutor guides you through it one step at a time, so you understand it, not just finish it. Kindergarten to grade 12, free, no sign-up.",
    `    <ul class="list-disc pl-5 space-y-1">
      <li><strong>Any subject.</strong> Math, science, reading, writing and social studies.</li>
      <li><strong>Your whole worksheet.</strong> Snap the page and work through each problem in turn.</li>
      <li><strong>Learn it, don't copy it.</strong> The tutor asks questions and gives hints that get more specific only when you need them. It never just hands over the answer.</li>
      <li><strong>Private.</strong> No accounts. Photos are read once and not kept; sessions are deleted after 30 days.</li>
    </ul>`);
}

export function renderTutorSnapshot(): string {
  return page("A tutor that helps your child work it out.",
    "One-on-one help with math, reading and writing for kindergarten to grade 8. The tutor asks questions and gives hints one step at a time, so your child does the thinking. Free, no sign-up.",
    `    <ul class="list-disc pl-5 space-y-1">
      <li><strong>Math.</strong> Type or photograph a homework problem. The tutor solves it privately first, then guides your child step by step and checks each step.</li>
      <li><strong>Reading.</strong> A short passage at your child's level, with questions that build from finding details to the main idea. Younger readers can read aloud.</li>
      <li><strong>Writing.</strong> Plan, draft and revise. Your child writes every word; the tutor gives sentence starters and one thing to improve at a time.</li>
      <li><strong>Safe for kids.</strong> No accounts, no names, no photos kept. Every message is checked, and sessions are deleted after 30 days.</li>
    </ul>`);
}

/** llms.txt: a plain map of the site for AI assistants (llmstxt.org). Lesson links point at the markdown copy. */
export function buildLlmsTxt(baseUrl: string, lessons: LessonLink[]): string {
  const sections = byField(lessons)
    .map(([field, ts]) => `## ${field}\n\n${ts.map((t) => `- [${t.title}](${baseUrl}/topic/${t.slug}.md)${t.description ? `: ${clampDescription(plain(t.description), 140)}` : ""}`).join("\n")}`)
    .join("\n\n");
  return `# BasicsTutor

> Free lessons that explain any topic from first principles: the few fundamental truths it rests on, rebuilt step by step, with real-world analogies, practice steps and cited sources. Levels for kids, teens and adults.

Every lesson is a web page at ${baseUrl}/topic/<slug> and plain markdown at ${baseUrl}/topic/<slug>.md. The links below go to the markdown.

- [Topic Library](${baseUrl}/topics): every lesson, grouped by field
- [The Method](${baseUrl}/why): how BasicsTutor teaches
- [Homework help](${baseUrl}/homework): step-by-step help with homework, K-12, from a photo or typed question; guides with hints instead of giving answers
- [Tutor for kids](${baseUrl}/tutor): free one-on-one math, reading and writing help, K-8, that guides with questions instead of giving answers

${sections}

## Optional

- [All lessons, full text](${baseUrl}/llms-full.txt): every lesson above in one markdown file
`;
}

/**
 * One lesson as markdown: the same content as the crawler snapshot
 * (short answer, principles with analogy and takeaways, practice steps,
 * sources), for AI assistants and anyone who wants the plain text.
 */
export function lessonToMarkdown(topic: Topic, principles: Principle[], baseUrl: string): string {
  const url = `${baseUrl}/topic/${topic.slug}`;
  const meta = [
    canonicalCategory(topic.category),
    isLevel(topic.level) ? `Level: ${LEVEL_LABELS[topic.level]}` : null,
    topic.difficulty,
    topic.estimatedMinutes ? `${topic.estimatedMinutes} min` : null,
  ].filter(Boolean).join(" · ");
  const out: string[] = [`# ${cleanLessonTitle(topic.title)}`, ""];
  if (topic.description) out.push(`> ${plain(topic.description).replace(/\s+/g, " ").trim()}`, "");
  out.push(`Source: ${url}  `, `${meta}  `, `${lessonByline(topic)}`, "");
  const answer = (topic as { shortAnswer?: string | null }).shortAnswer;
  if (answer) out.push("## The short answer", "", answer, "");
  else if (principles.length) out.push("## The short answer", "", `It comes down to ${principles.length} ideas:`, "", ...principles.map((p, i) => `${i + 1}. ${p.title}`), "");
  const advice = adviceKind(topic.slug);
  if (advice) out.push(`_${ADVICE_NOTE[advice]}_`, "");
  [...principles].sort((a, b) => a.orderIndex - b.orderIndex).forEach((p, i) => {
    out.push(`## ${i + 1}. ${p.title}`, "", p.explanation, "");
    if (p.analogy) out.push(`**Analogy:** ${p.analogy}`, "");
    if (p.keyTakeaways?.length) out.push("Key takeaways:", "", ...p.keyTakeaways.map((k) => `- ${k}`), "");
  });
  const steps = practicalSteps(topic);
  if (steps.length) out.push("## Put it into practice", "", ...steps.map((s) => `- ${s}`), "");
  const sources = topicSources(topic);
  if (sources.length) out.push("## Sources", "", ...sources.map((s, i) => `${i + 1}. [${s.title.replace(/[\[\]]/g, "")}](${s.url})${s.date ? ` (${s.date})` : ""}`), "");
  out.push("---", "", `From BasicsTutor, free lessons explained from first principles: ${url}`, "");
  return out.join("\n");
}

/** llms-full.txt: every public lesson's markdown in one file, grouped by field. */
export function buildLlmsFullTxt(baseUrl: string, lessons: { topic: Topic; principles: Principle[] }[]): string {
  const order = new Map(CANONICAL_ORDER.map((f, i) => [f, i]));
  const sorted = [...lessons].sort((a, b) =>
    (order.get(canonicalCategory(a.topic.category)) ?? 99) - (order.get(canonicalCategory(b.topic.category)) ?? 99) ||
    a.topic.title.localeCompare(b.topic.title));
  const header = `# BasicsTutor: every lesson, full text

> ${lessons.length} free lessons, each explained from first principles. Index: ${baseUrl}/llms.txt. Each lesson's canonical page is linked under its title.`;
  return [header, ...sorted.map((l) => lessonToMarkdown(l.topic, l.principles, baseUrl))].join("\n\n---\n\n");
}

/**
 * Content signals (Cloudflare Content Signals Policy): search = index and
 * link to us; ai-input = use a lesson to answer a question in real time,
 * with a link; ai-train = train AI models. ai-train=yes chosen by Pranav (Dec 17) for reach.
 */
export const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=yes";

export function buildRobotsTxt(baseUrl: string): string {
  return `# Content signals: search = building a search index and showing links and short excerpts;
# ai-input = using content as input to AI answers in real time; ai-train = training or fine-tuning AI models.
User-agent: *
Content-Signal: ${CONTENT_SIGNAL}
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${baseUrl}/sitemap.xml
`;
}

/**
 * Insert a pre-rendered content snapshot into the SPA's empty #root div.
 * See renderContentSnapshot() -- this is what makes the snapshot visible to
 * a crawler's initial HTML fetch instead of only living behind client JS.
 */
export function injectContent(html: string, contentHtml: string): string {
  return html.replace('<div id="root"></div>', `<div id="root">${contentHtml}</div>`);
}

/** Build a urlset sitemap from the given absolute URLs. */
export function buildSitemap(entries: { loc: string; lastmod?: Date | null }[]): string {
  const urls = entries
    .map((e) => {
      const lastmod = e.lastmod ? `\n    <lastmod>${new Date(e.lastmod).toISOString()}</lastmod>` : "";
      return `  <url>\n    <loc>${escapeHtml(e.loc)}</loc>${lastmod}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
}

export { DEFAULT_DESCRIPTION, SITE_NAME };
