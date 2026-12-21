import type { ReactNode } from "react";
import { Link } from "wouter";
import { Clock } from "lucide-react";
import { cleanLessonTitle } from "@shared/lessonTitle";
import { categoryTheme } from "@/lib/categoryTheme";
import { MetaLine } from "@/components/ui/meta-line";
import TopicCover from "./TopicCover";

export function formatMinutes(minutes: number | null | undefined): string {
  if (!minutes) return "30 min";
  if (minutes < 60) return `${minutes} min`;
  const mins = minutes % 60;
  return `${Math.floor(minutes / 60)}h${mins ? ` ${mins}m` : ""}`;
}

/** The one lesson card: home page, topic library and related lessons. */
export default function TopicCard({ topic, extra = [], onClick, testId }: {
  topic: {
    slug: string;
    title: string;
    description?: string | null;
    category?: string | null;
    difficulty?: string | null;
    estimatedMinutes?: number | null;
  };
  /** More plain facts for the meta line, e.g. "Mine". */
  extra?: ReactNode[];
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <Link
      href={`/topic/${topic.slug}`}
      onClick={onClick}
      className="group flex h-full flex-col overflow-hidden rounded-card border border-card-border bg-card transition-colors duration-200 hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      data-testid={testId}
    >
      <TopicCover slug={topic.slug} category={topic.category} className="h-32 shrink-0 border-b border-card-border" />
      <div className="flex flex-1 flex-col p-4 sm:p-6">
        <h3 className="text-lg font-semibold leading-snug [text-wrap:balance] group-hover:underline group-hover:decoration-gold group-hover:decoration-2 group-hover:underline-offset-4">
          {cleanLessonTitle(topic.title)}
        </h3>
        {topic.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{topic.description}</p>}
        <MetaLine
          className="mt-auto pt-4 text-xs"
          items={[
            categoryTheme(topic.category).name,
            topic.difficulty && <span className="capitalize">{topic.difficulty}</span>,
            <><Clock className="h-3 w-3" aria-hidden />{formatMinutes(topic.estimatedMinutes)}</>,
            ...extra,
          ]}
        />
      </div>
    </Link>
  );
}
