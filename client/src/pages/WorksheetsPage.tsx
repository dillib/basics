import { Link } from "wouter";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import { MoreWaysToLearn } from "@/components/ProductFaq";
import { WORKSHEETS, WORKSHEETS_HUB } from "@shared/worksheets";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

/** /worksheets: every printable math worksheet (shared/worksheets.ts). */
export default function WorksheetsPage() {
  useDocumentTitle(WORKSHEETS_HUB.title);
  return (
    <div className="min-h-screen">
      <PageHero eyebrow="Worksheets" title={WORKSHEETS_HUB.h1} subtitle={WORKSHEETS_HUB.intro} />
      <main className="container mx-auto max-w-3xl px-4 pb-16">
        <ul className="grid gap-4 sm:grid-cols-2">
          {WORKSHEETS.map((w) => (
            <li key={w.slug}>
              <Link href={`/worksheets/${w.slug}`} onClick={() => window.scrollTo(0, 0)} className="block h-full rounded-xl border bg-card p-5 hover:bg-muted/50" data-testid={`link-worksheet-${w.slug}`}>
                <span className="text-xs font-medium text-primary">{w.grade}</span>
                <h2 className="mt-1 font-semibold">{w.h1}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{w.description}</p>
              </Link>
            </li>
          ))}
        </ul>
        <MoreWaysToLearn current="/worksheets" />
      </main>
      <Footer />
    </div>
  );
}
