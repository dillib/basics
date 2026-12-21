import { CANONICAL_ORDER, canonicalCategory } from "./categories";

export interface TopicGroup<T> {
  field: string;
  /** Shown as cards. */
  first: T[];
  /** Behind "Show all", as links that are still in the page. */
  rest: T[];
}

/** Lessons by subject, in the library's usual order. Empty subjects are left out. */
export function groupByField<T extends { category: string | null }>(topics: T[], show: number): TopicGroup<T>[] {
  const byField = new Map<string, T[]>();
  for (const topic of topics) {
    const field = canonicalCategory(topic.category);
    byField.set(field, [...(byField.get(field) ?? []), topic]);
  }
  return CANONICAL_ORDER.filter((f) => byField.has(f)).map((field) => {
    const all = byField.get(field)!;
    return { field, first: all.slice(0, show), rest: all.slice(show) };
  });
}
