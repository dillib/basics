import { useLocation } from "wouter";
import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { MetaLine } from "@/components/ui/meta-line";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  BookOpen,
  Lightbulb,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Share2,
  ArrowRight,
  Sparkles,
  Lock,
  CreditCard,
  MessageCircle,
  LayoutList,
  List,
  Library
} from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { isNotFoundError, retryUnlessNotFound } from "@/lib/httpErrors";
import type { Topic, Principle, Progress as ProgressType, User } from "@shared/schema";
import Quiz from "./Quiz";
import { useAuth } from "@/hooks/useAuth";
import LearnerNote from "./LearnerNote";
import { useToast } from "@/hooks/use-toast";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useAppConfig } from "@/hooks/useAppConfig";
import TutorChat from "./TutorChat";
import MindMapPanel from "./MindMapPanel";
import RelatedTopics from "./RelatedTopics";
import { LEVEL_LABELS, isLevel, type Level } from "@shared/levels";
import { LEVEL_POINT } from "@/lib/levelColors";
import SimpleModeView from "./SimpleModeView";
import ReferenceSheetGenerator from "./ReferenceSheetGenerator";
import CertificateGenerator from "./CertificateGenerator";
import ConceptVisual from "./visuals/ConceptVisual";
import GoDeeper from "./GoDeeper";
import LessonQA from "./LessonQA";
import PhotoReferences from "./PhotoReferences";
import { LESSON_SHELL } from "@/lib/layout";
import TopicCover from "./TopicCover";
import QualityBadge from "./QualityBadge";
import InlineText, { plainText } from "./InlineText";
import { cleanLessonTitle, lessonTitleTag, lessonByline } from "@shared/lessonTitle";
import { adviceKind, ADVICE_NOTE } from "@shared/advice";
import { SnapshotOr, consumeSnapshot } from "@/lib/ssrSnapshot";
import FoundableContent from "./FoundableContent";
import ShortAnswer from "./ShortAnswer";
import LessonFeedback from "./LessonFeedback";
import { reportLessonView } from "@/lib/attribution";
import { ContentPaywall } from "./ContentPaywall";

/**
 * A lesson that doesn't exist: say so plainly and give the next step
 * (docs/DESIGN.md: no dead ends). The slug becomes the suggested search.
 */
function LessonNotFound({ slug }: { slug?: string }) {
  const [, navigate] = useLocation();
  const guess = (slug ?? "").replace(/[-_]+/g, " ").trim();
  const [query, setQuery] = useState(guess);
  const { data: samples = [] } = useQuery<Topic[]>({ queryKey: ["/api/sample-topics"] });
  const suggestions = samples.slice(0, 3);
  const go = () => {
    const q = query.trim();
    // /topics?topic= opens the "Create a lesson" box with this title filled in.
    navigate(q ? `/topics?topic=${encodeURIComponent(q)}` : "/topics");
  };
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-xl px-4 py-16 sm:py-24" data-testid="state-lesson-not-found">
        <h1 className="font-display text-3xl sm:text-5xl mb-3 [text-wrap:balance]">We don't have this lesson yet</h1>
        <p className="text-muted-foreground mb-8">
          Create it in about 30 seconds, or start one of the most-read lessons below.
        </p>
        <form
          className="flex gap-2 mb-12"
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <label htmlFor="not-found-search" className="sr-only">Lesson to create</label>
          <div className="relative flex-1">
            <Sparkles className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              id="not-found-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What do you want to learn?"
              className="h-11 w-full rounded-control border border-input bg-card pl-9 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-testid="input-not-found-search"
            />
          </div>
          <Button type="submit" className="h-11 rounded-control" data-testid="button-not-found-create">
            Create lesson
          </Button>
        </form>
        {suggestions.length > 0 && (
          <>
            <p className="mb-2 text-sm font-medium text-muted-foreground">Popular lessons</p>
            <ul className="divide-y divide-border border-y border-border mb-8">
              {suggestions.map((t) => (
                <li key={t.id}>
                  <a
                    href={`/topic/${t.slug}`}
                    className="flex items-center justify-between gap-4 py-3 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-control"
                    data-testid={`link-suggested-${t.slug}`}
                  >
                    <span className="font-medium">{cleanLessonTitle(t.title)}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
        <Button variant="outline" asChild className="rounded-control">
          <a href="/topics" data-testid="link-browse-lessons">
            <Library className="h-4 w-4" aria-hidden />
            Browse all lessons
          </a>
        </Button>
      </div>
    </div>
  );
}

interface TopicLearningPageProps {
  topicId?: string;
}

interface TopicAccess {
  canAccess: boolean;
  reason?: string;
  previewMode?: boolean;
  previewPrinciples?: number;
  unlockOptions?: {
    payPerTopic: number;
    proMonthly: number;
  };
}

export default function TopicLearningPage({ topicId: slug }: TopicLearningPageProps) {
  const [expandedPrinciples, setExpandedPrinciples] = useState<Set<string>>(new Set());
  const [completedPrinciples, setCompletedPrinciples] = useState<Set<string>>(new Set());
  const [showQuiz, setShowQuiz] = useState(false);
  const [progressInitialized, setProgressInitialized] = useState(false);
  const [isTutorChatOpen, setIsTutorChatOpen] = useState(false);
  const [currentPrincipleForChat, setCurrentPrincipleForChat] = useState<Principle | null>(null);
  const [simpleMode, setSimpleMode] = useState(false);
  const [isTocOpen, setIsTocOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const { toast } = useToast();
  const { monetizationEnabled } = useAppConfig();

  // In free/early-access mode, signed-in users get the visual extras (mind map,
  // AI tutor); when monetization is on, those remain Pro-only.
  const showMindMap = isAuthenticated && (monetizationEnabled ? user?.plan === "pro" : true);
  const canUseTutor = isAuthenticated && (monetizationEnabled ? user?.plan === "pro" : true);

  const { data: topic, isLoading: topicLoading, error: topicError } = useQuery<Topic>({
    queryKey: ['/api/topics', slug],
    enabled: !!slug,
    // A 404 is an answer, not a hiccup: say so at once instead of retrying
    // for several seconds behind a loading screen. Other errors still retry.
    retry: retryUnlessNotFound,
  });

  const { data: principles = [], isLoading: principlesLoading } = useQuery<Principle[]>({
    queryKey: ['/api/topics', topic?.id, 'principles'],
    enabled: !!topic?.id,
  });

  const { data: userProgress } = useQuery<ProgressType[]>({
    queryKey: ['/api/user/progress'],
    enabled: isAuthenticated,
  });

  const { data: accessInfo, isLoading: accessLoading } = useQuery<TopicAccess>({
    queryKey: ['/api/user/can-access-topic', topic?.id],
    enabled: !!topic?.id, // Works for both authenticated and anonymous
  });

  // Check if topic is a sample topic (free for everyone) - use property from topic response
  const isSampleTopic = (topic as any)?.isSample === true;

  useDocumentTitle(topic ? lessonTitleTag(`${topic.title}${isLevel(topic.level) && topic.level !== "adult" ? ` for ${LEVEL_LABELS[topic.level as Level]}` : ""}`) : undefined);

  const purchaseTopicMutation = useMutation({
    mutationFn: async () => {
      if (!topic?.id) throw new Error("Topic not found");
      const response = await apiRequest("POST", `/api/checkout/topic/${topic.id}`);
      if (response.status === 401) {
        throw new Error("Please log in to purchase this topic");
      }
      if (response.status === 403) {
        throw new Error("You don't have permission to purchase this topic");
      }
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || "Failed to start checkout");
      }
      return response.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: Error) => {
      if (error.message === "Please log in to purchase this topic") {
        window.location.href = "/api/login";
        return;
      }
      toast({
        title: "Error",
        description: error.message || "Failed to start checkout",
        variant: "destructive",
      });
    },
  });

  // Scroll to top when navigating to topic page
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  // A merged lesson's old URL loads the kept lesson: show its real URL.
  const [, navigate] = useLocation();
  useEffect(() => {
    if (topic?.slug && slug && topic.slug !== slug) navigate(`/topic/${topic.slug}`, { replace: true });
  }, [topic?.slug, slug, navigate]);

  // Open the first principle so the lesson starts reading, not as a list.
  const firstPrincipleId = principles[0]?.id;
  useEffect(() => {
    if (firstPrincipleId) setExpandedPrinciples((prev) => (prev.size ? prev : new Set([firstPrincipleId])));
  }, [firstPrincipleId]);

  // The lesson is on screen: stop standing in with the server snapshot.
  useEffect(() => {
    if (topic && !principlesLoading) consumeSnapshot();
  }, [topic, principlesLoading]);

  // Count the read + where it came from (Admin > Traffic).
  useEffect(() => {
    if (topic?.id && topic.isPublic) reportLessonView(topic.id);
  }, [topic?.id, topic?.isPublic]);

  // Initialize completed principles from saved progress
  useEffect(() => {
    if (!topic?.id || principles.length === 0 || !isAuthenticated) return;
    
    const topicProgress = userProgress?.find(p => p.topicId === topic.id);
    if (topicProgress) {
      const completedCount = topicProgress.principlesCompleted || 0;
      if (completedCount > 0) {
        // Mark the first N principles as completed based on saved progress
        const completedIds = principles.slice(0, completedCount).map(p => p.id);
        setCompletedPrinciples(new Set(completedIds));
      }
    }
    setProgressInitialized(true);
  }, [topic?.id, principles, userProgress, isAuthenticated]);

  const updateProgressMutation = useMutation({
    mutationFn: async ({ principlesCompleted, totalPrinciples }: { principlesCompleted: number; totalPrinciples: number }) => {
      if (!topic?.id) return;
      const response = await apiRequest("POST", `/api/progress/${topic.id}`, {
        principlesCompleted,
        totalPrinciples,
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/user/progress'] });
    },
  });

  const togglePrinciple = (id: string) => {
    setExpandedPrinciples((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const markComplete = (id: string) => {
    const newCompleted = new Set(Array.from(completedPrinciples).concat(id));
    setCompletedPrinciples(newCompleted);
    
    if (principles.length > 0) {
      updateProgressMutation.mutate({
        principlesCompleted: newCompleted.size,
        totalPrinciples: principles.length,
      });
    }
  };

  const calculatedProgress = principles.length > 0 
    ? Math.round((completedPrinciples.size / principles.length) * 100)
    : 0;

  if (topicLoading || principlesLoading) {
    return (
      <SnapshotOr fallback={
      <div className="min-h-screen bg-background">
        <div className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border">
          <div className="container mx-auto px-4">
            <div className="flex items-center justify-between gap-4 h-14">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-6 w-32" />
            </div>
          </div>
        </div>
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-3xl space-y-8">
            <div className="text-center py-8">
              <div className="flex items-center justify-center gap-3 mb-4">
                <Sparkles className="h-6 w-6 text-primary animate-pulse" />
                <span className="text-lg font-medium text-muted-foreground">Loading your learning content...</span>
              </div>
              <p className="text-sm text-muted-foreground">Breaking down the topic into first principles</p>
            </div>
            <div>
              <Skeleton className="h-10 w-3/4 mb-4" />
              <Skeleton className="h-6 w-full mb-2" />
              <Skeleton className="h-6 w-2/3 mb-4" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-6 w-32" />
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2 mb-4">
                <Skeleton className="h-5 w-5 rounded" />
                <Skeleton className="h-6 w-32" />
              </div>
              {[1, 2, 3, 4, 5].map((i) => (
                <Card key={i} className="border-card-border">
                  <CardHeader className="py-4">
                    <div className="flex items-start gap-4">
                      <Skeleton className="h-8 w-8 rounded-lg shrink-0" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-5 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                      <Skeleton className="h-5 w-5 shrink-0" />
                    </div>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </div>
      } />
    );
  }

  if (topicError || !topic) {
    // Only a 404 means the lesson doesn't exist. Anything else (rate limit,
    // network, server hiccup) keeps the lesson the server already sent on
    // screen: swapping it for "Topic Not Found" made search engines' renderers
    // file real lessons as soft 404s.
    const notFound = !topicError || isNotFoundError(topicError);
    const card = notFound ? (
      <LessonNotFound slug={slug} />
    ) : (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="max-w-md w-full mx-4 text-center" data-testid="state-lesson-error">
          <h1 className="font-display text-3xl mb-3">Couldn't load this lesson</h1>
          <p className="text-muted-foreground mb-6">Something went wrong on our side. Please try again in a moment.</p>
          <Button onClick={() => window.location.reload()} data-testid="button-retry">
            Try again
          </Button>
        </div>
      </div>
    );
    return notFound ? card : <SnapshotOr fallback={card} />;
  }

  // Sample topics are always fully accessible. Otherwise, trust the server's
  // access decision regardless of auth state — it already accounts for
  // anonymous access during free/early-access mode (monetizationEnabled=false),
  // Pro subscription, ownership, and purchases. Special-casing anonymous users
  // to `false` here would silently re-paywall logged-out visitors even when the
  // server says the topic is free for everyone.
  const hasFullAccess = isSampleTopic ||
    (accessLoading ? false : accessInfo?.canAccess === true);
  
  // For non-sample topics, show lock on principles 3+ if user doesn't have full access
  const canAccessAllPrinciples = isSampleTopic || hasFullAccess;

  const handlePurchase = () => {
    if (!isAuthenticated) {
      window.location.href = "/api/login";
      return;
    }
    purchaseTopicMutation.mutate();
  };

  const handleShare = async () => {
    const url = window.location.href;
    const shareData = {
      title: topic ? `${cleanLessonTitle(topic.title)} — BasicsTutor` : "BasicsTutor",
      text: topic?.description || "Understand anything, explained from first principles.",
      url,
    };
    try {
      // Use the native share sheet on supported devices (mobile), otherwise
      // fall back to copying the link to the clipboard.
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied", description: "Share link copied to your clipboard." });
    } catch (err) {
      // User dismissing the native share dialog throws AbortError — ignore it.
      if ((err as Error)?.name === "AbortError") return;
      toast({
        title: "Couldn't share",
        description: "Copy the link from your browser's address bar instead.",
        variant: "destructive",
      });
    }
  };

  const formatTime = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  const accessiblePrinciples = canAccessAllPrinciples
    ? principles
    : principles.slice(0, isSampleTopic ? principles.length : 2);

  // Shared between the desktop sidebar and the mobile Sheet drawer, so the
  // table of contents is never a desktop-only feature.
  const renderTocNav = (onNavigate?: () => void) => (
    <nav className="space-y-2">
      {principles.map((principle, index) => {
        const isComplete = completedPrinciples.has(principle.id);
        const isFreePreview = isSampleTopic || index < 2;
        const isLocked = !isFreePreview && !canAccessAllPrinciples;
        return (
          <button
            key={principle.id}
            onClick={() => {
              if (!isLocked) {
                setExpandedPrinciples((prev) => new Set(Array.from(prev).concat(principle.id)));
                onNavigate?.();
                // After the section has opened (and the phone drawer has let
                // go of the page scroll), bring it into view.
                setTimeout(() => {
                  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                  document.getElementById(`principle-${principle.id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
                }, onNavigate ? 350 : 50);
              }
            }}
            disabled={isLocked}
            className={`flex items-start gap-2 w-full text-left text-sm leading-snug p-2 rounded-md ${
              isLocked ? "opacity-50 cursor-not-allowed" : "hover-elevate"
            } ${
              isComplete ? "text-primary" : "text-muted-foreground"
            }`}
            data-testid={`toc-principle-${index + 1}`}
          >
            {isComplete ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : isLocked ? (
              <Lock className="h-4 w-4 shrink-0" />
            ) : (
              <div className="mt-px h-4 w-4 rounded-full border border-current shrink-0" />
            )}
            <span>{plainText(principle.title)}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border sm:top-16">
        <div className={LESSON_SHELL}>
          <div className="flex items-center justify-between gap-4 h-14">
            <div className="flex flex-1 items-center gap-2 min-w-0">
              {topic.category && (
                <>
                  <span className="hidden sm:inline shrink-0 text-sm text-muted-foreground">{topic.category}</span>
                  <Separator orientation="vertical" className="hidden sm:block h-4" />
                </>
              )}
              <span className="text-sm font-medium truncate">{cleanLessonTitle(topic.title)}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span>{formatTime(topic.estimatedMinutes || 30)}</span>
              </div>
              <div className="flex items-center gap-2">
                <Progress value={calculatedProgress} className="w-12 sm:w-24 h-2" aria-label="Lesson progress" />
                <span className="text-sm font-medium" data-testid="text-progress">{calculatedProgress}%</span>
              </div>
              <div className="flex items-center gap-1">
                {principles.length > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    onClick={() => setIsTocOpen(true)}
                    aria-label="Open table of contents"
                    data-testid="button-toc-mobile"
                  >
                    <List className="h-4 w-4" />
                  </Button>
                )}
                <ReferenceSheetGenerator
                  topic={topic}
                  principles={accessiblePrinciples}
                  variant="compact"
                />
                <Button variant="ghost" size="icon" onClick={handleShare} aria-label="Share this topic" data-testid="button-share">
                  <Share2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`${LESSON_SHELL} py-8`}>
        <div className="flex flex-col gap-8 lg:flex-row lg:gap-12">
          <main className="min-w-0 flex-1 max-w-3xl">
            <div className="mb-8">
              {/* Same generative cover as the topic's card, so the lesson
                  visibly continues the card the reader clicked. */}
              <TopicCover
                slug={topic.slug}
                category={topic.category}
                className="mb-6 h-32 rounded-card border border-card-border sm:h-48"
              />
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <h1 className="font-display text-3xl sm:text-5xl [text-wrap:balance]" data-testid="text-topic-title">{cleanLessonTitle(topic.title)}</h1>
                {isLevel(topic.level) && topic.level !== 'adult' && (
                  <Badge variant="outline" className="gap-1.5 border-border text-foreground" data-testid="badge-level">
                    <span aria-hidden className={`h-2 w-2 rounded-full ${LEVEL_POINT[topic.level as Level]}`} />
                    For {LEVEL_LABELS[topic.level as Level]}
                  </Badge>
                )}
                {!isSampleTopic && !canAccessAllPrinciples && (
                  <Button 
                    size="sm"
                    onClick={handlePurchase}
                    disabled={purchaseTopicMutation.isPending}
                    className="ml-2 bg-amber-500 hover:bg-amber-600 text-white border-amber-600"
                    data-testid="button-unlock-topic-header"
                  >
                    <Lock className="h-3 w-3 mr-1" />
                    Unlock - $1.99
                  </Button>
                )}
              </div>
              <ShortAnswer answer={(topic as { shortAnswer?: string | null }).shortAnswer} principles={accessiblePrinciples} />
              {isAuthenticated && <LearnerNote topicId={topic.id} />}
              <p className="text-lg text-muted-foreground mb-2"><InlineText text={topic.description} /></p>
              {adviceKind(topic.slug) && (
                <p className="mb-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground" data-testid="text-advice-note">
                  {ADVICE_NOTE[adviceKind(topic.slug)!]}
                </p>
              )}
              <p className="text-sm text-muted-foreground mb-4" data-testid="text-lesson-byline">
                {lessonByline(topic)} · <a href="/about#how-lessons-are-made" className="underline-offset-4 hover:text-foreground hover:underline">How we make lessons</a>
              </p>
              <MetaLine
                className="mb-4"
                data-testid="text-lesson-meta"
                items={[
                  isSampleTopic && <span data-testid="badge-free">Free</span>,
                  topic.difficulty && <span className="capitalize">{topic.difficulty}</span>,
                  <><Clock className="h-3.5 w-3.5" aria-hidden />{formatTime(topic.estimatedMinutes || 30)}</>,
                  <QualityBadge topic={topic} />,
                ]}
              />
              <div className="flex flex-wrap items-center gap-3">
                <ReferenceSheetGenerator
                  topic={topic}
                  principles={accessiblePrinciples}
                  variant="outline"
                />
                {isAuthenticated && (
                  <CertificateGenerator
                    user={user}
                    topic={topic}
                    progress={userProgress?.find((p) => p.topicId === topic.id)}
                  />
                )}
              </div>
            </div>

            {/* Study Mode Toggle */}
            {canAccessAllPrinciples && (
              <div className="flex mb-6">
                <div className="inline-flex items-center bg-muted rounded-lg p-1">
                  <Button
                    variant={!simpleMode ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setSimpleMode(false)}
                    className="gap-2"
                  >
                    <LayoutList className="h-4 w-4" />
                    Detailed
                  </Button>
                  <Button
                    variant={simpleMode ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setSimpleMode(true)}
                    className="gap-2"
                  >
                    <List className="h-4 w-4" />
                    Simple
                  </Button>
                </div>
              </div>
            )}

            {/* Simple Mode View */}
            {simpleMode && canAccessAllPrinciples ? (
              <SimpleModeView
                topicTitle={topic.title}
                topicDescription={topic.description}
                topicId={topic.id}
                principles={accessiblePrinciples}
                canUseTutor={canUseTutor}
                isAuthenticated={isAuthenticated}
              />
            ) : (
              <>
            <div className="space-y-4 mb-12">
              <div className="flex items-center gap-2 mb-6">
                <Lightbulb className="h-5 w-5 text-primary" />
                <h2 className="text-xl font-semibold">First principles</h2>
              </div>

              {principles.length === 0 ? (
                <Card className="border-card-border">
                  <CardContent className="p-8 text-center">
                    <p className="text-muted-foreground">No principles available for this topic yet.</p>
                  </CardContent>
                </Card>
              ) : (
                <>
                {principles
                  .filter((_, index) => {
                    // Show all principles if user has full access or it's a sample topic
                    if (canAccessAllPrinciples || isSampleTopic) return true;
                    // Otherwise only show preview principles (first 2)
                    return index < (accessInfo?.previewPrinciples || 2);
                  })
                  .map((principle, index) => {
                  const isExpanded = expandedPrinciples.has(principle.id);
                  const isComplete = completedPrinciples.has(principle.id);
                  // Sample topics: all principles free. Non-sample: first 2 free
                  const isFreePreview = isSampleTopic || index < 2;
                  const isLocked = !isFreePreview && !canAccessAllPrinciples;

                  return (
                    <Card
                      key={principle.id}
                      id={`principle-${principle.id}`}
                      className={`scroll-mt-20 sm:scroll-mt-36 border-card-border transition-colors ${isComplete ? "border-l-4 border-l-primary" : ""} ${isLocked ? "opacity-60" : ""}`}
                      data-testid={`card-principle-${index + 1}`}
                    >
                      <CardHeader 
                        className={`p-4 sm:p-6 ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}
                        onClick={() => !isLocked && togglePrinciple(principle.id)}
                      >
                        <div className="flex items-start gap-4">
                          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            isComplete ? "bg-primary text-primary-foreground" : "bg-muted"
                          }`}>
                            {isComplete ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : isLocked ? (
                              <Lock className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <span className="text-sm font-bold">{index + 1}</span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <CardTitle className="text-lg flex items-center gap-2">
                              {principle.title}
                              {isLocked && (
                                <Badge variant="secondary" className="ml-2 text-xs">
                                  <Lock className="h-3 w-3 mr-1" />
                                  Locked
                                </Badge>
                              )}
                              {!isSampleTopic && index < 2 && !canAccessAllPrinciples && (
                                <Badge variant="secondary" className="ml-2 text-xs">
                                  Free
                                </Badge>
                              )}
                            </CardTitle>
                          </div>
                          {isExpanded && !isLocked ? (
                            <ChevronDown className="h-5 w-5 text-muted-foreground shrink-0" />
                          ) : (
                            <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0" />
                          )}
                        </div>
                      </CardHeader>
                      
                      {!isLocked && (
                        <FoundableContent open={isExpanded} onFound={() => togglePrinciple(principle.id)}>
                        <CardContent className="space-y-6 p-4 pt-0 sm:p-6 sm:pt-0">
                          <div className="sm:pl-12">
                            {/* Visual first: see the mechanism, then read why.
                                Only when open: each visual can be an AI call. */}
                            {isExpanded && (
                              <div className="mb-5">
                                <ConceptVisual principleId={principle.id} />
                              </div>
                            )}

                            <p className="mb-6 whitespace-pre-line text-base leading-relaxed text-foreground/90 sm:text-lg">
                              <InlineText text={principle.explanation} />
                            </p>

                            {principle.analogy && (
                              <div className="mb-6 rounded-control border-l-4 border-gold bg-muted/50 p-4">
                                <div className="flex items-start gap-2">
                                  <Lightbulb className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                                  <div>
                                    <p className="text-sm font-medium mb-1">Real-world analogy</p>
                                    <p className="font-serif text-lg italic leading-relaxed text-foreground/90"><InlineText text={principle.analogy} /></p>
                                  </div>
                                </div>
                              </div>
                            )}

                            {principle.keyTakeaways && principle.keyTakeaways.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-base font-semibold">Key takeaways</p>
                                <ul className="list-disc space-y-1.5 pl-5 marker:text-gold">
                                  {principle.keyTakeaways.map((takeaway, i) => (
                                    <li key={i} className="text-base leading-relaxed"><InlineText text={takeaway} /></li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <div className="mt-5">
                              <GoDeeper principleId={principle.id} principleTitle={principle.title} />
                            </div>
                          </div>

                          {!isComplete && (
                            <div className="sm:pl-12">
                              <Button 
                                variant="outline" 
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  markComplete(principle.id);
                                }}
                                data-testid={`button-complete-${index + 1}`}
                              >
                                <CheckCircle2 className="h-4 w-4 mr-2" />
                                Mark as understood
                              </Button>
                            </div>
                          )}
                        </CardContent>
                        </FoundableContent>
                      )}

                      {isLocked && isExpanded && (
                        <CardContent className="pt-0">
                          <div className="pl-12 py-4">
                            <div className="bg-primary/5 border border-primary/20 rounded-lg p-4">
                              <div className="flex items-start gap-3">
                                <Lock className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <p className="font-semibold text-sm mb-2">
                                    {isAuthenticated ? "Unlock This Topic" : "Sign in to Continue Learning"}
                                  </p>
                                  <p className="text-sm text-muted-foreground mb-4">
                                    {isAuthenticated 
                                      ? "Get access to all principles and the interactive quiz for this topic."
                                      : "Create a free account to unlock this topic or get unlimited access with Pro."
                                    }
                                  </p>
                                  {isAuthenticated ? (
                                    <div className="flex flex-col sm:flex-row gap-2">
                                      <Button 
                                        size="sm"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handlePurchase();
                                        }}
                                        disabled={purchaseTopicMutation.isPending}
                                        className="bg-amber-500 hover:bg-amber-600 text-white border-amber-600"
                                        data-testid="button-unlock-topic"
                                      >
                                        <CreditCard className="h-3 w-3 mr-1" />
                                        Unlock for $1.99
                                      </Button>
                                      <Button 
                                        size="sm"
                                        variant="outline"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          window.location.href = "/pricing";
                                        }}
                                        data-testid="button-unlock-pro"
                                      >
                                        Get Pro - Unlimited Topics
                                      </Button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col sm:flex-row gap-2">
                                      <Button 
                                        size="sm"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          // Store the current topic URL to redirect back after login
                                          sessionStorage.setItem('redirectAfterLogin', window.location.pathname);
                                          window.location.href = "/api/login";
                                        }}
                                        data-testid="button-signin-unlock"
                                      >
                                        Sign In to Unlock
                                      </Button>
                                      <Button 
                                        size="sm"
                                        variant="outline"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          sessionStorage.setItem('redirectAfterLogin', window.location.pathname);
                                          window.location.href = "/pricing";
                                        }}
                                        data-testid="button-view-pricing"
                                      >
                                        View Pricing
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  );
                })}

                {/* Show ContentPaywall after preview principles if user doesn't have full access */}
                {!canAccessAllPrinciples && !isSampleTopic && principles.length > 2 && accessInfo?.previewMode && (
                  <ContentPaywall
                    topicId={topic?.id || ''}
                    topicTitle={topic?.title || ''}
                    principlesCount={principles.length}
                    previewPrinciples={accessInfo.previewPrinciples || 2}
                    payPerTopicPrice={accessInfo.unlockOptions?.payPerTopic || 199}
                    proMonthlyPrice={accessInfo.unlockOptions?.proMonthly || 900}
                  />
                )}
                </>
              )}
            </div>

            <div className="mb-12">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  <h2 className="text-xl font-semibold">Test your understanding</h2>
                </div>
              </div>
              
              {/* Quiz is free for sample topics, locked for non-sample topics without access */}
              {canAccessAllPrinciples ? (
                showQuiz ? (
                  <Quiz 
                    topicId={topic.id}
                    topicTitle={topic.title}
                    onComplete={() => setShowQuiz(false)} 
                  />
                ) : (
                  <Card className="border-card-border">
                    <CardContent className="p-8 text-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 mx-auto mb-4">
                        <BookOpen className="h-8 w-8 text-primary" />
                      </div>
                      <h3 className="text-lg font-semibold mb-2">Ready to test your knowledge?</h3>
                      <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
                        Answer interactive questions to reinforce what you've learned about the first principles.
                      </p>
                      <Button 
                        onClick={() => setShowQuiz(true)} 
                        disabled={principles.length === 0}
                        data-testid="button-start-quiz"
                      >
                        Start quiz
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </CardContent>
                  </Card>
                )
              ) : (
                <Card className="border-card-border">
                  <CardContent className="p-8 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted mx-auto mb-4">
                      <Lock className="h-8 w-8 text-muted-foreground" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">Quiz Locked</h3>
                    <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
                      {isAuthenticated 
                        ? "Unlock this topic to access the interactive quiz and test your understanding."
                        : "Sign in and unlock this topic to access the quiz."
                      }
                    </p>
                    {isAuthenticated ? (
                      <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Button 
                          onClick={handlePurchase}
                          disabled={purchaseTopicMutation.isPending}
                          data-testid="button-unlock-quiz"
                        >
                          <CreditCard className="mr-2 h-4 w-4" />
                          Unlock for $1.99
                        </Button>
                        <Button 
                          variant="outline"
                          onClick={() => window.location.href = "/pricing"}
                          data-testid="button-quiz-pro"
                        >
                          Get Pro - Unlimited Topics
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Button 
                          onClick={() => {
                            sessionStorage.setItem('redirectAfterLogin', window.location.pathname);
                            window.location.href = "/api/login";
                          }}
                          data-testid="button-signin-quiz"
                        >
                          Sign In to Unlock
                        </Button>
                        <Button 
                          variant="outline"
                          onClick={() => {
                            sessionStorage.setItem('redirectAfterLogin', window.location.pathname);
                            window.location.href = "/pricing";
                          }}
                          data-testid="button-quiz-pricing"
                        >
                          View Pricing
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Mind Map Section - visual extra for signed-in users */}
            {showMindMap && (topic as any)?.mindMapData && (
              <div className="mb-12" data-testid="section-mind-map">
                <MindMapPanel 
                  data={(topic as any).mindMapData}
                  topicTitle={topic.title}
                />
              </div>
            )}
            </>
            )}
          </main>

          <aside className="hidden lg:block w-64 shrink-0" aria-label="Lesson contents">
            <div className="sticky top-36 space-y-4">
              {principles.length > 0 && (
              <div className="border-l border-border pl-4">
                <p className="mb-2 text-sm font-medium text-muted-foreground">Contents</p>
                <div className="max-h-[70vh] overflow-y-auto">{renderTocNav()}</div>
              </div>
              )}
            </div>
          </aside>

        </div>
      </div>

      <PhotoReferences topicId={topic.id} principleTitles={[...principles].sort((a, b) => a.orderIndex - b.orderIndex).map((p) => p.title)} />

      <LessonQA topicId={topic.id} />

      {Array.isArray(topic.practicalSteps) && topic.practicalSteps.length > 0 && (
        <section className="border-t border-border bg-muted/40">
          <div className={`${LESSON_SHELL} py-12`}>
            <div className="max-w-3xl">
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="h-5 w-5 text-primary" />
                <h2 className="text-xl font-semibold">Put it into practice</h2>
              </div>
              <ul className="space-y-3">
                {(topic.practicalSteps as string[]).map((step, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 shrink-0" />
                    <span className="text-foreground/90 leading-relaxed"><InlineText text={step} /></span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {(() => {
        // Research sources (server/research.ts) ride along in validationData.
        // They come from the web, so only http(s) URLs are rendered as links.
        const raw = (topic as any).validationData?.sources;
        const sources: { title: string; url: string; date?: string }[] = Array.isArray(raw)
          ? raw.filter((s: any) => typeof s?.url === "string" && /^https?:\/\//i.test(s.url)).slice(0, 8)
          : [];
        if (!sources.length) return null;
        return (
          <section className="border-t border-border" aria-labelledby="sources-title">
            <div className={`${LESSON_SHELL} py-12`}>
              <div className="max-w-3xl">
                <h2 id="sources-title" className="text-xl font-semibold mb-1">Sources</h2>
                <p className="text-sm text-muted-foreground mb-4">Where to check the facts in this lesson.</p>
                <ol className="space-y-2.5">
                  {sources.map((s, i) => {
                    let host = s.url;
                    try { host = new URL(s.url).hostname.replace(/^www\./, ""); } catch { /* keep url */ }
                    return (
                      <li key={s.url} className="flex gap-3 text-sm">
                        <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{i + 1}.</span>
                        <span className="min-w-0">
                          <a
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="font-medium text-foreground hover:text-primary hover:underline break-words"
                          >
                            {s.title}
                          </a>
                          <span className="text-muted-foreground"> · {host}{s.date ? ` · ${s.date}` : ""}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </section>
        );
      })()}

      {topic.isPublic && <LessonFeedback topicId={topic.id} contentVersion={topic.contentVersion} />}

      {slug && <RelatedTopics slug={slug} category={topic.category} />}

      {/* Mobile table of contents — the desktop sidebar above is hidden below
          the lg breakpoint, so this Sheet (triggered from the sticky header)
          is the only way to jump between principles on a phone. */}
      <Sheet open={isTocOpen} onOpenChange={setIsTocOpen}>
        <SheetContent side="right" className="w-[85vw] max-w-sm">
          <SheetHeader className="mb-4">
            <SheetTitle>Contents</SheetTitle>
          </SheetHeader>
          <ScrollArea className="h-[calc(100vh-8rem)]">
            {renderTocNav(() => setIsTocOpen(false))}
          </ScrollArea>
        </SheetContent>
      </Sheet>

      {canUseTutor && topic && (
        <>
          {!isTutorChatOpen && (
            <Button
              size="icon"
              className="fixed bottom-4 right-4 h-14 w-14 rounded-full shadow-lg z-40 [&_svg]:size-6"
              onClick={() => {
                setCurrentPrincipleForChat(null);
                setIsTutorChatOpen(true);
              }}
              aria-label="Ask Basics Tutor"
              data-testid="button-open-tutor-chat"
            >
              <MessageCircle className="h-6 w-6" />
            </Button>
          )}
          <TutorChat
            topicId={topic.id}
            topicTitle={topic.title}
            principleId={currentPrincipleForChat?.id}
            principleTitle={currentPrincipleForChat?.title}
            isOpen={isTutorChatOpen}
            onClose={() => setIsTutorChatOpen(false)}
          />
        </>
      )}
    </div>
  );
}
