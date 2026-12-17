import { Link } from "wouter";
import { PRODUCT_AREAS, PRODUCT_FAQ } from "@/data/productFaq";

/** FAQ for a product page (same text crawlers get, see server/seo.ts renderProductExtras). */
export function ProductFaq({ path }: { path: string }) {
  const faq = PRODUCT_FAQ[path];
  if (!faq?.length) return null;
  return (
    <section className="mt-12" aria-labelledby="product-faq">
      <h2 id="product-faq" className="mb-4 text-lg font-semibold">Questions people ask</h2>
      <div className="divide-y rounded-xl border bg-card">
        {faq.map(({ q, a }) => (
          <details key={q} className="group px-4 py-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
              {q}
              <span aria-hidden className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Links to the other product areas, so each area page links to the rest. */
export function MoreWaysToLearn({ current }: { current: string }) {
  return (
    <section className="mt-12 no-print" aria-labelledby="more-ways">
      <h2 id="more-ways" className="mb-4 text-lg font-semibold">More ways to learn</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {PRODUCT_AREAS.filter((p) => p.href !== current).map((p) => (
          <li key={p.href}>
            <Link href={p.href} onClick={() => window.scrollTo(0, 0)} className="block h-full rounded-xl border bg-card p-4 hover:bg-muted/50">
              <span className="font-semibold text-primary">{p.name}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{p.blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
