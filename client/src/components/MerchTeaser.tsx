import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { MERCH } from "@shared/merch";

const SHOWN = ["notebook", "ask-why-tee", "big-ideas-cards", "tote"];

/** Home page strip linking to /merch, with four product previews. */
export default function MerchTeaser() {
  const items = SHOWN.map((id) => MERCH.find((m) => m.id === id)!).filter(Boolean);
  return (
    <section className="border-t border-border/60 py-16 sm:py-20" aria-labelledby="merch-teaser">
      <div className="container mx-auto max-w-6xl px-6">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium uppercase tracking-wider text-brand-accent-text">Merch</p>
            <h2 id="merch-teaser" className="font-display text-3xl sm:text-4xl">Gear for curious minds</h2>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Notebooks, card decks and tees, coming soon. Request the ones you want and we'll make those first.
            </p>
          </div>
          <Link
            href="/merch"
            className="inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium hover:bg-muted"
            data-testid="link-merch"
          >
            See the merch <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <Link href="/merch" className="grid grid-cols-2 gap-4 md:grid-cols-4" aria-label="See all merch">
          {items.map((m) => (
            <figure key={m.id} className="group overflow-hidden rounded-2xl border bg-card">
              <img
                src={m.image}
                alt={m.name}
                loading="lazy"
                width={400}
                height={400}
                className="aspect-square w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <figcaption className="px-3 py-2 text-sm font-medium">{m.name}</figcaption>
            </figure>
          ))}
        </Link>
      </div>
    </section>
  );
}
