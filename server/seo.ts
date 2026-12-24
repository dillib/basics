import type { Request } from "express";
import type { Topic, Principle } from "@shared/schema";
import type { FaqItem } from "@shared/lesson-qa";
import { isLevel, LEVEL_LABELS } from "@shared/levels";
import { canonicalCategory, CANONICAL_ORDER, fieldSlug } from "../client/src/lib/categories";
import { lessonTitleTag, cleanLessonTitle, lessonByline } from "@shared/lessonTitle";
import { adviceKind, ADVICE_NOTE } from "@shared/advice";
import { faqCategories } from "../client/src/data/helpFaqs";
import { HOME_FAQ } from "../client/src/data/homeFaq";
import { PRODUCT_AREAS, PRODUCT_FAQ } from "../client/src/data/productFaq";
import { WORKSHEETS, WORKSHEETS_HUB, WORKSHEET_GROUPS, relatedWorksheets, RELATED_WORKSHEETS, type Worksheet } from "@shared/worksheets";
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
    // The answer-first summary, so engines that read structured data get the direct answer too.
    ...(topic.shortAnswer ? { abstract: plain(topic.shortAnswer) } : {}),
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
      { "@type": "ListItem", position: 3, name: canonicalCategory(topic.category), item: `${baseUrl}/topics/${fieldSlug(canonicalCategory(topic.category))}` },
      { "@type": "ListItem", position: 4, name: lessonName, item: url },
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
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");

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
  redirectTo?: string | null;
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
  const crumbs = `<nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted-foreground"><a href="/">Home</a> › <a href="/topics">Topic Library</a> › <a href="/topics/${fieldSlug(field)}">${escapeHtml(field)}</a></nav>`;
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
export const NOINDEX_PATHS = ["/dashboard", "/account", "/admin", "/checkout/success", "/checkout/cancel", "/merch", "/cards"];

/** A student's study set: private (unguessable link), never indexed. */
const STUDY_SET = /^\/test-prep\/[A-Za-z0-9_-]+$/;
/** A lesson's printable reference sheet: the lesson itself is the indexed page. */
const REFERENCE_SHEET = /^\/topic\/[^/]+\/sheet$/;
/** A child's tutoring session: private, never indexed. */
const TUTOR_SESSION = /^\/tutor\/[A-Za-z0-9_-]+$/;

export function isNoindexPath(path: string): boolean {
  return NOINDEX_PATHS.includes(path) || STUDY_SET.test(path) || TUTOR_SESSION.test(path) || REFERENCE_SHEET.test(path);
}

/** Old or guessed URLs with a real page today: 301 so their signals move over. */
export const LEGACY_REDIRECTS: Record<string, string> = {
  "/privacy-policy": "/privacy",
  "/terms-of-service": "/terms",
  "/terms-and-conditions": "/terms",
  "/library": "/topics",
};

/**
 * Where a request on the wrong host should go: the apex (basicstutor.com) and
 * any other non-canonical host serving the site 301 to PUBLIC_URL's host, so
 * Google sees one copy of every page. Only GET/HEAD page requests: /api stays
 * put so sign-in callbacks and webhooks keep their host. Null = no redirect.
 */
export function canonicalHostRedirect(method: string, host: string | undefined, originalUrl: string, publicUrl = process.env.PUBLIC_URL): string | null {
  if (!publicUrl || !host || (method !== "GET" && method !== "HEAD")) return null;
  if (originalUrl === "/api" || originalUrl.startsWith("/api/")) return null;
  let canonical: URL;
  try { canonical = new URL(publicUrl); } catch { return null; }
  const want = canonical.host.toLowerCase();
  const got = host.toLowerCase();
  // Only the apex of the canonical www host (not localhost, onrender.com, previews).
  if (got === want || !want.startsWith("www.") || got !== want.slice(4)) return null;
  return `${canonical.origin}${originalUrl}`;
}

/** Every client route; anything else is a real 404 (not a soft-404 200). */
export function isKnownPath(path: string): boolean {
  return path in PAGE_META || isNoindexPath(path) || /^\/topic\/[^/]+$/.test(path) || path === "/worksheets" || /^\/worksheets\/[^/]+$/.test(path);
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
    ...(path === "/"
      ? { jsonLd: {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "@id": `${baseUrl}/#faq`,
          mainEntity: HOME_FAQ.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        } }
      : {}),
    ...(path === "/topics"
      ? { jsonLd: { "@context": "https://schema.org", "@graph": [
          { "@type": "CollectionPage", name: "Topic Library", url: `${baseUrl}/topics`, isPartOf: { "@id": `${baseUrl}/#website` } },
          faqPageLd(path, baseUrl),
        ] } }
      : {}),
    ...(path !== "/topics" && PRODUCT_FAQ[path]
      ? { jsonLd: { "@context": "https://schema.org", ...faqPageLd(path, baseUrl) } }
      : {}),
  };
}

/** FAQPage markup for a product page, matching the FAQ the page shows. */
function faqPageLd(path: string, baseUrl: string): Record<string, unknown> {
  return {
    "@type": "FAQPage",
    "@id": `${baseUrl}${path}#faq`,
    mainEntity: (PRODUCT_FAQ[path] ?? []).map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

/** Crawlable FAQ + links to the other product areas, appended to a product page snapshot. */
export function renderProductExtras(path: string): string {
  const faq = PRODUCT_FAQ[path] ?? [];
  const faqHtml = faq.length
    ? `    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-3">Questions people ask</h2>
      ${faq.map(({ q, a }) => `<h3 class="font-semibold mt-4 mb-1">${escapeHtml(q)}</h3>\n      <p>${escapeHtml(a)}</p>`).join("\n      ")}
    </section>\n`
    : "";
  const others = PRODUCT_AREAS.filter((p) => p.href !== path)
    .map((p) => `<li><a href="${p.href}"><strong>${escapeHtml(p.name)}</strong></a>: ${escapeHtml(p.blurb)}</li>`)
    .join("");
  return `${faqHtml}    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-3">More ways to learn</h2>
      <ul class="list-disc pl-5 space-y-1">${others}</ul>
    </section>`;
}

// -- Worksheets (/worksheets, /worksheets/<slug>) ----------------------------

const worksheetUrl = (baseUrl: string, w: Worksheet) => `${baseUrl}/worksheets/${w.slug}`;

export function buildWorksheetsHubMeta(baseUrl: string): PageMeta {
  const url = `${baseUrl}/worksheets`;
  return {
    title: WORKSHEETS_HUB.title,
    description: WORKSHEETS_HUB.description,
    url,
    image: `${baseUrl}${DEFAULT_IMAGE}`,
    type: "website",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Free math worksheets",
      url,
      isPartOf: { "@id": `${baseUrl}/#website` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: WORKSHEETS.length,
        itemListElement: WORKSHEETS.map((w, i) => ({ "@type": "ListItem", position: i + 1, url: worksheetUrl(baseUrl, w), name: w.h1 })),
      },
    },
  };
}

export function buildWorksheetMeta(w: Worksheet, baseUrl: string): PageMeta {
  const url = worksheetUrl(baseUrl, w);
  return {
    title: w.title,
    description: w.description,
    url,
    image: `${baseUrl}/pins/og/${w.slug}.jpg`,
    type: "article",
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "LearningResource",
          "@id": `${url}#worksheet`,
          name: w.h1,
          description: w.description,
          url,
          image: `${baseUrl}/pins/${w.slug}.jpg`,
          inLanguage: "en",
          isAccessibleForFree: true,
          learningResourceType: "Worksheet",
          educationalLevel: w.grade,
          about: "Mathematics",
          audience: { "@type": "EducationalAudience", educationalRole: "student" },
          publisher: { "@type": "Organization", name: SITE_NAME, url: `${baseUrl}/` },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
            { "@type": "ListItem", position: 2, name: "Worksheets", item: `${baseUrl}/worksheets` },
            { "@type": "ListItem", position: 3, name: w.h1, item: url },
          ],
        },
      ],
    },
  };
}

export function renderWorksheetsHubSnapshot(): string {
  const item = (w: Worksheet) => `<li><a href="/worksheets/${w.slug}">${escapeHtml(w.h1)}</a> (${escapeHtml(w.grade)}): ${escapeHtml(w.description)}</li>`;
  const sections = WORKSHEET_GROUPS.map((g) => `<section class="mb-8"><h2 class="text-xl font-semibold mb-2">${escapeHtml(g.h2)}</h2><p class="mb-3">${escapeHtml(g.intro)}</p>
    <ul class="list-disc pl-5 space-y-2">${WORKSHEETS.filter((w) => w.group === g.id).map(item).join("")}</ul></section>`).join("\n    ");
  return `<main class="container mx-auto px-6 py-12">
    <nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted-foreground"><a href="/">Home</a> › <span>Worksheets</span></nav>
    <h1 class="text-3xl sm:text-4xl font-bold mb-3">${escapeHtml(WORKSHEETS_HUB.h1)}</h1>
    <p class="text-lg text-muted-foreground mb-8">${escapeHtml(WORKSHEETS_HUB.intro)}</p>
    ${sections}
    <p class="mb-8"><a href="/homework">Get step-by-step help with any problem</a> · <a href="/topics/math-and-statistics">Math lessons</a></p>
  </main>`;
}

export function renderWorksheetSnapshot(w: Worksheet): string {
  const steps = w.steps.map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  const work = w.example.work.map((x) => `<li>${escapeHtml(x)}</li>`).join("");
  let n = 1;
  const problems = w.parts.map((s) => {
    const start = n;
    n += s.problems.length;
    return `<h3 class="font-semibold mt-4 mb-2">${escapeHtml(s.title)}</h3><ol start="${start}" class="list-decimal pl-5 space-y-2">${s.problems.map((p) => `<li>${escapeHtml(p.q)}</li>`).join("")}</ol>`;
  }).join("");
  const answers = w.problems.map((p) => `<li>${escapeHtml(p.a)}</li>`).join("");
  const lessons = w.lessons.map((l) => `<a href="/topic/${encodeURIComponent(l.slug)}">${escapeHtml(l.title)}</a>`);
  const others = relatedWorksheets(w).slice(0, RELATED_WORKSHEETS).map((o) => `<li><a href="/worksheets/${o.slug}">${escapeHtml(o.h1)}</a></li>`).join("");
  return `<main class="container mx-auto px-6 py-12">
    <nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted-foreground"><a href="/">Home</a> › <a href="/worksheets">Worksheets</a> › <span>${escapeHtml(w.h1)}</span></nav>
    <h1 class="text-3xl sm:text-4xl font-bold mb-3">${escapeHtml(w.h1)}</h1>
    <p class="text-sm text-muted-foreground mb-4">${escapeHtml(w.grade)} · ${w.problems.length} problems · answer key included · free to print, save as PDF or play online</p>
    <section class="mb-6"><h2 class="text-lg font-semibold mb-1">The short answer</h2><p>${escapeHtml(w.shortAnswer)}</p></section>
    <section class="mb-6"><h2 class="text-lg font-semibold mb-1">How to do it</h2><ol class="list-decimal pl-5">${steps}</ol></section>
    <section class="mb-8"><h2 class="text-lg font-semibold mb-1">Worked example</h2><p>${escapeHtml(w.example.q)}</p><ul class="list-disc pl-5">${work}</ul><p><strong>Answer: ${escapeHtml(w.example.a)}</strong></p></section>
    <section class="mb-8"><h2 class="text-xl font-semibold mb-3">Problems</h2>${problems}</section>
    <section class="mb-8"><h2 class="text-xl font-semibold mb-3">Answer key</h2><ol class="list-decimal pl-5 space-y-1">${answers}</ol></section>
    <p class="mb-6">Stuck on one? <a href="/homework">Homework help</a> walks you through it step by step.${lessons.length ? ` Learn the idea behind it: ${lessons.join(", ")}.` : ""} More in <a href="/topics/math-and-statistics">math lessons</a>.</p>
    <section class="mb-8"><h2 class="text-xl font-semibold mb-3">More worksheets</h2><ul class="list-disc pl-5 space-y-1">${others}</ul></section>
  </main>`;
}

/** A worksheet as Markdown (/worksheets/<slug>.md) for AI assistants and agents. */
export function renderWorksheetMarkdown(w: Worksheet, baseUrl: string): string {
  const url = worksheetUrl(baseUrl, w);
  return [
    `# ${w.h1}`,
    "",
    `> ${w.shortAnswer}`,
    "",
    `*${w.grade} · ${w.problems.length} problems with answers · Source: [${url}](${url}) · From BasicsTutor, free and printable.*`,
    "",
    "## How to do it",
    "",
    ...w.steps.map((x, i) => `${i + 1}. ${x}`),
    "",
    "## Worked example",
    "",
    w.example.q,
    "",
    ...w.example.work.map((x) => `- ${x}`),
    "",
    `**Answer: ${w.example.a}**`,
    "",
    "## Problems",
    "",
    ...w.parts.flatMap((s) => [`### ${s.title}`, "", ...s.problems.map((p) => `${w.problems.indexOf(p) + 1}. ${p.q}`), ""]),
    "## Answer key",
    "",
    ...w.problems.map((p, i) => `${i + 1}. ${p.a}`),
    "",
  ].join("\n");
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

/**
 * Crawlable Topic Library: this week's trending lessons (the section the React
 * page shows at /topics#trending), then every public lesson, linked, grouped
 * by field.
 */
export function renderLibrarySnapshot(lessons: LessonLink[], trending: LessonLink[] = []): string {
  const trendingSection = trending.length
    ? `    <section id="trending" class="mb-8">
      <h2 class="text-xl font-semibold mb-2">Trending this week</h2>
      <p class="mb-2">What the world is searching for, explained.</p>
      <ul class="list-disc pl-5 space-y-1">${trending.map((t) => `<li>${lessonAnchor(t)}</li>`).join("")}</ul>
    </section>\n`
    : "";
  const groups = byField(lessons)
    .map(([field, ts]) => `    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-2"><a href="/topics/${fieldSlug(field)}">${escapeHtml(field)}</a></h2>
      <ul class="list-disc pl-5 space-y-1">${ts.map((t) => `<li>${lessonAnchor(t)}</li>`).join("")}</ul>
    </section>`)
    .join("\n");
  return `<main class="container mx-auto px-6 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold mb-3">Topic Library</h1>
    <p class="text-lg text-muted-foreground mb-8">${lessons.length} lessons, each explained from first principles.</p>
${trendingSection}${groups}
  </main>`;
}

// -- Field hub pages (/topics/<field>) ---------------------------------------
// One page per canonical field, listing every lesson in it. They give each
// lesson a second link in besides /topics, and give search engines a page per
// subject to rank and crawl from.

/** A hub with fewer lessons than this is too thin to index (noindex, not in the sitemap). */
export const MIN_HUB_LESSONS = 3;

/** Answer-first intro for each field's hub page. */
export const FIELD_INTRO: Record<string, string> = {
  "Mind & Brain": "How thinking, memory, emotion and behavior work, explained from the brain up: what is really going on when you learn, focus, decide or feel.",
  "Biology & Health": "How living things work, from cells and genes to the human body, nutrition and medicine, each explained from the basic processes up.",
  "Physics": "How the physical world works: energy, forces, motion, light and matter, built up from a few basic laws so the formulas make sense.",
  "Chemistry": "How atoms and molecules combine, react and store energy, explained from the basic rules of matter, with everyday examples.",
  "Earth & Environment": "How the planet works: climate, weather, rocks, oceans and ecosystems, and how people change them, from first principles.",
  "Math & Statistics": "Math explained from the ground up: numbers, factors, fractions, algebra, probability and statistics, with the reason behind every rule.",
  "Business & Economics": "How money, markets and companies work: pricing, trade, investing, marketing and strategy, explained from the basic incentives up.",
  "Technology": "How the technology around you works, from batteries and engines to computers, the internet and AI, explained from the basic science up.",
  "Philosophy & Thinking": "Clear thinking explained: logic, reasoning, systems thinking, ethics and the big questions, broken into ideas you can actually use.",
  "Personal Development": "How habits, focus, motivation and learning work, explained from first principles so you can change them on purpose.",
  "Society & Politics": "How societies run: governments, laws, elections, history, cities and culture, explained from the basic problems they solve.",
  "Science": "Big ideas in science explained simply, from how we know what we know to the questions science is still working on.",
  "Other": "More lessons explained from first principles: each topic broken into the few truths it rests on, then rebuilt until it clicks.",
};

/** Meta + CollectionPage/BreadcrumbList markup for a field hub. */
export function buildFieldMeta(field: string, baseUrl: string, lessons: LessonLink[]): PageMeta {
  const url = `${baseUrl}/topics/${fieldSlug(field)}`;
  const intro = FIELD_INTRO[field] ?? FIELD_INTRO.Other;
  const fullTitle = `${field} Lessons, Explained Simply | BasicsTutor`;
  const title = fullTitle.length <= 60 ? fullTitle : `${field} Lessons | BasicsTutor`;
  return {
    title,
    description: clampDescription(`${lessons.length} free ${field.toLowerCase()} lessons. ${intro}`),
    url,
    image: `${baseUrl}${DEFAULT_IMAGE}`,
    type: "website",
    ...(lessons.length < MIN_HUB_LESSONS ? { robots: "noindex" } : {}),
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          name: `${field} lessons`,
          description: intro,
          url,
          isPartOf: { "@id": `${baseUrl}/#website` },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: lessons.length,
            itemListElement: lessons.map((t, i) => ({ "@type": "ListItem", position: i + 1, url: `${baseUrl}/topic/${t.slug}`, name: cleanLessonTitle(t.title) })),
          },
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${baseUrl}/` },
            { "@type": "ListItem", position: 2, name: "Topic Library", item: `${baseUrl}/topics` },
            { "@type": "ListItem", position: 3, name: field, item: url },
          ],
        },
      ],
    },
  };
}

/** Lessons grouped per field, for hubs and the sitemap. */
export function lessonsByField(lessons: LessonLink[]): Map<string, LessonLink[]> {
  return new Map(byField(lessons));
}

/** Paths of the field hubs worth indexing (sitemap + IndexNow). Pass lessons without redirects. */
export function indexableHubPaths(lessons: LessonLink[]): string[] {
  return Array.from(byField(lessons))
    .filter(([, ts]) => ts.length >= MIN_HUB_LESSONS)
    .map(([field]) => `/topics/${fieldSlug(field)}`);
}

/** Crawlable field hub: intro, every lesson in the field, links to the other fields. */
export function renderFieldSnapshot(field: string, lessons: LessonLink[], all: LessonLink[]): string {
  const intro = FIELD_INTRO[field] ?? FIELD_INTRO.Other;
  const others = byField(all)
    .filter(([f, ts]) => f !== field && ts.length >= MIN_HUB_LESSONS)
    .map(([f, ts]) => `<li><a href="/topics/${fieldSlug(f)}">${escapeHtml(f)}</a> (${ts.length})</li>`)
    .join("");
  const items = lessons
    .map((t) => `<li>${lessonAnchor(t)}${t.description ? ` <span class="text-muted-foreground">${escapeHtml(plain(t.description))}</span>` : ""}</li>`)
    .join("");
  return `<main class="container mx-auto px-6 py-12">
    <nav aria-label="Breadcrumb" class="mb-4 text-sm text-muted-foreground"><a href="/">Home</a> › <a href="/topics">Topic Library</a> › <span>${escapeHtml(field)}</span></nav>
    <h1 class="text-3xl sm:text-4xl font-bold mb-3">${escapeHtml(field)} lessons</h1>
    <p class="text-lg text-muted-foreground mb-8">${escapeHtml(intro)}</p>
    <section class="mb-10">
      <h2 class="text-xl font-semibold mb-3">All ${lessons.length} ${escapeHtml(field.toLowerCase())} lessons</h2>
      <ul class="list-disc pl-5 space-y-2">${items}</ul>
    </section>
    ${others ? `<section class="mb-10">
      <h2 class="text-xl font-semibold mb-3">Other fields</h2>
      <ul class="list-disc pl-5 space-y-1">${others}</ul>
    </section>` : ""}
    <p><a href="/topics">Browse all lessons</a></p>
  </main>`;
}

/** Crawlable home page: what BasicsTutor is, its tools, FAQ, and links into the library. */
export function renderHomeSnapshot(featured: LessonLink[], all: LessonLink[] = featured): string {
  const fields = byField(all).map(([f, ts]) => `<li>${escapeHtml(f)} (${ts.length} lessons): ${ts.slice(0, 4).map(lessonAnchor).join(", ")}</li>`).join("");
  const faq = HOME_FAQ.map(({ q, a }) => `<h3 class="font-semibold">${escapeHtml(q)}</h3><p class="mb-3">${escapeHtml(a)}</p>`).join("\n");
  // Visually hidden: the real home page (hero) looks nothing like this list, so
  // showing it for the moment before the app loads read as a broken page.
  // Crawlers and screen readers still get it.
  return `<main class="sr-only">
  <div class="container mx-auto px-6 py-12">
    <h1 class="text-4xl font-bold mb-4">Understand anything, explained from first principles</h1>
    <p class="text-lg text-muted-foreground mb-8">Type any topic and BasicsTutor breaks it down to the few truths it rests on, then rebuilds it step by step until it clicks, with quizzes and printable reference sheets. Free while it's early.</p>
    <nav class="mb-8"><a href="/topics">Browse the Topic Library</a> · <a href="/topics#trending">Trending this week</a> · <a href="/why">The Method</a> · <a href="/help">Help</a></nav>
    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-3">Four ways to learn, all free</h2>
      <ul class="list-disc pl-5 space-y-2">
        <li><a href="/topics"><strong>Learn a topic</strong></a>: any subject, from how vaccines work to how money works, broken down to its basic truths at a kid, teen or adult level, with a quiz and a printable reference sheet.</li>
        <li><a href="/homework"><strong>Homework help</strong></a>: snap a photo or type a question, kindergarten to grade 12. A tutor guides the student through each problem with questions and hints instead of handing over the answer.</li>
        <li><a href="/test-prep"><strong>Prep for a test</strong></a>: paste practice questions and get a study set that teaches the concepts behind them, with hints and answers after each try.</li>
        <li><a href="/tutor"><strong>Tutor for kids</strong></a>: a patient one-on-one tutor for math, reading and writing, kindergarten to grade 8, with read-aloud and talk-to-answer for kids who can't type yet.</li>
      </ul>
    </section>
    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-3">How it works</h2>
      <p>First-principles learning means finding the few facts a topic rests on and rebuilding it from there, so it makes sense instead of being memorized. Our most-read lessons list checkable sources, such as free textbooks and government science agencies, and every lesson is checked by a separate fact-checking step and corrected when readers flag a problem. <a href="/why">Read about the method</a>.</p>
    </section>
    <section class="mb-8">
      <h2 class="text-xl font-semibold mb-3">Popular lessons</h2>
      <ul class="list-disc pl-5 space-y-1">${featured.map((t) => `<li>${lessonAnchor(t)}</li>`).join("")}</ul>
    </section>
    ${fields ? `<section class="mb-8">
      <h2 class="text-xl font-semibold mb-3">Browse by field</h2>
      <ul class="list-disc pl-5 space-y-1">${fields}</ul>
    </section>` : ""}
    <section>
      <h2 class="text-xl font-semibold mb-3">Questions people ask</h2>
${faq}
    </section>
  </div>
  </main>`;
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

/** One-line field for Markdown output (headings, list items): collapse line breaks. */
function mdLine(value: string): string {
  return value.replace(/\r?\n+/g, " ").trim();
}

/**
 * A lesson as clean Markdown (/topic/:slug.md):
 * what AI assistants and agents read most reliably. Same content as the
 * page: short answer, principles, practice, reader Q&A, sources.
 */
export function renderLessonMarkdown(topic: Topic, principles: Principle[], faq: FaqItem[], baseUrl: string): string {
  const url = `${baseUrl}/topic/${encodeURIComponent(topic.slug)}`;
  const out: string[] = [`# ${mdLine(cleanLessonTitle(topic.title))}`, ""];
  const short = (topic as { shortAnswer?: string | null }).shortAnswer;
  if (short) out.push(`> ${mdLine(short)}`, "");
  if (topic.description) out.push(mdLine(topic.description), "");
  out.push(`*${lessonByline(topic)} · Source: [${url}](${url}) · From BasicsTutor, free lessons from first principles.*`, "");
  principles.forEach((p, i) => {
    out.push(`## ${i + 1}. ${mdLine(p.title)}`, "", p.explanation.trim(), "");
    if (p.analogy) out.push(`**Analogy:** ${mdLine(p.analogy)}`, "");
    if (p.keyTakeaways?.length) out.push(...p.keyTakeaways.map((t) => `- ${mdLine(t)}`), "");
  });
  const steps = practicalSteps(topic);
  if (steps.length) out.push("## Put it into practice", "", ...steps.map((s) => `- ${mdLine(s)}`), "");
  if (faq.length) {
    out.push("## Students also asked", "");
    for (const f of faq) out.push(`### ${mdLine(f.q)}`, "", f.a.trim(), "");
  }
  const sources = topicSources(topic);
  if (sources.length) out.push("## Sources", "", ...sources.map((s, i) => `${i + 1}. [${mdLine(s.title)}](${s.url})${s.date ? ` (${s.date})` : ""}`), "");
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

/** llms-full.txt: every public lesson in full, one Markdown document. */
export function buildLlmsFullTxt(baseUrl: string, lessons: { topic: Topic; principles: Principle[] }[]): string {
  const head = `# BasicsTutor: all lessons in full

> Free lessons that explain topics from first principles. ${lessons.length} lessons follow, each with its page link. Individual lessons are also available as Markdown at /topic/<slug>.md. Index: ${baseUrl}/llms.txt
`;
  const body = lessons.map(({ topic, principles }) => renderLessonMarkdown(topic, principles, [], baseUrl).replace(/^# /, "## ").replace(/^(#{2,5}) /gm, (m, h, off) => (off === 0 ? m : `#${h} `)));
  return [head, ...body].join("\n---\n\n");
}

/** Public sample lessons first (what the home page shows); trending only if there are none. Max 12. */
export function pickFeatured<T extends { isPublic: boolean | null }>(samples: T[], trending: T[]): T[] {
  const picks = samples.filter((t) => t.isPublic);
  return (picks.length ? picks : trending).slice(0, 12);
}

/** robots.txt, with a Content-Signal line (contentsignals.org) saying how AI may use the content. */
export function buildRobotsTxt(baseUrl: string): string {
  return [
    "# Content signals: search=yes (index and link to us), ai-input=yes (AI assistants may",
    "# quote lessons in answers, with a link), ai-train=yes (lessons may be used to train models).",
    "User-agent: *",
    "Content-Signal: search=yes, ai-input=yes, ai-train=yes",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /api/",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
    "",
  ].join("\n");
}

/** llms.txt: a plain map of the site for AI assistants (llmstxt.org). */
export function buildLlmsTxt(baseUrl: string, lessons: LessonLink[]): string {
  // Lessons that 301 elsewhere would send AI crawlers through a redirect to a
  // page already listed under its own title.
  const sections = byField(lessons.filter((t) => !t.redirectTo))
    .map(([field, ts]) => `## ${field}\n\n${ts.map((t) => `- [${t.title}](${baseUrl}/topic/${t.slug})${t.description ? `: ${clampDescription(plain(t.description), 140)}` : ""}`).join("\n")}`)
    .join("\n\n");
  return `# BasicsTutor

> Free lessons that explain any topic from first principles: the few fundamental truths it rests on, rebuilt step by step, with real-world analogies and practice steps. The most-read lessons, and lessons researched on the web, list their sources. Levels for kids, teens and adults.

- [Topic Library](${baseUrl}/topics): every lesson, grouped by field
- [The Method](${baseUrl}/why): how BasicsTutor teaches
- [Homework help](${baseUrl}/homework): step-by-step help with homework, K-12, from a photo or typed question; guides with hints instead of giving answers
- [Tutor for kids](${baseUrl}/tutor): free one-on-one math, reading and writing help, K-8, that guides with questions instead of giving answers
- [Test prep](${baseUrl}/test-prep): paste practice questions and learn the ideas they test, with hints and answers after each try
- [Math worksheets](${baseUrl}/worksheets): free worksheets for kindergarten to grade 8 with answer keys, to print or play online (also as Markdown: add \`.md\`)
- [All lessons in full](${baseUrl}/llms-full.txt): every lesson as one Markdown file

Every lesson is also available as Markdown: add \`.md\` to its URL (for example ${baseUrl}/topic/how-memory-works.md).

${sections}

## Math worksheets

${WORKSHEET_GROUPS.map((g) => `### ${g.h2}\n\n${WORKSHEETS.filter((w) => w.group === g.id).map((w) => `- [${w.h1}](${baseUrl}/worksheets/${w.slug}): ${w.description}`).join("\n")}`).join("\n\n")}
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
