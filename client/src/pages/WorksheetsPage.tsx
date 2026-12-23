import { Link } from "wouter";
import Footer from "@/components/Footer";
import MathText from "@/components/MathText";
import PageHero from "@/components/PageHero";
import { MoreWaysToLearn } from "@/components/ProductFaq";
import { Button } from "@/components/ui/button";
import { WORKSHEETS, WORKSHEETS_HUB, WORKSHEET_GROUPS, worksheetTopic, type Worksheet } from "@shared/worksheets";
import WorksheetArt from "@/components/WorksheetArt";
import { StarRow } from "@/components/BasicsCard";
import { readyToGrow, useCards } from "@/lib/cards";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

/** The first picture on a sheet, or its first short question. */
function Preview({ w }: { w: Worksheet }) {
  const p = w.problems.find((x) => x.art) ?? w.problems.find((x) => (x.prompt ?? x.q).length < 30) ?? w.problems[0];
  return p.art ? <WorksheetArt art={p.art} /> : <span className="line-clamp-2 text-center text-lg"><MathText>{p.prompt || p.q}</MathText></span>;
}

/**
 * /worksheets: every math worksheet (shared/worksheets.ts), by grade and then
 * by topic. What every worksheet has in common is said once, in the hero; a
 * card shows only what is different: its topic, a picture from the sheet and
 * what it practises.
 */
export default function WorksheetsPage() {
  useDocumentTitle(WORKSHEETS_HUB.title);
  const cards = useCards();
  const won = WORKSHEETS.filter((w) => cards[w.slug]).length;
  const ready = WORKSHEETS.filter((w) => readyToGrow(w.slug)).length;
  return (
    <div className="min-h-screen">
      <PageHero compact eyebrow="Worksheets" title={WORKSHEETS_HUB.h1} subtitle={WORKSHEETS_HUB.intro}>
        <nav aria-label="Jump to a section" className="flex flex-wrap items-center justify-center gap-2">
          <span className="text-sm text-muted-foreground" aria-hidden>Grade</span>
          {WORKSHEET_GROUPS.map((g) => (
            <Button key={g.id} variant="outline" className="h-11 min-w-11 px-3" asChild>
              <a href={`#${g.id}`} aria-label={g.h2} data-testid={`jump-${g.id}`}>{g.label}</a>
            </Button>
          ))}
        </nav>
      </PageHero>
      <main className="container mx-auto max-w-5xl px-4 pb-16">
        <p className="mt-8 text-center">
          <Link href="/cards" onClick={() => window.scrollTo(0, 0)} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4" data-testid="link-cards">
            {ready ? `${ready} ${ready === 1 ? "creature is" : "creatures are"} ready to grow` : won ? `Your cards: ${won} of ${WORKSHEETS.length}` : `See the ${WORKSHEETS.length} cards you can win`}
          </Link>
        </p>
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
                    <div className="mb-4 flex h-24 items-center justify-center overflow-hidden rounded-control bg-muted p-3 [&_svg]:h-full [&_svg]:w-auto" aria-hidden><Preview w={w} /></div>
                    <h3 className="flex items-center justify-between gap-2 font-semibold">{worksheetTopic(w)}{cards[w.slug] && <StarRow stars={cards[w.slug]} />}</h3>
                    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{Array.from(new Set(w.parts.map((p) => p.title.replace(/ \(.*\)$/, "").replace(/\. .*$/, "")))).join(" · ")}</p>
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
