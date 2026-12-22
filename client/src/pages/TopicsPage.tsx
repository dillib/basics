import { useState, useEffect, useMemo } from "react";
import { useLocation, useParams } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Loader2, Sparkles, Star } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { Topic, User } from "@shared/schema";
import Footer from "@/components/Footer";
import { ProductFaq, MoreWaysToLearn } from "@/components/ProductFaq";
import GenerationProgress from "@/components/GenerationProgress";
import { canonicalCategory, CANONICAL_ORDER, fieldFromSlug } from "@/lib/categories";
import { cn } from "@/lib/utils";
import { useAppConfig } from "@/hooks/useAppConfig";
import TrendingTopics from "@/components/TrendingTopics";
import TopicCard from "@/components/TopicCard";
import TopicShelf from "@/components/TopicShelf";
import { groupByField } from "@/lib/topicGroups";
import { LEVELS, LEVEL_LABELS, LEVEL_HINTS, type Level } from "@shared/levels";
import { LEVEL_POINT } from "@/lib/levelColors";

type SourceFilter = "all" | "samples" | "mine";

export default function TopicsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  // /topics/<field> (a field hub, server/seo.ts) opens with that field picked.
  const { field: fieldParam } = useParams<{ field?: string }>();
  const hubField = fieldParam ? fieldFromSlug(fieldParam) : null;
  const [selectedCategory, setSelectedCategory] = useState(hubField ?? "All");
  useEffect(() => {
    if (hubField) setSelectedCategory(hubField);
  }, [hubField]);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const { monetizationEnabled } = useAppConfig();
  const [location] = useLocation();
  const [newTopicTitle, setNewTopicTitle] = useState(() => {
    // Check if there's a topic parameter in the URL
    const params = new URLSearchParams(window.location.search);
    return params.get("topic") || "";
  });
  const [, setLocation] = useLocation();
  const [jobId, setJobId] = useState<string | null>(null);
  const [genLevel, setGenLevel] = useState<Level>('adult');

  // Scroll to top when page loads, unless a link asked for a section
  // (/topics#trending from the home page): that section scrolls itself.
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, []);

  const { data: user } = useQuery<User>({
    queryKey: ['/api/auth/user'],
    retry: false,
  });

  const { data: topics = [], isLoading } = useQuery<Topic[]>({
    queryKey: ['/api/topics'],
  });

  // Everything except the category filter (search + source). Category counts and
  // the filtered grid both derive from this, so the counts always match what a
  // pill will actually show — and they update live as you search.
  const searchAndSource = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return topics.filter((topic) => {
      const matchesSearch =
        topic.title.toLowerCase().includes(q) ||
        (topic.description?.toLowerCase().includes(q) ?? false);
      if (!matchesSearch) return false;
      if (sourceFilter === "samples" && !topic.isSample) return false;
      if (sourceFilter === "mine" && topic.userId !== user?.id) return false;
      return true;
    });
  }, [topics, searchQuery, sourceFilter, user?.id]);

  // Gemini assigns free-form categories that fragment into dozens of
  // near-duplicates ("Biology & Health", "Biology & Medicine", ...). Collapse
  // them into a small set of canonical fields (see lib/categories), show only
  // the ones that actually have topics, each with a live count.
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of searchAndSource) {
      const c = canonicalCategory(t.category);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    // The chosen subject stays in the row even at 0, so it can be seen and undone.
    const present = CANONICAL_ORDER.filter((c) => counts.has(c) || c === selectedCategory);
    return [
      { name: "All", count: searchAndSource.length },
      ...present.map((name) => ({ name, count: counts.get(name) ?? 0 })),
    ];
  }, [searchAndSource, selectedCategory]);

  const generateTopicMutation = useMutation({
    mutationFn: async ({ title, level }: { title: string; level: Level }) => {
      const response = await apiRequest("POST", "/api/topics/generate", { title, level });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Failed to generate topic");
      }
      return response.json();
    },
    onSuccess: (data) => {
      // Existing topics resolve immediately; new topics return a background
      // job id that GenerationProgress polls until the content is ready.
      if (data.existing && data.topic?.slug) {
        queryClient.invalidateQueries({ queryKey: ['/api/topics'] });
        setNewTopicTitle("");
        setLocation(`/topic/${data.topic.slug}`);
      } else if (data.jobId) {
        setJobId(data.jobId);
      }
    },
  });

  const handleGenerationComplete = (result: { slug: string }) => {
    queryClient.invalidateQueries({ queryKey: ['/api/topics'] });
    setJobId(null);
    setNewTopicTitle("");
    setLocation(`/topic/${result.slug}`);
  };

  const handleGenerationError = () => {
    setJobId(null);
  };

  const filteredTopics = useMemo(
    () =>
      searchAndSource.filter(
        (topic) =>
          selectedCategory === "All" ||
          canonicalCategory(topic.category) === selectedCategory
      ),
    [searchAndSource, selectedCategory]
  );

  // Just browsing: a short row per subject. Searching or filtering: every match.
  const browsing = selectedCategory === "All" && sourceFilter === "all" && !searchQuery.trim();
  const shelves = useMemo(() => (browsing ? groupByField(topics, 3) : null), [browsing, topics]);

  const renderCard = (topic: Topic) => {
    const checked = topic as Topic & { confidenceScore?: number | null; hasValidation?: boolean };
    return (
      <TopicCard
        key={topic.id}
        topic={topic}
        testId={`card-topic-${topic.slug}`}
        extra={[
          topic.userId && topic.userId === user?.id && "Mine",
          checked.confidenceScore != null && checked.hasValidation && (checked.confidenceScore >= 90 ? "AI verified" : "AI crafted"),
        ]}
      />
    );
  };

  const handleGenerateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (newTopicTitle.trim()) {
      generateTopicMutation.mutate({ title: newTopicTitle.trim(), level: genLevel });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[80rem] px-4 py-8 sm:px-6 sm:py-12">
        <div className="max-w-3xl mx-auto mb-12">
          <h1 className="font-display text-3xl sm:text-5xl text-center mb-4 [text-wrap:balance]" data-testid="text-topics-title">
            {hubField ? `${hubField} lessons` : "Explore topics"}
          </h1>
          <p className="text-lg text-muted-foreground text-center mb-8">
            Choose any topic and learn it from its fundamental building blocks.
          </p>

          <div className="relative mb-6">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search lessons"
              aria-label="Search lessons"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-14 !rounded-card border-card-border bg-card pl-12 text-base shadow-glow"
              data-testid="input-topics-search"
            />
          </div>

          {/* Lesson composer. */}
          <div className="rounded-card border border-card-border bg-card">
            <form onSubmit={handleGenerateTopic} className="space-y-4 p-4 sm:p-6">
              <div>
                <div>
                  <h2 className="text-lg font-semibold">Can't find it? Create a lesson</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Name any topic. AI breaks it into first principles, with animated visuals and a quiz, in about 30 seconds.
                  </p>
                </div>
              </div>

              {/* One command bar: on sm+ the bordered row itself is the "input"
                  and holds both the field and the action (a flex row, not an
                  absolutely-positioned button -- the Button's own positioning
                  styles override that). Phones: field, then full-width button. */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-2 sm:rounded-xl sm:border-2 sm:border-foreground/10 sm:bg-background sm:p-1.5 sm:transition-colors sm:focus-within:border-primary/50">
                <Input
                  type="text"
                  placeholder="What do you want to understand?"
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  className="h-12 flex-1 rounded-xl border-2 border-foreground/10 bg-background px-4 text-base focus-visible:border-primary/50 focus-visible:ring-offset-0 sm:h-11 sm:rounded-lg sm:border-0 sm:bg-transparent sm:px-2.5 sm:focus-visible:ring-0"
                  data-testid="input-new-topic"
                  disabled={generateTopicMutation.isPending || !!jobId}
                />
                <Button
                  type="submit"
                  disabled={!newTopicTitle.trim() || generateTopicMutation.isPending || !!jobId}
                  // Disabled must stay legible (a faded teal read as broken),
                  // and drop the primary border so it doesn't look focused.
                  className="h-11 shrink-0 rounded-lg px-5 disabled:border-transparent disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  data-testid="button-generate-topic"
                >
                  {generateTopicMutation.isPending || jobId ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-2" />
                      Create lesson
                    </>
                  )}
                </Button>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="text-sm font-medium text-muted-foreground">Explain it for</span>
                  <div role="radiogroup" aria-label="Audience level" className="inline-grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1">
                    {LEVELS.map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        role="radio"
                        aria-checked={genLevel === lv}
                        onClick={() => setGenLevel(lv)}
                        disabled={generateTopicMutation.isPending || !!jobId}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md px-3.5 py-2.5 sm:py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                          genLevel === lv
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                        data-testid={`button-genlevel-${lv}`}
                      >
                        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${LEVEL_POINT[lv]}`} />
                        {LEVEL_LABELS[lv]}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground" aria-live="polite">{LEVEL_HINTS[genLevel]}</span>
                </div>
              </div>

              {/* Blank-box friction: one tap fills a good example. */}
              <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
                <span className="text-xs text-muted-foreground">Try:</span>
                {["Black holes", "Inflation", "How vaccines work", "Game theory", "Supply and demand"].map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setNewTopicTitle(idea)}
                    disabled={generateTopicMutation.isPending || !!jobId}
                    className="rounded-full border border-border bg-background/60 px-3 py-2 text-xs sm:py-1 text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                    data-testid={`button-try-${idea.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    {idea}
                  </button>
                ))}
              </div>
              {generateTopicMutation.isError && (
                <p className="text-sm text-destructive">
                  {(generateTopicMutation.error as any)?.message || "Failed to generate topic. Please try again."}
                </p>
              )}
              
              <GenerationProgress
                isGenerating={generateTopicMutation.isPending || !!jobId}
                jobId={jobId}
                topicTitle={newTopicTitle}
                onComplete={handleGenerationComplete}
                onError={handleGenerationError}
              />
            </form>
          </div>
        </div>

        {/* Today's trending lessons (moved here from the home page). Only on
            the main library, and out of the way while searching. */}
        {!hubField && !searchQuery && <TrendingTopics />}

        {/* Only when there is a real choice: "Free lessons" means nothing while
            everything is free, and "My lessons" needs an account. */}
        {(user || monetizationEnabled) && (
          <div className="mb-6">
            <p className="text-sm font-medium text-muted-foreground mb-3">Show</p>
            <Tabs value={sourceFilter} onValueChange={(val) => setSourceFilter(val as SourceFilter)} className="w-full">
              <TabsList className="bg-transparent gap-2">
                <TabsTrigger value="all" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" data-testid="tab-source-all">
                  All lessons
                </TabsTrigger>
                {monetizationEnabled && (
                  <TabsTrigger value="samples" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" data-testid="tab-source-samples">
                    Free lessons
                  </TabsTrigger>
                )}
                {user && (
                  <TabsTrigger value="mine" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" data-testid="tab-source-mine">
                    <Star className="h-4 w-4 mr-2" />
                    My lessons
                  </TabsTrigger>
                )}
              </TabsList>
            </Tabs>
          </div>
        )}

        <Tabs value={selectedCategory} onValueChange={setSelectedCategory} className="mb-8">
          <p className="text-sm font-medium text-muted-foreground mb-3">Browse by subject</p>
          {/* Phones: one swipeable row (13 wrapped pills used to push the
              first topic ~8 rows down). sm+: wraps as before. The fade on
              the right edge hints there's more to swipe. */}
          <div className="relative">
          <TabsList className="-mx-4 flex h-auto snap-x scroll-px-4 justify-start gap-2 overflow-x-auto bg-transparent p-0 px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
            {categories.map((category) => (
              <TabsTrigger
                key={category.name}
                value={category.name}
                onClick={(e) => e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" })}
                className="group min-h-11 shrink-0 snap-start rounded-full sm:min-h-0 border border-foreground/10 bg-muted/40 px-4 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-glow-sm"
                data-testid={`tab-category-${category.name.toLowerCase().replace(/\s+/g, "-")}`}
              >
                {category.name !== "All" && (
                  <span
                    aria-hidden
                    className="mr-2 h-2 w-2 rounded-full bg-gold group-data-[state=active]:ring-2 group-data-[state=active]:ring-primary-foreground/60"
                  />
                )}
                {category.name}
                <span className="ml-2 text-xs opacity-60 group-data-[state=active]:opacity-80">
                  {category.count}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div aria-hidden className="pointer-events-none absolute inset-y-0 -right-4 w-10 bg-gradient-to-l from-background to-transparent sm:hidden" />
          </div>
        </Tabs>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="border-card-border">
                <CardContent className="p-6">
                  <Skeleton className="h-6 w-24 mb-4" />
                  <Skeleton className="h-6 w-3/4 mb-2" />
                  <Skeleton className="h-4 w-full mb-4" />
                  <Skeleton className="h-4 w-32" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : shelves ? (
          <div className="mb-12 space-y-12">
            {shelves.map((group) => <TopicShelf key={group.field} group={group} renderCard={renderCard} />)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-12">
            {filteredTopics.map(renderCard)}
          </div>
        )}

        {!isLoading && filteredTopics.length === 0 && (
          <div className="text-center py-12">
            <p className="text-lg text-muted-foreground mb-4">
              {topics.length === 0 
                ? "No topics yet. Generate your first topic above!"
                : "No topics found matching your search."
              }
            </p>
            {topics.length > 0 && (
              <Button variant="outline" onClick={() => { setSearchQuery(""); setSelectedCategory("All"); setSourceFilter("all"); }}>
                Clear filters
              </Button>
            )}
          </div>
        )}
        <div className="mx-auto max-w-3xl">
          <ProductFaq path="/topics" />
          <MoreWaysToLearn current="/topics" />
        </div>
      </div>
      <Footer />
    </div>
  );
}
