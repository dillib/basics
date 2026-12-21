import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, BookOpen } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { Topic } from "@shared/schema";
import { Link } from "wouter";
import TopicCard from "./TopicCard";

interface FeaturedTopicsProps {
  onTopicClick?: (topicSlug: string) => void;
}

export default function FeaturedTopics({ onTopicClick }: FeaturedTopicsProps) {
  const { data: sampleTopics = [], isLoading } = useQuery<Topic[]>({
    queryKey: ['/api/sample-topics'],
  });

  return (
    <section className="py-16 sm:py-20">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-8 sm:mb-12"
        >
          <div>
            <h2 className="heading-section mb-4" data-testid="text-featured-topics-title">
              Explore free sample topics
            </h2>
            <p className="text-lg text-muted-foreground max-w-xl">
              See how complex topics become simple when broken down to their fundamentals. Each topic includes step-by-step explanations and printable reference sheets.
            </p>
          </div>
          <Link href="/topics">
            <Button variant="outline" size="lg" className="rounded-full shrink-0" data-testid="button-view-all-topics">
              Browse all topics
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </motion.div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-card rounded-card p-6 border border-border/50">
                <Skeleton className="h-4 w-24 mb-6" />
                <Skeleton className="h-8 w-3/4 mb-3" />
                <Skeleton className="h-16 w-full mb-6" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : sampleTopics.length === 0 ? (
          <div className="text-center py-10 max-w-md mx-auto">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 mx-auto mb-4">
              <BookOpen className="h-6 w-6 text-primary" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Be the first to explore</h3>
            <p className="text-muted-foreground mb-6">
              Sample topics are on their way. In the meantime, search for anything above and get an instant first-principles breakdown.
            </p>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            >
              Try the search
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
            {sampleTopics.map((topic) => (
              <TopicCard key={topic.id} topic={topic} extra={["Free"]} onClick={() => onTopicClick?.(topic.slug)} testId={`card-sample-topic-${topic.id}`} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
