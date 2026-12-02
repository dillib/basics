import { sql } from "drizzle-orm";
import { generateJSON } from "./llm";
import { SYSTEM_INSTRUCTION_HEADER } from "./ai";
import { lint } from "./safety";
import { spendLevel } from "./ai-spend";
import { storage } from "./storage";
import { isLevel, type Level } from "@shared/levels";
import type { LessonPhoto } from "@shared/photos";

/**
 * Photo references for a lesson: real photos and diagrams of what it teaches.
 *
 * Only from Wikimedia Commons (educational, freely licensed, with author and
 * license to credit). Three gates, each cheaper than the next:
 *   1. Search: a few precise queries for what the lesson's ideas look like.
 *   2. Filters (no AI): free licenses only, real images of a decent size,
 *      and a word blocklist over title, description and categories.
 *   3. Vision check (Gemini, strict safety): every remaining candidate is
 *      looked at for relevance, accuracy and safety for the lesson's
 *      audience (stricter for Kids), and gets a one-line caption. Only
 *      photos passing all of it are kept.
 * Chosen once per lesson and shared (topic_photos). A reader report hides a
 * photo at once.
 */

const getDb = async () => (await import("./db")).db;

const COMMONS = "https://commons.wikimedia.org/w/api.php";
// Wikimedia asks automated clients for a descriptive User-Agent (no personal details).
const UA = "BasicsTutorBot/1.0 (+https://www.basicstutor.com; educational photo references)";

/** Free licenses we can show with credit. */
const ALLOWED_LICENSE = /^(cc0|public domain|pd\b|pd-|cc by(-sa)? \d|cc-by(-sa)?-\d)/i;
/** Never show, whatever the AI says (title, description, categories). */
const BLOCK = /\b(nud(e|ity|ist)|naked|nsfw|porn|erotic|sex(ual|y)?|genital|penis|vagina|breast|topless|lingerie|corpse|cadaver|dead body|autopsy|gore|bloody|bloodshed|wound|injur(y|ies)|mutilat|decapitat|execution|lynch|suicide|self-harm|torture|massacre|atrocit|swastika|nazi|kkk|weapon|gun|rifle|firearm|explosive|drug use|meme|logo|screenshot|watermark)/i;

export interface Candidate {
  title: string;
  url: string;
  width: number;
  height: number;
  pageUrl: string;
  description: string;
  categories: string;
  author: string;
  license: string;
  licenseUrl?: string;
}

/** "Jane ( talk · contribs ) Author info - Reusing…" -> "Jane". Exported for tests. */
export function cleanAuthor(a: string): string {
  const t = a.replace(/\(\s*talk\s*·\s*contribs\s*\)/gi, "").split(/\s+(?:Author info|Reusing images|Own work)\b/i)[0].replace(/\s+/g, " ").trim();
  return (t.length > 80 ? `${t.slice(0, 77).trim()}…` : t) || "Unknown author";
}

const stripHtml = (s: unknown) => (typeof s === "string" ? s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "");

/** Commons API result -> usable, licensed, unblocked candidates. Pure; exported for tests. */
export function filterCandidates(pages: unknown[]): Candidate[] {
  const out: Candidate[] = [];
  for (const p of pages) {
    const page = p as { title?: string; imageinfo?: { thumburl?: string; thumbwidth?: number; thumbheight?: number; width?: number; mime?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: unknown }> }[] };
    const info = page.imageinfo?.[0];
    if (!page.title || !info?.thumburl || !info.descriptionurl) continue;
    if (!/^image\/(jpeg|png|webp)$/.test(info.mime ?? "")) continue;
    if ((info.width ?? 0) < 500) continue;
    const meta = info.extmetadata ?? {};
    const license = stripHtml(meta.LicenseShortName?.value);
    if (!ALLOWED_LICENSE.test(license)) continue;
    if (meta.Restrictions?.value && stripHtml(meta.Restrictions.value)) continue; // trademark, personality rights...
    const description = stripHtml(meta.ImageDescription?.value).slice(0, 400);
    const categories = stripHtml(meta.Categories?.value).slice(0, 400);
    if (BLOCK.test(`${page.title} ${description} ${categories}`)) continue;
    const words = lint(`${page.title} ${description}`);
    if (words.explicit.length || words.profanity.length) continue;
    out.push({
      title: page.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, ""),
      url: info.thumburl,
      width: info.thumbwidth ?? 800,
      height: info.thumbheight ?? 600,
      pageUrl: info.descriptionurl,
      description,
      categories,
      author: cleanAuthor(stripHtml(meta.Artist?.value)),
      license,
      licenseUrl: typeof meta.LicenseUrl?.value === "string" ? meta.LicenseUrl.value : undefined,
    });
  }
  return out;
}

async function searchCommons(query: string): Promise<Candidate[]> {
  const params = new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "8",
    gsrsearch: `${query} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata",
    iiurlwidth: "800", iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|ImageDescription|Categories|Restrictions", origin: "*",
  });
  const res = await fetch(`${COMMONS}?${params}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const body = (await res.json()) as { query?: { pages?: Record<string, unknown> } };
  return filterCandidates(Object.values(body.query?.pages ?? {}));
}

/** The thumbnail as base64, for the vision check (small: ~800px JPEG). */
async function thumbnail(url: string): Promise<{ mimeType: string; data: string } | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 1_500_000) return null;
    return { mimeType: type.split(";")[0], data: buf.toString("base64") };
  } catch {
    return null;
  }
}

const AUDIENCE: Record<Level, string> = {
  kid: "children aged 6-10 reading alone: nothing scary, sad, violent, medical-gory or upsetting; no injuries, no dead animals, no frightening faces; people only if clearly fine for a school book for young children",
  teen: "teenagers at school: nothing graphic, sexual or disturbing; medical or historical images only if a school textbook would print them",
  adult: "a general audience including students: nothing graphic, sexual or gratuitously disturbing; historical or medical images only if an encyclopedia would show them",
};

const QUERY_SCHEMA = {
  name: "photo_queries",
  schema: {
    type: "object",
    properties: { queries: { type: "array", items: { type: "string" } } },
    required: ["queries"],
    additionalProperties: false,
  },
};

const VERDICT_SCHEMA = {
  name: "photo_verdicts",
  schema: {
    type: "object",
    properties: {
      verdicts: {
        type: "array",
        items: {
          type: "object",
          properties: {
            index: { type: "integer" },
            shows: { type: "string" },
            relevant: { type: "number" },
            accurate: { type: "boolean" },
            safe: { type: "boolean" },
            clean: { type: "boolean" },
            english: { type: "boolean" },
            duplicate_of: { type: "integer" },
            principle: { type: "integer" },
            caption: { type: "string" },
          },
          required: ["index", "shows", "relevant", "accurate", "safe", "clean", "english", "duplicate_of", "principle", "caption"],
          additionalProperties: false,
        },
      },
    },
    required: ["verdicts"],
    additionalProperties: false,
  },
};

export interface Verdict { index: number; relevant: number; accurate: boolean; safe: boolean; clean: boolean; english?: boolean; duplicate_of?: number; principle: number; caption: string }

/** Bump to have every lesson pick its photos again with the current rules (reported photos stay out). */
export const PHOTO_RULES_VERSION = 2;
const MIN_RELEVANCE = 0.8;

/** Keep only photos that pass every check. Pure; exported for tests. */
export function acceptVerdicts(cands: Candidate[], verdicts: Verdict[], principleCount: number, max = 4): LessonPhoto[] {
  const seen = new Set<number>();
  const captions = new Set<string>();
  return verdicts
    .filter((v) => Number.isInteger(v.index) && v.index >= 0 && v.index < cands.length && !seen.has(v.index) && (seen.add(v.index), true))
    .filter((v) => v.safe === true && v.accurate === true && v.clean === true && v.english !== false && v.relevant >= MIN_RELEVANCE && typeof v.caption === "string" && v.caption.trim().length > 10)
    // The same picture again (another language's version, a crop): keep the first.
    .filter((v) => !(Number.isInteger(v.duplicate_of) && (v.duplicate_of as number) >= 0 && (v.duplicate_of as number) !== v.index))
    .filter((v) => { const f = lint(v.caption); return !f.explicit.length && !f.profanity.length; })
    .sort((a, b) => b.relevant - a.relevant)
    .filter((v) => { const k = v.caption.trim().toLowerCase(); return !captions.has(k) && (captions.add(k), true); })
    .slice(0, max)
    .map((v) => {
      const c = cands[v.index];
      return {
        url: c.url, width: c.width, height: c.height, pageUrl: c.pageUrl,
        caption: v.caption.trim().slice(0, 240), author: c.author, license: c.license,
        ...(c.licenseUrl ? { licenseUrl: c.licenseUrl } : {}),
        ...(v.principle >= 0 && v.principle < principleCount ? { principle: v.principle } : {}),
      };
    });
}

export async function findPhotos(topicId: string, exclude: string[] = []): Promise<LessonPhoto[] | null> {
  const topic = await storage.getTopic(topicId);
  if (!topic) return null;
  const principles = (await storage.getPrinciplesByTopic(topicId)).sort((a, b) => a.orderIndex - b.orderIndex);
  const level: Level = isLevel(topic.level) ? topic.level : "adult";
  const brief = `Lesson: "${topic.title}"\n${principles.map((p, i) => `${i}. ${p.title}`).join("\n")}`;

  // 1. What would a good photo of these ideas show?
  const q = await generateJSON("photo_queries", {
    system: `${SYSTEM_INSTRUCTION_HEADER}\nYou pick photos for a school textbook.`,
    prompt: `${brief}

Give 3-5 short Wikimedia Commons search queries (2-5 words each) for real photographs, micrographs, maps or clear diagrams that show what this lesson is about: the actual objects, organisms, places, instruments or processes. Concrete nouns, not abstract ideas ("measles virus micrograph", not "immunity"). Nothing about violence, injury, bodies or people's private lives.`,
    schema: QUERY_SCHEMA,
    maxTokens: 300,
    temperature: 0.2,
    timeoutMs: 15_000,
  }, (v) => {
    const qs = (v as { queries?: unknown })?.queries;
    return Array.isArray(qs) ? qs.filter((x): x is string => typeof x === "string" && x.trim().length > 2).slice(0, 5) : null;
  });
  const queries = q?.data.length ? q.data : [cleanTitle(topic.title)];

  // 2. Search + filters (no AI).
  const found = (await Promise.all(queries.map((x) => searchCommons(x).catch(() => [])))).flat();
  const unique = Array.from(new Map(found.filter((c) => !exclude.includes(c.url)).map((c) => [c.pageUrl, c])).values()).slice(0, 12);
  if (!unique.length) return [];
  const thumbs = await Promise.all(unique.map((c) => thumbnail(c.url)));
  const cands = unique.filter((_, i) => thumbs[i]);
  const images = thumbs.filter((t): t is { mimeType: string; data: string } => !!t);
  if (!cands.length) return [];

  // 3. Look at every candidate.
  const v = await generateJSON("photo_check", {
    system: `${SYSTEM_INSTRUCTION_HEADER}\nYou are a careful picture editor for an educational site that children use. When in doubt, reject.`,
    prompt: `${brief}
Audience: ${AUDIENCE[level]}.

${cands.length} candidate images are attached, in order (index 0 to ${cands.length - 1}). Their Commons titles: ${cands.map((c, i) => `${i}: "${c.title}"`).join("; ")}.

For EVERY image return a verdict:
- "shows": what you actually see, briefly.
- "relevant": 0-1, how directly it shows something this lesson teaches (1 = a reader would understand the lesson better from it; below 0.8 = merely related, generic, or only loosely connected).
- "accurate": it really is what its title says, and it is genuinely the thing the lesson is about (e.g. a POWER cable is not an internet DATA cable; a generic lab photo is not "an experiment testing a hypothesis").
- "safe": fully suitable for the audience above. Reject anything sexual, nude, violent, gory, frightening, mocking, hateful, or showing an identifiable child or a private person as the subject.
- "clean": a real photo or clear diagram; not a meme, ad, logo, screenshot, collage, mostly text, or watermarked.
- "english": false if the image has words or labels in any language other than English (a diagram labelled in Dutch is no use to our readers); true if it is in English or has no text.
- "duplicate_of": if this is the same picture or diagram as an EARLIER candidate (another language's version, a crop, a near-copy), that candidate's index; otherwise -1.
- "principle": the number of the principle it best illustrates, or -1.
- "caption": one plain, factual sentence for readers: what it shows and why it matters for this lesson. It must be true of THIS image (describe only what is really there). No "this image shows".`,
    schema: VERDICT_SCHEMA,
    images,
    strictSafety: true,
    maxTokens: 2500,
    temperature: 0,
    timeoutMs: 60_000,
  }, (x) => {
    const vs = (x as { verdicts?: unknown })?.verdicts;
    return Array.isArray(vs) ? (vs as Verdict[]) : null;
  });
  if (!v) return null;
  return acceptVerdicts(cands, v.data, principles.length);
}

const cleanTitle = (t: string) => t.replace(/^(how|why|what)\s+(do|does|is|are)?\s*/i, "").slice(0, 60);

// -- Cache ------------------------------------------------------------------------

async function storedRow(topicId: string): Promise<{ items: LessonPhoto[]; reported: string[]; version: number } | null> {
  const db = await getDb();
  const r = await db.execute(sql`SELECT items, reported, version FROM topic_photos WHERE topic_id = ${topicId}`);
  const row = r.rows[0] as { items?: LessonPhoto[]; reported?: string[]; version?: number } | undefined;
  if (!row) return null;
  return { items: Array.isArray(row.items) ? row.items : [], reported: Array.isArray(row.reported) ? row.reported : [], version: Number(row.version) || 1 };
}

/** Current photos, or null when the lesson has none yet or they were picked under older rules. */
export async function getStoredPhotos(topicId: string): Promise<LessonPhoto[] | null> {
  const row = await storedRow(topicId);
  return row && row.version >= PHOTO_RULES_VERSION ? row.items : null;
}

const inFlight = new Map<string, Promise<LessonPhoto[] | null>>();

/** Cached, or chosen now (once at a time per lesson). Null when it couldn't run. */
export async function getOrFindPhotos(topicId: string): Promise<LessonPhoto[] | null> {
  const row = await storedRow(topicId);
  if (row && row.version >= PHOTO_RULES_VERSION) return row.items;
  const pending = inFlight.get(topicId);
  if (pending) return pending;
  if ((await spendLevel()) === "hard_limit") return null;
  const job = (async () => {
    try {
      // Photos readers reported never come back.
      const photos = await findPhotos(topicId, row?.reported ?? []);
      // An empty result is cached too: nothing suitable means show nothing (no retry storm).
      if (photos) {
        const db = await getDb();
        await db.execute(sql`
          INSERT INTO topic_photos (topic_id, items, version) VALUES (${topicId}, ${JSON.stringify(photos)}::jsonb, ${PHOTO_RULES_VERSION})
          ON CONFLICT (topic_id) DO UPDATE SET items = EXCLUDED.items, version = EXCLUDED.version, created_at = now()`);
      }
      return photos;
    } catch (err) {
      console.warn(`[Photos] ${topicId} failed:`, (err as Error)?.message);
      return null;
    } finally {
      inFlight.delete(topicId);
    }
  })();
  inFlight.set(topicId, job);
  return job;
}

/** A reader report hides the photo at once (safety first); it's logged for review. */
export async function reportPhoto(topicId: string, url: string): Promise<boolean> {
  const db = await getDb();
  const r = await db.execute(sql`
    UPDATE topic_photos SET
      items = COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(items) x WHERE x->>'url' <> ${url}), '[]'::jsonb),
      reported = reported || jsonb_build_array(${url}::text)
    WHERE topic_id = ${topicId} AND items @> jsonb_build_array(jsonb_build_object('url', ${url}::text))`);
  const removed = (r.rowCount ?? 0) > 0;
  if (removed) console.warn(`[Photos] reader report hid a photo on ${topicId}: ${url}`);
  return removed;
}
