import { Link, useParams } from "wouter";
import { KeyRound, Printer } from "lucide-react";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import NotFound from "@/pages/not-found";
import { WORKSHEET_BY_SLUG, relatedWorksheets } from "@shared/worksheets";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

/**
 * /worksheets/:slug: one printable worksheet. Same problems and answers as the
 * server snapshot and the Markdown copy (shared/worksheets.ts). Prints the
 * problems on the first page(s) and the answer key on its own page.
 */
// The site header is a <header>; this page's own title block is a <div> so it still prints.
const PRINT_CSS = `
@page { margin: 14mm; }
@media print {
  html, body { background: #fff !important; }
  header, .no-print { display: none !important; }
  /* "Print answer key only": hide the sheet, keep the key on page one. */
  html.print-answer-key .ws-sheet { display: none !important; }
  html.print-answer-key .ws-key { break-before: auto !important; }
}
`;

/** Print just the answer key (teachers and parents searching "answer key pdf"). */
function printAnswerKey() {
  const root = document.documentElement;
  const done = () => { root.classList.remove("print-answer-key"); window.removeEventListener("afterprint", done); };
  root.classList.add("print-answer-key");
  window.addEventListener("afterprint", done);
  window.print();
}

export default function WorksheetPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const w = WORKSHEET_BY_SLUG[slug];
  useDocumentTitle(w?.title);
  if (!w) return <NotFound />;

  return (
    <div className="min-h-screen print:bg-white">
      <style>{PRINT_CSS}</style>
      <main className="container mx-auto max-w-3xl px-4 py-8 print:max-w-none print:px-0 print:py-0">
        <nav aria-label="Breadcrumb" className="no-print mb-4 text-sm text-muted-foreground">
          <Link href="/" className="hover:underline">Home</Link> › <Link href="/worksheets" className="hover:underline">Worksheets</Link> › <span>{w.h1}</span>
        </nav>

        <div className="ws-sheet">
        <div className="mb-6">
          <h1 className="font-display text-3xl sm:text-4xl print:text-2xl">{w.h1}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{w.grade} · 20 problems · answer key included · free to print or save as PDF</p>
          <p className="mt-3 hidden print:block">Name: ______________________ &nbsp; Date: ____________</p>
          <div className="no-print mt-4 flex flex-wrap gap-3">
            <Button onClick={() => window.print()} data-testid="button-print-worksheet">
              <Printer className="mr-2 h-4 w-4" /> Print or save as PDF
            </Button>
            <Button variant="outline" onClick={printAnswerKey} data-testid="button-print-answer-key">
              <KeyRound className="mr-2 h-4 w-4" /> Print answer key only
            </Button>
            <Button variant="outline" asChild>
              <Link href="/homework">Get help with a problem</Link>
            </Button>
          </div>
        </div>

        <section className="mb-6 no-print">
          <h2 className="mb-1 text-lg font-semibold">The short answer</h2>
          <p>{w.shortAnswer}</p>
        </section>
        <section className="mb-6">
          <h2 className="mb-1 text-lg font-semibold">How to do it</h2>
          <ol className="list-decimal space-y-1 pl-5">{w.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </section>
        <section className="mb-8 rounded-xl border bg-card p-4 print:border-0 print:p-0">
          <h2 className="mb-1 text-lg font-semibold">Worked example</h2>
          <p>{w.example.q}</p>
          <ul className="list-disc pl-5 text-muted-foreground">{w.example.work.map((s) => <li key={s}>{s}</li>)}</ul>
          <p className="mt-1 font-semibold">Answer: {w.example.a}</p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl font-semibold">Problems</h2>
          <ol className="list-decimal space-y-4 pl-6 print:space-y-6">
            {w.problems.map((p) => (
              <li key={p.q}>
                {p.q}
                <span className="mt-2 block h-6 border-b border-dashed border-muted-foreground/40 print:h-8" aria-hidden />
              </li>
            ))}
          </ol>
        </section>

        </div>

        {/* On screen: tap to reveal. In print: always on its own page (a
            closed <details> wouldn't print). */}
        <section className="mb-10 no-print">
          <details className="rounded-xl border bg-card p-4">
            <summary className="cursor-pointer text-xl font-semibold">Answer key</summary>
            <ol className="mt-3 list-decimal space-y-1 pl-6">{w.problems.map((p) => <li key={p.q}>{p.a}</li>)}</ol>
          </details>
        </section>
        <section className="ws-key hidden print:block print:break-before-page" aria-hidden>
          <h2 className="mb-3 text-xl font-semibold">Answer key: {w.h1}</h2>
          <ol className="list-decimal space-y-1 pl-6">{w.problems.map((p) => <li key={p.q}>{p.a}</li>)}</ol>
        </section>

        <div className="no-print space-y-6">
          <p className="text-sm text-muted-foreground">
            Stuck on one? <Link href="/homework" className="font-medium text-primary underline underline-offset-4">Homework help</Link> walks you through it step by step.
            {w.lessons.length > 0 && (
              <> Learn the idea behind it:{" "}
                {w.lessons.map((l, i) => (
                  <span key={l.slug}>{i > 0 && ", "}<Link href={`/topic/${l.slug}`} className="font-medium text-primary underline underline-offset-4">{l.title}</Link></span>
                ))}.
              </>
            )}{" "}
            More in <Link href="/topics/math-and-statistics" className="font-medium text-primary underline underline-offset-4">math lessons</Link>.
          </p>
          <section>
            <h2 className="mb-3 text-lg font-semibold">More worksheets</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {relatedWorksheets(w).map((o) => (
                <li key={o.slug}>
                  <Link href={`/worksheets/${o.slug}`} onClick={() => window.scrollTo(0, 0)} className="text-primary hover:underline">{o.h1}</Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <div className="no-print"><Footer /></div>
    </div>
  );
}
