import { Link } from "wouter";
import BasicsCard from "@/components/BasicsCard";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import { useCards } from "@/lib/cards";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { WORKSHEETS, WORKSHEET_GROUPS } from "@shared/worksheets";

/** /cards: every Basics card, won or not. What was won is kept on this device (lib/cards.ts). */
export default function CardsPage() {
  useDocumentTitle("Your Basics cards | BasicsTutor");
  const cards = useCards();
  const won = WORKSHEETS.filter((w) => cards[w.slug]).length, gold = WORKSHEETS.filter((w) => cards[w.slug] === 3).length;
  return (
    <div className="min-h-screen">
      <PageHero compact eyebrow="Your cards" title={won ? `${won} of ${WORKSHEETS.length} cards` : "Win your first card"}
        subtitle={won ? `${gold} gold so far. Get all 10 right to turn a card gold.` : "Pick a card, answer 10 questions, and get 7 right to win it."} />
      <main className="container mx-auto max-w-6xl px-4 pb-16">
        {WORKSHEET_GROUPS.map((g) => (
          <section key={g.id} className="mt-12" aria-labelledby={`cards-${g.id}`}>
            <h2 id={`cards-${g.id}`} className="mb-4 text-xl font-semibold">{g.h2.replace(/ (math )?worksheets$/, "")}</h2>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {WORKSHEETS.filter((w) => w.group === g.id).map((w) => (
                <li key={w.slug}>
                  <Link href={`/worksheets/${w.slug}#play`} onClick={() => window.scrollTo(0, 0)} className="block h-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid={`card-${w.slug}`}>
                    <BasicsCard worksheet={w} stars={cards[w.slug] ?? 0} className="h-full" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="mt-12 text-sm text-muted-foreground">Cards are saved on this device only. We don't collect anything about who won them.</p>
      </main>
      <Footer />
    </div>
  );
}
