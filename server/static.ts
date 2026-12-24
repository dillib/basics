import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { storage } from "./storage";
import { isBlocked } from "./moderation";
import { withLessonSummary } from "./lesson-summaries";
import { withLessonSources } from "./lesson-sources";
import { fieldFromSlug } from "../client/src/lib/categories";
import { WORKSHEET_BY_SLUG } from "@shared/worksheets";
import {
  buildTopicMeta, buildPageMeta, injectMeta, injectContent, renderContentSnapshot,
  renderLibrarySnapshot, renderHomeSnapshot, renderAboutSnapshot, renderHelpSnapshot, renderWhySnapshot,
  renderContactSnapshot, renderTestPrepSnapshot, renderTutorSnapshot, renderHomeworkSnapshot, publicBaseUrl, isKnownPath, isNoindexPath, renderLessonMarkdown, pickFeatured,
  buildFieldMeta, renderFieldSnapshot, lessonsByField, LEGACY_REDIRECTS,
  renderProductExtras, buildWorksheetsHubMeta, buildWorksheetMeta, renderWorksheetsHubSnapshot, renderWorksheetSnapshot, renderWorksheetMarkdown,
  type LessonLink,
} from "./seo";

// The library/home snapshots list every public lesson; cache the list briefly
// so crawls don't hit the database on every page view.
let lessonCache: { at: number; lessons: LessonLink[]; featured: LessonLink[]; trending: LessonLink[] } | null = null;
async function publicLessons() {
  if (lessonCache && Date.now() - lessonCache.at < 5 * 60_000) return lessonCache;
  // Featured = the hand-picked sample lessons the React home page shows
  // (FeaturedTopics -> /api/sample-topics), so crawlers and people see the
  // same list. Trending (from the refresh job) only fills in when there are
  // no samples, so a stale trending batch can't headline the crawler page.
  const [all, samples, trending] = await Promise.all([storage.getPublicTopics(), storage.getSampleTopics(), storage.getTrendingTopics()]);
  const link = (t: { title: string; slug: string; category: string | null; description: string | null }): LessonLink =>
    ({ title: t.title, slug: t.slug, category: t.category, description: t.description });
  // Merged lessons only 301 to their target: don't link them.
  const lessons = all.filter((t) => !t.redirectTo).map(link);
  const featured = pickFeatured(samples, trending).map(link);
  // Today's trending batch, as the React /topics page shows it (#trending).
  const trendingLinks = trending.filter((t) => !t.redirectTo).map(link);
  lessonCache = { at: Date.now(), lessons, featured, trending: trendingLinks };
  return lessonCache;
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Serve hashed assets etc., but let the catch-all own index.html so we can
  // inject per-page metadata for crawlers and social unfurlers.
  // Vite's /assets files have a content hash in their name, so they never
  // change: browsers and Cloudflare keep them for a year. That also keeps a
  // cached page (below) working after a deploy removes the old build.
  app.use(express.static(distPath, {
    index: false,
    setHeaders: (res, filePath) => {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      // Worksheet share pictures keep their name when remade, so a day only.
      else if (filePath.includes(`${path.sep}pins${path.sep}`)) res.setHeader("Cache-Control", "public, max-age=86400");
    },
  }));

  const indexHtml = fs.readFileSync(path.resolve(distPath, "index.html"), "utf-8");
  const html = (res: express.Response, status: number, body: string) =>
    res.status(status).set("Content-Type", "text/html").send(body);
  // Public pages are the same for every visitor (sign-in happens in the
  // browser), so Cloudflare may serve them for 2 minutes without asking the
  // server: a traffic spike hits the edge, not the one Starter instance.
  // Browsers always revalidate (max-age=0), so readers see updates quickly.
  const cacheable = (res: express.Response) => res.set("Cache-Control", "public, max-age=0, s-maxage=120");

  // SPA fallback with server-side metadata (and a crawlable content snapshot)
  // for every public page -- so each has its own title/description/canonical
  // and real links, even for crawlers that don't run JavaScript.
  app.use("*", async (req, res) => {
    const pathname = req.originalUrl.split("?")[0].replace(/\/+$/, "") || "/";
    const base = publicBaseUrl(req);
    try {
      if (LEGACY_REDIRECTS[pathname]) return res.redirect(301, LEGACY_REDIRECTS[pathname]);

      // Markdown version of a lesson for AI assistants and agents, at its own
      // URL. Not content negotiation on the lesson URL: Cloudflare ignores
      // Vary, so a cached Markdown reply could be served to browsers.
      const mdMatch = pathname.match(/^\/topic\/([^/]+)\.md$/);
      if (mdMatch) {
        const slug = decodeURIComponent(mdMatch[1]);
        const found = await storage.getTopicBySlug(slug);
        const topic = found && withLessonSources(withLessonSummary(found));
        if (topic?.redirectTo) return res.redirect(301, `/topic/${encodeURIComponent(topic.redirectTo)}.md`);
        if (!topic || !topic.isPublic || isBlocked(topic)) return res.status(404).type("text/plain").send("Lesson not found\n");
        const [principles, faq] = await Promise.all([
          storage.getPrinciplesByTopic(topic.id),
          import("./lesson-qa").then((m) => m.getFaq(topic.id)).catch(() => []),
        ]);
        cacheable(res);
        res.set("Link", `<${base}/topic/${encodeURIComponent(topic.slug)}>; rel="canonical"`);
        return res.status(200).type("text/markdown; charset=utf-8").send(renderLessonMarkdown(topic, principles, faq, base));
      }

      const match = pathname.match(/^\/topic\/([^/]+)$/);
      if (match) {
        const slug = decodeURIComponent(match[1]);
        const found = await storage.getTopicBySlug(slug);
        const topic = found && withLessonSources(withLessonSummary(found));
        if (topic?.redirectTo) {
          return res.redirect(301, `/topic/${encodeURIComponent(topic.redirectTo)}`);
        }
        if (topic && isBlocked(topic)) {
          return html(res, 404, injectMeta(indexHtml, { title: "Lesson under review | BasicsTutor", description: "This lesson is being reviewed.", url: `${base}${pathname}`, robots: "noindex" }));
        }
        if (topic) {
          const [principles, related, faq] = await Promise.all([
            storage.getPrinciplesByTopic(topic.id),
            storage.getRelatedTopics(topic.id, topic.category, 6),
            import("./lesson-qa").then((m) => m.getFaq(topic.id)).catch(() => []),
          ]);
          // Held (unlisted) lessons stay reachable by link but out of search.
          const meta = { ...buildTopicMeta(topic, base, principles, faq), ...(topic.isPublic ? {} : { robots: "noindex" }) };
          if (topic.isPublic) {
            cacheable(res);
            res.set("Link", `<${base}/topic/${encodeURIComponent(topic.slug)}.md>; rel="alternate"; type="text/markdown"`);
          }
          return html(res, 200, injectContent(injectMeta(indexHtml, meta), renderContentSnapshot(topic, principles, related, faq)));
        }
        // /topic/:slug shape but no such topic -- a real 404, not a 200 with
        // an empty shell. Serving 200 here is what Search Console flags as a
        // soft 404: it looks fine to the server, empty to everyone else.
        return html(res, 404, injectMeta(indexHtml, { title: "Lesson not found | BasicsTutor", description: "This lesson doesn't exist.", url: `${base}${pathname}`, robots: "noindex" }));
      }

      // Printable math worksheets (shared/worksheets.ts): hub, pages, Markdown.
      if (pathname === "/worksheets") {
        cacheable(res);
        return html(res, 200, injectContent(injectMeta(indexHtml, buildWorksheetsHubMeta(base)), renderWorksheetsHubSnapshot()));
      }
      const wsMatch = pathname.match(/^\/worksheets\/([^/]+?)(\.md)?$/);
      if (wsMatch) {
        const w = WORKSHEET_BY_SLUG[decodeURIComponent(wsMatch[1])];
        if (!w) {
          if (wsMatch[2]) return res.status(404).type("text/plain").send("Worksheet not found\n");
          return html(res, 404, injectMeta(indexHtml, { title: "Page not found | BasicsTutor", description: "This page doesn't exist.", url: `${base}${pathname}`, robots: "noindex" }));
        }
        cacheable(res);
        if (wsMatch[2]) {
          res.set("Link", `<${base}/worksheets/${w.slug}>; rel="canonical"`);
          return res.status(200).type("text/markdown; charset=utf-8").send(renderWorksheetMarkdown(w, base));
        }
        res.set("Link", `<${base}/worksheets/${w.slug}.md>; rel="alternate"; type="text/markdown"`);
        return html(res, 200, injectContent(injectMeta(indexHtml, buildWorksheetMeta(w, base)), renderWorksheetSnapshot(w)));
      }

      // Field hub: /topics/<field>, every lesson in one canonical field.
      const hubMatch = pathname.match(/^\/topics\/([^/]+)$/);
      if (hubMatch) {
        const field = fieldFromSlug(decodeURIComponent(hubMatch[1]));
        const { lessons } = await publicLessons();
        const inField = field ? lessonsByField(lessons).get(field) ?? [] : [];
        if (!field || inField.length === 0) {
          return html(res, 404, injectMeta(indexHtml, { title: "Page not found | BasicsTutor", description: "This page doesn't exist.", url: `${base}${pathname}`, robots: "noindex" }));
        }
        cacheable(res);
        return html(res, 200, injectContent(injectMeta(indexHtml, buildFieldMeta(field, base, inField)), renderFieldSnapshot(field, inField, lessons)));
      }

      const pageMeta = buildPageMeta(pathname, base);
      if (pageMeta) {
        let body = injectMeta(indexHtml, pageMeta);
        if (pathname === "/topics") body = injectContent(body, renderLibrarySnapshot((await publicLessons()).lessons, (await publicLessons()).trending).replace("\n  </main>", `\n${renderProductExtras("/topics")}\n  </main>`));
        if (pathname === "/") body = injectContent(body, renderHomeSnapshot((await publicLessons()).featured, (await publicLessons()).lessons));
        const staticSnapshot = ({ "/about": renderAboutSnapshot, "/help": renderHelpSnapshot, "/why": renderWhySnapshot, "/contact": renderContactSnapshot, "/test-prep": renderTestPrepSnapshot, "/tutor": renderTutorSnapshot, "/homework": renderHomeworkSnapshot } as Record<string, () => string>)[pathname];
        if (staticSnapshot) {
          const extras = ["/homework", "/tutor", "/test-prep"].includes(pathname) ? renderProductExtras(pathname) : "";
          body = injectContent(body, extras ? staticSnapshot().replace("\n  </main>", `\n${extras}\n  </main>`) : staticSnapshot());
        }
        cacheable(res);
        return html(res, 200, body);
      }

      if (isNoindexPath(pathname)) {
        const title = pathname.startsWith("/test-prep/") ? "Your study set | BasicsTutor" : pathname.startsWith("/tutor/") ? "Tutor | BasicsTutor" : "BasicsTutor";
        return html(res, 200, injectMeta(indexHtml, { title, description: "", url: `${base}${pathname}`, robots: "noindex" }));
      }

      if (!isKnownPath(pathname)) {
        // Unknown URL: the app shows its Not Found page; tell crawlers too.
        return html(res, 404, injectMeta(indexHtml, { title: "Page not found | BasicsTutor", description: "This page doesn't exist.", url: `${base}${pathname}`, robots: "noindex" }));
      }
    } catch (err) {
      // A lookup failure isn't the same as "doesn't exist", so don't 404.
      // But an empty shell with 200 is what Search Console files as a soft
      // 404, so say "try again shortly" instead: 503 + Retry-After makes
      // crawlers come back later. People still get the app, which loads the
      // page itself. Never cached, so the edge can't keep serving the error.
      console.error("[SEO] Meta injection failed:", err);
      res.set("Retry-After", "120").set("Cache-Control", "no-store");
      return html(res, 503, indexHtml);
    }
    html(res, 200, indexHtml);
  });
}
