/** Paging and filters for the Admin lists. Anything invalid is ignored, never an error. */
export interface AdminListQuery {
  limit: number;
  offset: number;
  startDate?: Date;
  endDate?: Date;
  status?: string;
  type?: string;
  priority?: string;
}

const DAY_MS = 86_400_000;
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 50) : undefined);
const date = (v: unknown) => {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};

export function adminListQuery(q: Record<string, unknown>): AdminListQuery {
  const end = date(q.endDate);
  return {
    limit: Math.min(500, Math.max(1, parseInt(String(q.limit), 10) || 50)),
    offset: Math.max(0, parseInt(String(q.offset), 10) || 0),
    startDate: date(q.startDate),
    // The picker sends the start of the chosen day; include that whole day.
    endDate: end && new Date(end.getTime() + DAY_MS - 1),
    status: text(q.status), type: text(q.type), priority: text(q.priority),
  };
}
