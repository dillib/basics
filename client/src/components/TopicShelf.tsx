import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, ChevronDown } from "lucide-react";
import { cleanLessonTitle } from "@shared/lessonTitle";
import { fieldSlug } from "@/lib/categories";
import type { TopicGroup } from "@/lib/topicGroups";

/**
 * One subject in the topic library: a few cards, then "Show all" with the
 * rest as plain links. The links are in the page even while closed, so every
 * lesson stays one click from /topics for readers and crawlers alike.
 */
export default function TopicShelf<T extends { slug: string; title: string }>({ group, renderCard }: {
  group: TopicGroup<T>;
  renderCard: (topic: T) => ReactNode;
}) {
  const id = `field-${fieldSlug(group.field)}`;
  const total = group.first.length + group.rest.length;
  return (
    <section aria-labelledby={id} data-testid={`shelf-${fieldSlug(group.field)}`}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id={id} className="text-xl font-semibold">
          {group.field} <span className="ml-1 text-sm font-normal text-muted-foreground">{total}</span>
        </h2>
        {group.field !== "Other" && (
          <Link href={`/topics/${fieldSlug(group.field)}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">
            Open <span className="sr-only">{group.field}</span> <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        )}
      </div>
      {/* Phones: one swipeable row, the next card peeking in. */}
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
        {group.first.map((topic) => (
          <li key={topic.slug} className="w-[78%] shrink-0 snap-start sm:w-[45%] md:w-auto">{renderCard(topic)}</li>
        ))}
      </ul>
      {group.rest.length > 0 && (
        <details className="group mt-3">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-control text-sm font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show all {total}</span>
            <span className="hidden group-open:inline">Show fewer</span>
            <ChevronDown aria-hidden className="h-4 w-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
          </summary>
          <ul className="mt-2 grid gap-x-6 rounded-card border border-card-border bg-card p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
            {group.rest.map((topic) => (
              <li key={topic.slug}>
                <Link href={`/topic/${topic.slug}`} className="block py-2.5 text-base leading-snug decoration-gold decoration-2 underline-offset-4 hover:underline sm:py-1.5" data-testid={`link-topic-${topic.slug}`}>
                  {cleanLessonTitle(topic.title)}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
