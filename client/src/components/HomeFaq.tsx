import { HOME_FAQ } from "@/data/homeFaq";

/** Home page FAQ (same text crawlers get, see server/seo.ts). */
export default function HomeFaq() {
  return (
    <section className="border-t border-border/60 py-16 sm:py-20" aria-labelledby="home-faq">
      <div className="container mx-auto max-w-3xl px-6">
        <h2 id="home-faq" className="mb-8 text-center heading-section">
          Questions people ask
        </h2>
        <div className="divide-y rounded-card border border-card-border bg-card">
          {HOME_FAQ.map(({ q, a }) => (
            <details key={q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span aria-hidden className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
