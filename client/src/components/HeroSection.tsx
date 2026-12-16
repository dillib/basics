import { lazy, Suspense, useState } from "react";
import { Sparkles, Users, BookOpen, Zap, Bot, Coins, Wallet, Leaf, type LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import GenerationProgress from "./GenerationProgress";
import ProgressiveSearch from "./ProgressiveSearch";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";

// The other start forms load only when their tab is opened, so the home page
// stays as light as before for people who just want to learn a topic.
const HomeworkForm = lazy(() => import("./start/HomeworkForm"));
const TestPrepForm = lazy(() => import("./start/TestPrepForm"));
const TutorForm = lazy(() => import("./start/TutorForm"));

export type HeroTab = "learn" | "homework" | "test" | "tutor";

export const HERO_TABS: { id: HeroTab; label: string; page: string | null; more: string }[] = [
  { id: "learn", label: "Learn a topic", page: null, more: "" },
  { id: "homework", label: "Homework help", page: "/homework", more: "Your saved homework sessions and how it works" },
  { id: "test", label: "Prep for a test", page: "/test-prep", more: "Your saved study sets and how it works" },
  { id: "tutor", label: "Tutor for kids", page: "/tutor", more: "Your saved sessions and a guide for parents" },
];

/** Which tab to open first: ?tab=homework etc., so links and Back land on it. */
export function initialHeroTab(search: string): HeroTab {
  const t = new URLSearchParams(search).get("tab");
  return HERO_TABS.some((x) => x.id === t) ? (t as HeroTab) : "learn";
}
import HeroGalaxy from "./HeroGalaxy";

interface HeroSectionProps {
  onGenerateTopic?: (query: string) => void;
  onTopicClick?: (topic: string) => void;
  isGenerating?: boolean;
  topicTitle?: string;
  jobId?: string | null;
  onComplete?: (result: { slug: string }) => void;
  onError?: (error: Error) => void;
}

const popularTopics: { title: string; icon: LucideIcon }[] = [
  { title: "How ChatGPT Works", icon: Bot },
  { title: "Cryptocurrency Basics", icon: Coins },
  { title: "Personal Finance 101", icon: Wallet },
  { title: "Climate Change Science", icon: Leaf },
];

const fadeUpVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (delay: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      delay,
      ease: [0.25, 0.4, 0.25, 1],
    },
  }),
};

export default function HeroSection({
  onGenerateTopic,
  isGenerating = false,
  topicTitle = "",
  jobId = null,
  onComplete,
  onError,
}: HeroSectionProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [tab, setTab] = useState<HeroTab>(() =>
    typeof window === "undefined" ? "learn" : initialHeroTab(window.location.search),
  );
  const current = HERO_TABS.find((t) => t.id === tab)!;

  function pick(next: HeroTab) {
    setTab(next);
    // Keep the choice in the address (without a new history entry), so
    // coming Back from a session reopens this tab.
    try {
      const url = new URL(window.location.href);
      if (next === "learn") url.searchParams.delete("tab");
      else url.searchParams.set("tab", next);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch {}
  }

  return (
    // -mt-16/pt-16: slide up under the (transparent-at-top) sticky header so
    // the galaxy fills the logo/nav area too.
    <section className="relative -mt-16 pt-16 min-h-[85vh] flex items-center justify-center bg-gradient-to-b from-background via-background to-muted/30">
      <div className="absolute inset-0 overflow-hidden">
        {/* The library as a living galaxy; answers the search box. */}
        <HeroGalaxy />
        {/* One focused spotlight anchored behind the search bar — the single
            most important element on the page — rather than decorative blobs
            scattered around it. */}
        <div className="absolute top-[38%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[420px] bg-primary/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 container mx-auto px-6 py-16 text-center">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            data-hero-avoid
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 shadow-glow-sm mb-8"
          >
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium text-primary" data-testid="text-hero-tagline">
              First Principles Academy
            </span>
          </motion.div>

          <motion.h1 
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            custom={0.1}
            className="font-display text-4xl sm:text-5xl md:text-6xl lg:text-7xl text-foreground mb-6"
            data-testid="text-hero-headline"
            data-hero-avoid
          >
            Understand{" "}
            <span className="text-brand-emphasis">
              anything
            </span>
            , explained from first principles
          </motion.h1>

          <motion.p 
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            custom={0.2}
            data-hero-avoid
            className="text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            Stop memorizing. Start understanding. Any topic—from quantum physics to baking bread—instantly broken down to its fundamentals and rebuilt until it finally clicks.
          </motion.p>

          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            custom={0.3}
            className={`${tab === "learn" ? "max-w-2xl" : "max-w-3xl"} mx-auto mb-8`}
          >
            <div role="tablist" aria-label="What do you want to do?" className="mb-3 inline-flex flex-wrap justify-center rounded-3xl border bg-card/80 p-1 text-sm sm:rounded-full">
              {HERO_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`hero-tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="hero-panel"
                  onClick={() => pick(t.id)}
                  data-testid={`hero-tab-${t.id}`}
                  className={`rounded-full px-4 py-1.5 font-medium transition-colors ${tab === t.id ? "bg-primary text-primary-foreground" : "text-foreground/70 hover:text-foreground"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div id="hero-panel" role="tabpanel" aria-labelledby={`hero-tab-${tab}`}>
              {tab === "learn" ? (
                <ProgressiveSearch />
              ) : (
                <div className="text-left">
                  <Suspense
                    fallback={
                      <div className="flex h-64 items-center justify-center rounded-2xl border bg-card">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                      </div>
                    }
                  >
                    {tab === "homework" && <HomeworkForm />}
                    {tab === "test" && <TestPrepForm />}
                    {tab === "tutor" && <TutorForm />}
                  </Suspense>
                  {current.page && (
                    <p className="mt-3 text-center text-sm text-muted-foreground">
                      <Link href={current.page} className="underline underline-offset-4 hover:text-foreground">
                        {current.more}
                      </Link>
                    </p>
                  )}
                </div>
              )}
            </div>
          </motion.div>

          {tab === "learn" && (
          <motion.div
            data-hero-avoid
            className="flex flex-wrap items-center justify-center gap-2 mb-10"
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            custom={0.4}
          >
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground/70">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Popular:
            </span>
            {popularTopics.map(({ title, icon: Icon }) => (
              <button
                key={title}
                onClick={() => {
                  if (!isGenerating) {
                    setSearchQuery(title);
                    onGenerateTopic?.(title);
                  }
                }}
                disabled={isGenerating}
                className="inline-flex items-center gap-1.5 text-sm text-foreground/80 hover:text-foreground transition-all duration-200 pl-2.5 pr-3.5 py-1.5 rounded-full bg-muted/50 border border-foreground/10 hover:border-primary/40 hover:bg-muted hover:shadow-glow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                data-testid={`button-topic-${title.toLowerCase().replace(/\s+/g, "-")}`}
              >
                <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                {title}
              </button>
            ))}
          </motion.div>
          )}

          {/* Generation Progress */}
          {(isGenerating || jobId) && (
            <GenerationProgress
              isGenerating={isGenerating}
              jobId={jobId}
              topicTitle={topicTitle || searchQuery}
              onComplete={onComplete}
              onError={onError}
            />
          )}

          <motion.div 
            data-hero-avoid
            className="flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-sm text-muted-foreground"
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            custom={0.5}
          >
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/5">
                <Zap className="h-4 w-4 text-foreground" />
              </div>
              <span>Printable reference sheets</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/5">
                <BookOpen className="h-4 w-4 text-foreground" />
              </div>
              <span>Classroom ready</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-foreground/5">
                <Users className="h-4 w-4 text-foreground" />
              </div>
              <span>For teachers & students</span>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
