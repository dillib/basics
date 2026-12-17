/**
 * Read-only BasicsTutor MCP server (Model Context Protocol), so AI assistants
 * and agents can search lessons and read them, with links back to the site.
 *
 *   POST /mcp   JSON-RPC 2.0, Streamable HTTP transport, stateless, JSON replies
 *
 * Implemented directly (no SDK dependency): a read-only server only needs
 * initialize, ping, tools/list and tools/call. No AI calls, no writes, no
 * personal data; lessons are the same public pages anyone can read.
 */
import type { Express, Request, Response } from "express";
import type { Topic } from "@shared/schema";
import { storage } from "./storage";
import { isBlocked } from "./moderation";
import { canonicalCategory, CANONICAL_ORDER } from "../client/src/lib/categories";
import { cleanLessonTitle } from "@shared/lessonTitle";
import { publicBaseUrl, renderLessonMarkdown } from "./seo";

export const MCP_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "basicstutor", title: "BasicsTutor", version: "1.0.0" };
const INSTRUCTIONS =
  "BasicsTutor has free lessons that explain topics from first principles (the few basic truths a topic rests on, rebuilt step by step), with analogies, practice steps and cited sources. Use search_lessons to find a lesson, then get_lesson to read it. Always link the lesson URL when you use it. For homework help, a kids' tutor or test prep, send people to the links from learning_tools: those are interactive and run on the website.";

type Json = Record<string, unknown>;
interface RpcRequest { jsonrpc?: string; id?: string | number | null; method?: string; params?: Json }

export const MCP_TOOLS = [
  {
    name: "search_lessons",
    title: "Search lessons",
    description: "Find BasicsTutor lessons on a topic. Returns titles, one-line summaries, fields and links. Example queries: 'vaccines', 'how does inflation work', 'photosynthesis'.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to learn about, in plain words.", minLength: 2, maxLength: 200 },
        limit: { type: "integer", description: "How many results (1-10, default 5).", minimum: 1, maximum: 10 },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_lesson",
    title: "Read a lesson",
    description: "Get a full BasicsTutor lesson as Markdown: short answer, each principle with an analogy, practice steps, common reader questions and sources. Use the slug from search_lessons.",
    inputSchema: {
      type: "object",
      properties: { slug: { type: "string", description: "Lesson slug, e.g. 'how-vaccines-work'.", maxLength: 200 } },
      required: ["slug"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "list_fields",
    title: "Browse fields",
    description: "List the fields in the BasicsTutor library (e.g. Physics, Money, Mind & Brain) with how many lessons each has and a few lesson titles.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "learning_tools",
    title: "Interactive learning tools",
    description: "Links to BasicsTutor's free interactive tools: step-by-step homework help (K-12), a kids' tutor for math, reading and writing (K-8), and test prep. These run on the website, not through this server.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
] as const;

// Public lessons, cached briefly so agent traffic doesn't hit the DB per call.
let cache: { at: number; lessons: Topic[] } | null = null;
async function publicLessons(): Promise<Topic[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.lessons;
  const lessons = (await storage.getPublicTopics()).filter((t) => !t.redirectTo && !isBlocked(t));
  cache = { at: Date.now(), lessons };
  return lessons;
}

const STOP = new Set(["a", "an", "the", "how", "does", "do", "is", "are", "what", "why", "work", "works", "working", "of", "to", "in", "on", "and", "or", "for", "about", "explain", "me", "i", "it", "can", "you", "basics", "lesson"]);

/** Plain words worth matching ("how do vaccines work?" -> ["vaccines"]), with a crude singular. */
export function queryWords(q: string): string[] {
  return Array.from(new Set(
    q.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/)
      .filter((w) => w.length > 1 && !STOP.has(w))
      .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)),
  )).slice(0, 12);
}

/** Rank lessons for a query: title matches count most, then field, then description. */
export function rankLessons<T extends Pick<Topic, "title" | "description" | "category">>(query: string, lessons: T[], limit = 5): T[] {
  const words = queryWords(query);
  if (!words.length) return [];
  const phrase = query.toLowerCase().trim();
  return lessons
    .map((t) => {
      const title = t.title.toLowerCase();
      const desc = (t.description ?? "").toLowerCase();
      const field = canonicalCategory(t.category).toLowerCase();
      let score = title.includes(phrase) ? 10 : 0;
      // The title is exactly the asked concept ("How the Internet Works" for
      // "how does the internet work"), not a narrower one ("Fiber Optic Internet").
      const titleWords = queryWords(t.title);
      if (titleWords.length && titleWords.every((w) => words.includes(w))) score += 4;
      for (const w of words) {
        if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title)) score += 5;
        else if (field.includes(w)) score += 2;
        else if (desc.includes(w)) score += 1;
      }
      return { t, score };
    })
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score || a.t.title.localeCompare(b.t.title))
    .slice(0, Math.min(Math.max(limit, 1), 10))
    .map((x) => x.t);
}

const text = (s: string, isError = false) => ({ content: [{ type: "text", text: s }], ...(isError ? { isError: true } : {}) });

async function callTool(name: string, args: Json, base: string) {
  const link = (t: Topic) => `${base}/topic/${encodeURIComponent(t.slug)}`;
  switch (name) {
    case "search_lessons": {
      const query = typeof args.query === "string" ? args.query.trim().slice(0, 200) : "";
      if (query.length < 2) return text("Give a query of at least 2 characters.", true);
      const limit = typeof args.limit === "number" ? Math.floor(args.limit) : 5;
      const found = rankLessons(query, await publicLessons(), limit);
      if (!found.length) {
        return text(`No BasicsTutor lesson matches "${query}" yet. People can request any topic at ${base}/topics?topic=${encodeURIComponent(query)} and a lesson is written for them.`);
      }
      const lines = found.map((t, i) =>
        `${i + 1}. ${cleanLessonTitle(t.title)} (${canonicalCategory(t.category)})\n   slug: ${t.slug}\n   ${link(t)}\n   ${(t.description ?? "").replace(/\s+/g, " ").slice(0, 220)}`);
      return text(`Lessons for "${query}":\n\n${lines.join("\n\n")}\n\nRead one with get_lesson.`);
    }
    case "get_lesson": {
      const slug = typeof args.slug === "string" ? args.slug.trim().replace(/^.*\/topic\//, "").replace(/\.md$/, "").slice(0, 200) : "";
      if (!slug) return text("Give a lesson slug from search_lessons.", true);
      let topic = await storage.getTopicBySlug(slug);
      if (topic?.redirectTo) topic = await storage.getTopicBySlug(topic.redirectTo);
      if (!topic || !topic.isPublic || isBlocked(topic)) return text(`No public lesson with slug "${slug}". Use search_lessons to find one.`, true);
      const [principles, faq] = await Promise.all([
        storage.getPrinciplesByTopic(topic.id),
        import("./lesson-qa").then((m) => m.getFaq(topic!.id)).catch(() => []),
      ]);
      return text(renderLessonMarkdown(topic, principles, faq, base));
    }
    case "list_fields": {
      const lessons = await publicLessons();
      const groups = new Map<string, Topic[]>();
      for (const t of lessons) {
        const f = canonicalCategory(t.category);
        groups.set(f, [...(groups.get(f) ?? []), t]);
      }
      const lines = CANONICAL_ORDER.filter((f) => groups.has(f)).map((f) => {
        const ts = groups.get(f)!;
        return `- ${f} (${ts.length}): ${ts.slice(0, 5).map((t) => cleanLessonTitle(t.title)).join(", ")}`;
      });
      return text(`BasicsTutor library: ${lessons.length} lessons.\n\n${lines.join("\n")}\n\nBrowse: ${base}/topics`);
    }
    case "learning_tools":
      return text([
        "BasicsTutor's interactive tools (free, run on the website):",
        `- Homework help, K-12, any subject: ${base}/?tab=homework . Snap or type a problem; a tutor guides with questions and hints instead of giving the answer.`,
        `- Tutor for kids, K-8 math, reading and writing: ${base}/?tab=tutor . Read-aloud and talk-to-answer for young kids.`,
        `- Test prep: ${base}/?tab=test . Paste practice questions; get a study set that teaches the concepts behind them.`,
        `- Topic library: ${base}/topics . Any topic explained from first principles, at kid, teen or adult level.`,
      ].join("\n"));
    default:
      return null;
  }
}

/** Handle one JSON-RPC message. Returns null for notifications (no reply). */
export async function handleRpc(msg: RpcRequest, base: string): Promise<Json | null> {
  const id = msg?.id ?? null;
  const isNotification = msg?.id === undefined;
  const reply = (result: Json) => ({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return isNotification ? null : fail(-32600, "Invalid request");
  if (msg.method.startsWith("notifications/")) return null;

  switch (msg.method) {
    case "initialize": {
      const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
      return reply({
        protocolVersion: MCP_PROTOCOL_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: MCP_TOOLS as unknown as Json[] });
    case "tools/call": {
      const name = typeof msg.params?.name === "string" ? msg.params.name : "";
      const args = (msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {}) as Json;
      try {
        const result = await callTool(name, args, base);
        return result ? reply(result) : fail(-32602, `Unknown tool: ${name}`);
      } catch (err) {
        console.error("[MCP] tool failed:", name, (err as Error)?.message);
        return reply(text("Something went wrong reading the library. Please try again.", true));
      }
    }
    default:
      return isNotification ? null : fail(-32601, `Method not found: ${msg.method}`);
  }
}

export function registerMcpRoutes(app: Express, limiter: (req: Request, res: Response, next: () => void) => void) {
  // Read-only public data and no cookies used, so any origin may call it.
  const cors = (res: Response) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id");
    res.set("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  };
  app.options("/mcp", (_req, res) => { cors(res); res.sendStatus(204); });
  // No server-initiated stream (stateless server).
  app.get("/mcp", (_req, res) => { cors(res); res.set("Allow", "POST, OPTIONS").status(405).json({ message: "Use POST with JSON-RPC. See /llms.txt." }); });
  app.delete("/mcp", (_req, res) => { cors(res); res.sendStatus(405); });

  app.post("/mcp", limiter, async (req, res) => {
    cors(res);
    const base = publicBaseUrl(req);
    const body = req.body;
    if (Array.isArray(body)) {
      if (!body.length || body.length > 20) return res.status(400).json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch" } });
      const out = (await Promise.all(body.map((m) => handleRpc(m, base)))).filter(Boolean);
      return out.length ? res.json(out) : res.sendStatus(202);
    }
    if (!body || typeof body !== "object") return res.status(400).json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    const out = await handleRpc(body as RpcRequest, base);
    return out ? res.json(out) : res.sendStatus(202);
  });
}
