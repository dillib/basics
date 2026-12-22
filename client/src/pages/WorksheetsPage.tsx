import { Link } from "wouter";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import { MoreWaysToLearn } from "@/components/ProductFaq";
import { Button } from "@/components/ui/button";
import { WORKSHEETS, WORKSHEETS_HUB, WORKSHEET_GROUPS, worksheetTopic } from "@shared/worksheets";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

/**
 * /worksheets: every printable math worksheet (shared/worksheets.ts), by grade
 * and then by topic. What every worksheet has in common is said once, in the
 * hero; a card shows only what is different: its topic and a sample question.
 */
export default function WorksheetsPage() {
  useDocumentTitle(WORKSHEETS_HUB.title);
  return (
    <div className="min-h-screen">
      <PageHero compact eyebrow="Worksheets" title={WORKSHEETS_HUB.h1} subtitle={WORKSHEETS_HUB.intro}>
        <nav aria-label="Jump to a section" className="flex flex-wrap justify-center gap-3">
          {WORKSHEET_GROUPS.map((g) => (
            <Button key={g.id} variant="outline" className="h-11" asChild>
              <a href={`#${g.id}`} data-testid={`jump-${g.id}`}>{g.label}</a>
            </Button>
          ))}
        </nav>
      </PageHero>
      <main className="container mx-auto max-w-5xl px-4 pb-16">
        {WORKSHEET_GROUPS.map((g) => (
          <section key={g.id} id={g.id} className="mt-12 scroll-mt-24" aria-labelledby={`ws-${g.id}`}>
            <h2 id={`ws-${g.id}`} className="text-xl font-semibold">{g.h2}</h2>
            <p className="mb-4 mt-1 text-sm text-muted-foreground">{g.intro}</p>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {WORKSHEETS.filter((w) => w.group === g.id).map((w) => (
                <li key={w.slug}>
                  <Link
                    href={`/worksheets/${w.slug}`}
                    onClick={() => window.scrollTo(0, 0)}
                    className="block h-full rounded-card border border-card-border bg-card p-4 transition-colors duration-200 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6"
                    data-testid={`link-worksheet-${w.slug}`}
                  >
                    <h3 className="font-semibold">{worksheetTopic(w)}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">Example: {w.example.q}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-12 text-muted-foreground">
          Stuck on a problem?{" "}
          <Link href="/homework" onClick={() => window.scrollTo(0, 0)} className="font-medium text-primary underline underline-offset-4">Homework help</Link>{" "}
          walks you through it one step at a time.
        </p>
        <MoreWaysToLearn current="/worksheets" />
      </main>
      <Footer />
    </div>
  );
}
