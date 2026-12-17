/**
 * Merch requests (/merch): who wants which item, so we know what to stock.
 * One row per email per item; asking again updates the size.
 */
import { sql } from "drizzle-orm";
import { MERCH, type MerchRequestInput } from "@shared/merch";

const getDb = async () => (await import("./db")).db;

export async function saveMerchRequest(input: MerchRequestInput): Promise<void> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();
  const size = input.size || null;
  await db.execute(sql`
    INSERT INTO merch_requests (email, item, size)
    VALUES (${email}, ${input.item}, ${size})
    ON CONFLICT (email, item) DO UPDATE SET size = COALESCE(EXCLUDED.size, merch_requests.size)`);
}

export interface MerchRequestRow {
  id: string;
  email: string;
  item: string;
  size: string | null;
  createdAt: string;
}

export interface MerchSummary {
  total: number;
  byItem: { item: string; name: string; count: number; sizes: Record<string, number> }[];
  requests: MerchRequestRow[];
}

export async function merchSummary(limit = 1000): Promise<MerchSummary> {
  const db = await getDb();
  const r = await db.execute(sql`
    SELECT id, email, item, size, created_at FROM merch_requests
    ORDER BY created_at DESC LIMIT ${limit}`);
  const requests: MerchRequestRow[] = (r.rows as Record<string, any>[]).map((x) => ({
    id: String(x.id),
    email: x.email,
    item: x.item,
    size: x.size ?? null,
    createdAt: new Date(x.created_at).toISOString(),
  }));
  return { ...summarize(requests), requests };
}

/** Counts per catalog item (most wanted first), with a size breakdown. */
export function summarize(requests: Pick<MerchRequestRow, "item" | "size">[]): Omit<MerchSummary, "requests"> {
  const byItem = MERCH.map((m) => {
    const mine = requests.filter((q) => q.item === m.id);
    const sizes: Record<string, number> = {};
    for (const q of mine) if (q.size) sizes[q.size] = (sizes[q.size] ?? 0) + 1;
    return { item: m.id, name: m.name, count: mine.length, sizes };
  }).sort((a, b) => b.count - a.count);
  return { total: requests.length, byItem };
}
