import { sql } from "drizzle-orm";
import { TRAFFIC_SOURCES } from "@shared/schema";
import { classifyVisit, type VisitSignal } from "./traffic";
import { countStep } from "./signup";

/**
 * Visits to the whole site, by channel (Admin > Traffic). Lessons already
 * count their own reads (topic_daily_sources); this adds the pages that had no
 * count, worksheets above all, and whether people come back.
 *
 * Kept as daily totals in signup_steps_daily: no visitor ids, no IP addresses,
 * no page addresses. Whether a browser has been here before is worked out in
 * the browser (client/src/lib/attribution.ts); only yes or no arrives here.
 */
export const VISIT_CHANNELS = ["pinterest", ...TRAFFIC_SOURCES.filter((s) => s !== "internal")] as const;
export type VisitChannel = (typeof VISIT_CHANNELS)[number];

export interface VisitReport extends VisitSignal {
  worksheet: boolean;
  /** "new": first visit from this browser. "back": first time it returned on a later day. */
  visitor?: "new" | "back";
}

export function visitChannel(signal: VisitSignal, ownHosts: string[] = []): VisitChannel | null {
  const { source, refHost } = classifyVisit(signal, ownHosts);
  if (source === "internal") return null;
  return /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/.test(refHost) ? "pinterest" : source;
}

/** The daily counters one visit adds to. */
export function visitSteps(v: VisitReport, ownHosts: string[] = []): string[] {
  const channel = visitChannel(v, ownHosts);
  if (!channel) return [];
  return [`visit_${channel}`, ...(v.worksheet ? [`sheet_${channel}`] : []), ...(v.visitor ? [`visitor_${v.visitor}`] : [])];
}

export async function countVisit(v: VisitReport, ownHosts: string[] = []): Promise<void> {
  await Promise.all(visitSteps(v, ownHosts).map((s) => countStep(s)));
}

export interface VisitSummary {
  newVisitors: number;
  cameBack: number;
  byChannel: { channel: VisitChannel; visits: number; worksheets: number }[];
}

export async function visitSummary(days: number, now = new Date()): Promise<VisitSummary> {
  const since = new Date(now.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const { db } = await import("./db");
  const rows = (await db.execute(sql`SELECT step, SUM(count)::int AS n FROM signup_steps_daily WHERE day >= ${since} GROUP BY step`)).rows as { step: string; n: number }[];
  const n = Object.fromEntries(rows.map((r) => [r.step, r.n]));
  return {
    newVisitors: n.visitor_new ?? 0,
    cameBack: n.visitor_back ?? 0,
    byChannel: VISIT_CHANNELS.map((channel) => ({ channel, visits: n[`visit_${channel}`] ?? 0, worksheets: n[`sheet_${channel}`] ?? 0 })),
  };
}
