import { useEffect } from "react";
import { cleanLessonTitle } from "@shared/lessonTitle";
import { ArrowRight, Clock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Topic } from "@shared/schema";
import { Link } from "wouter";
import TopicCover from "./TopicCover";
import { MetaLine } from "@/components/ui/meta-line";

/** Anchor the home page's "Trending this week" link points at (/topics#trending). */
export const TRENDING_ANCHOR = "trending";

const formatTime = (minutes: number | null) => {
  if (!minutes) return "30 min";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
};

function useTrending() {
  return useQuery<Topic[]>({ queryKey: ["/api/topics/trending"] });
}

/**
 * This week's trending lessons, on the Topics page. Refreshed every Monday from
 * worldwide reading and searches (server/refresh-trending-topics.ts). Bonus content, so it
 * hides entirely when there is nothing trending yet.
 */
export default function TrendingTopics() {
  const { data: trendingTopics = [] } = useTrending();

  // /topics#trending (from the home page): the page scrolls to the top on
  // load and the list arrives later, so scroll here once it has rendered.
  useEffect(() => {
    if (trendingTopics.length === 0 || window.location.hash !== `#${TRENDING_ANCHOR}`) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(TRENDING_ANCHOR)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [trendingTopics.length]);

  if (trendingTopics.length === 0) return null;

  return (
    <section id={TRENDING_ANCHOR} aria-labelledby="trending-title" className="mb-12 scroll-mt-20" data-testid="section-trending">
      <h2 id="trending-title" className="text-xl font-semibold" data-testid="text-trending-title">
        Trending this week
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">What the world is searching for, explained.</p>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {trendingTopics.map((topic) => (
          <li key={topic.id}>
            <Link
              href={`/topic/${topic.slug}`}
              className="group flex h-full overflow-hidden rounded-card border border-card-border bg-card transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-testid={`card-trending-topic-${topic.id}`}
            >
              <TopicCover slug={topic.slug} category={topic.category} className="w-20 shrink-0 border-r border-card-border sm:w-24" />
              <div className="min-w-0 p-4">
                <h3 className="mb-1 font-semibold leading-snug line-clamp-2 transition-colors group-hover:text-primary">
                  {cleanLessonTitle(topic.title)}
                </h3>
                <MetaLine
                  className="text-xs"
                  items={[
                    topic.category,
                    <><Clock className="h-3 w-3" aria-hidden />{formatTime(topic.estimatedMinutes)}</>,
                  ]}
                />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The home page's one small pointer to the trending list on /topics. Hidden
 * when nothing is trending, so it never leads to an empty section.
 */
export function TrendingLink() {
  const { data: trendingTopics = [] } = useTrending();
  if (trendingTopics.length === 0) return null;
  return (
    <div className="container mx-auto flex justify-center px-6 py-8">
      <Link
        href={`/topics#${TRENDING_ANCHOR}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="link-trending"
      >
        Trending this week
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}
