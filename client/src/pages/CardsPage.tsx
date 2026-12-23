import { Link } from "wouter";
import BasicsCard from "@/components/BasicsCard";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import { growthOf, readyToGrow, useCards } from "@/lib/cards";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { WORKSHEETS, WORKSHEET_GROUPS, type Worksheet } from "@shared/worksheets";
import { canGrow, growthNote } from "@shared/worksheets-data/grow";

const GRID = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6";

function CardLink({ w, stars, testId }: { w: Worksheet; stars: 0 | 1 | 2 | 3; testId: string }) {
  const growth = growthOf(w.slug), ready = readyToGrow(w.slug);
  return (
    <Link href={`/worksheets/${w.slug}#${ready ? "grow" : "play"}`} onClick={() => window.scrollTo(0, 0)} className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid={`${testId}-${w.slug}`}>
      <BasicsCard worksheet={w} stars={stars} form={growth?.form} note={growth ? growthNote(growth, Date.now()) : undefined} className="h-full" />
    </Link>
  );
}

/** /cards: every Basics card, won or not. What was won is kept on this device (lib/cards.ts). */
export default function CardsPage() {
  useDocumentTitle("Your Basics cards | BasicsTutor");
  const cards = useCards();
  const won = WORKSHEETS.filter((w) => cards[w.slug]).length, gold = WORKSHEETS.filter((w) => cards[w.slug] === 3).length;
  const ready = WORKSHEETS.filter((w) => readyToGrow(w.slug));
  return (
    <div className="min-h-screen">
      <PageHero compact eyebrow="Your cards" title={won ? `${won} of ${WORKSHEETS.length} cards` : "Win your first card"}
        subtitle={won ? `${gold} gold so far. Get all 10 right to turn a card gold.` : "Pick a card, answer 10 questions, and get 7 right to win it."} />
      <main className="container mx-auto max-w-6xl px-4 pb-16">
        {ready.length > 0 && (
          <section className="mt-12" aria-labelledby="cards-ready" data-testid="shelf-ready">
            <h2 id="cards-ready" className="text-xl font-semibold">Ready to grow</h2>
            <p className="mb-4 mt-1 text-muted-foreground">Answer 5 questions to help each one. If you still remember how, it grows.</p>
            <ul className={GRID}>{ready.map((w) => <li key={w.slug}><CardLink w={w} stars={cards[w.slug] ?? 0} testId="ready" /></li>)}</ul>
          </section>
        )}
        {WORKSHEET_GROUPS.map((g) => (
          <section key={g.id} className="mt-12" aria-labelledby={`cards-${g.id}`}>
            <h2 id={`cards-${g.id}`} className="text-xl font-semibold">{g.h2.replace(/ (math )?worksheets$/, "")}</h2>
            {WORKSHEETS.some((w) => w.group === g.id && canGrow(w.slug)) && <p className="mt-1 text-sm text-muted-foreground">These creatures grow. Win one, then come back in 3 days.</p>}
            <ul className={`mt-4 ${GRID}`}>
              {WORKSHEETS.filter((w) => w.group === g.id).map((w) => (
                <li key={w.slug}>
                  <CardLink w={w} stars={cards[w.slug] ?? 0} testId="card" />
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-12 text-sm text-muted-foreground">Cards are saved on this device only. We count how many creatures are caught and grown, never who did it.</p>
      </main>
      <Footer />
    </div>
  );
}
