import { useEffect, useState } from "react";
import { Link, useParams } from "wouter";
import { KeyRound, Printer, RefreshCw } from "lucide-react";
import BasicsCard from "@/components/BasicsCard";
import Footer from "@/components/Footer";
import MathText from "@/components/MathText";
import WorksheetGame from "@/components/WorksheetGame";
import WorksheetProblems from "@/components/WorksheetProblems";
import { Button } from "@/components/ui/button";
import NotFound from "@/pages/not-found";
import { growthOf, useCards } from "@/lib/cards";
import { cn } from "@/lib/utils";
import { RELATED_WORKSHEETS, WORKSHEET_BY_SLUG, relatedWorksheets, remake, type Worksheet } from "@shared/worksheets";
import { GROW_QUESTIONS, growthNote, isReady } from "@shared/worksheets-data/grow";
import { CREATURES } from "@shared/worksheets-data/cards";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

/**
 * /worksheets/:slug: one worksheet, to print, to play (#play)
 * or to help its creature grow (#grow). Same problems
 * and answers as the server snapshot and the Markdown copy
 * (shared/worksheets.ts) until the reader asks for new ones. Answers can be
 * typed and checked here (WorksheetProblems.tsx); the full key stays shut in a
 * section for grown-ups and prints on its own.
 */
// The site header is a <header>; this page's own title block is a <div> so it still prints.
const PRINT_CSS = `
@page { margin: 12mm 14mm; }
@media print {
  html, body { background: #fff !important; color: #000 !important; font-size: 11pt; }
  header, .no-print { display: none !important; }
  /* Older grades print a little smaller, so most sheets fit one page. */
  .ws-sheet { zoom: 0.84; }
  .ws-sheet.ws-early { zoom: 0.92; }
  .ws-problem { break-inside: avoid; }
  .ws-part > h3 { break-after: avoid; }
  /* "Print answer key": the key instead of the sheet. */
  html.print-answer-key .ws-sheet { display: none !important; }
  html.print-answer-key .ws-key { display: block !important; }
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

/** Whether the address ends in #play or #grow, kept in step with the back button. */
function usePlaying() {
  const read = () => (window.location.hash === "#play" ? "play" : window.location.hash === "#grow" ? "grow" : null);
  const [playing, setPlaying] = useState(read);
  const { slug } = useParams<{ slug: string }>();
  useEffect(() => {
    const sync = () => setPlaying(read());
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => { window.removeEventListener("hashchange", sync); window.removeEventListener("popstate", sync); };
  }, [slug]);
  const stop = () => { window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search); setPlaying(null); window.scrollTo(0, 0); };
  return { playing, stop };
}

function Answers({ w }: { w: Worksheet }) {
  let n = 0;
  const long = w.problems.some((p) => p.a.length > 26);
  return (
    <div className="space-y-4">
      {w.parts.map((s) => (
        <section key={s.title} className="ws-problem">
          <h3 className="text-sm font-semibold">{s.title}</h3>
          <ol className={cn("mt-1 grid gap-x-6 gap-y-1", long ? "sm:grid-cols-2 print:grid-cols-2" : "grid-cols-2 sm:grid-cols-4 print:grid-cols-4")}>
            {s.problems.map((p) => { n++; return <li key={p.q} className="flex gap-2"><span className="w-6 shrink-0 text-right text-sm text-muted-foreground">{n}.</span><span><MathText>{p.a}</MathText></span></li>; })}
          </ol>
        </section>
      ))}
    </div>
  );
}

export default function WorksheetPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const base = WORKSHEET_BY_SLUG[slug];
  const { playing, stop } = usePlaying();
  const cards = useCards();
  const [set, setSet] = useState(1);
  const [keyShown, setKeyShown] = useState(false);
  useEffect(() => { setSet(1); setKeyShown(false); }, [slug]);
  useDocumentTitle(base?.title);
  if (!base) return <NotFound />;
  if (playing) {
    return (
      <div className="min-h-screen">
        <main className="container mx-auto px-4 py-8"><WorksheetGame key={`${slug}-${playing}`} worksheet={base} exit={stop} grow={playing === "grow"} /></main>
      </div>
    );
  }

  const w = set === 1 ? base : remake(base, set - 1);
  const stars = cards[slug] ?? 0;
  const growth = growthOf(slug), ready = !!growth && isReady(growth, Date.now());
  return (
    <div className="min-h-screen print:bg-white">
      <style>{PRINT_CSS}</style>
      <main className="container mx-auto max-w-4xl px-4 py-8 print:max-w-none print:px-0 print:py-0">
        <nav aria-label="Breadcrumb" className="no-print mb-4 text-sm text-muted-foreground">
          <Link href="/" className="hover:underline">Home</Link> › <Link href="/worksheets" className="hover:underline">Worksheets</Link> › <span>{w.h1}</span>
        </nav>

        <div className={cn("ws-sheet", /^(kindergarten|grade-[12])$/.test(w.group) && "ws-early")}>
          <div className="items-start justify-between gap-8 sm:flex print:block">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-3xl text-balance sm:text-5xl print:text-xl">{w.h1}{set > 1 && ` (set ${set})`}</h1>
              <p className="no-print mt-3 text-sm text-muted-foreground">{w.grade} · {w.problems.length} problems · Answer key included · Free</p>
              <p className="mt-2 hidden justify-between text-sm print:flex"><span>Name: ______________________________</span><span>Date: ______________</span><span>Score: ______ / {w.problems.length}</span></p>
              <p className="no-print mt-4 text-lg">{w.shortAnswer}</p>
              <div className="no-print mt-6 flex flex-wrap gap-3">
                <Button variant="outline" className="h-11" onClick={() => window.print()} data-testid="button-print-worksheet"><Printer className="mr-2 h-4 w-4" /> Print or save as PDF</Button>
                <Button variant="outline" className="h-11" onClick={() => { setSet(set + 1); setKeyShown(false); }} data-testid="button-new-problems"><RefreshCw className="mr-2 h-4 w-4" /> New problems</Button>
              </div>
            </div>
            <aside className="no-print mt-8 flex shrink-0 items-center gap-4 sm:mt-0 sm:block sm:w-44" aria-label="Play this worksheet">
              <BasicsCard worksheet={w} stars={stars} form={growth?.form} note={growth ? growthNote(growth, Date.now()) : undefined} className="w-36 sm:w-full" />
              <div className="sm:mt-3">
                <p className="mb-3 text-sm">{ready ? `${CREATURES[slug].name} is ready to grow. Answer ${GROW_QUESTIONS} questions to help it.` : stars === 3 ? "Gold. Can you do it again?" : stars ? "Get all 10 right to turn it gold." : "Answer 10 questions. Get 7 right to win this card."}</p>
                <Button variant="outline" className="h-11 w-full" asChild><a href={ready ? "#grow" : "#play"} onClick={() => window.scrollTo(0, 0)} data-testid={ready ? "button-grow" : "button-play"}>{ready ? "Help it grow" : "Play online"}</a></Button>
              </div>
            </aside>
          </div>

          <section className="mt-8 rounded-card border border-card-border bg-card p-4 sm:p-6 print:mt-3 print:rounded-none print:border-black/30 print:p-2 print:text-sm">
            <div className="grid gap-6 sm:grid-cols-2 print:grid-cols-2 print:gap-4">
              <div>
                <h2 className="mb-1 font-semibold">How to do it</h2>
                <ol className="list-decimal space-y-1 pl-5 print:space-y-0">{w.steps.map((s) => <li key={s}><MathText>{s}</MathText></li>)}</ol>
              </div>
              <div>
                <h2 className="mb-1 font-semibold">Worked example</h2>
                <p><MathText>{w.example.q.replace(/ = \?$/, "")}</MathText></p>
                <ul className="list-disc pl-5 text-muted-foreground print:text-black">{w.example.work.map((s) => <li key={s}><MathText>{s}</MathText></li>)}</ul>
                <p className="mt-1 font-semibold">Answer: <MathText>{w.example.a}</MathText></p>
              </div>
            </div>
          </section>

          <div className="no-print mt-12"><h2 className="text-xl font-semibold">Problems</h2><p className="mt-1 text-muted-foreground">Type your answers here and check them, or print the page.</p></div>
          <WorksheetProblems key={`${slug}-${set}`} worksheet={w} />
          <p className="mt-4 hidden text-xs print:block">Free from BasicsTutor · basicstutor.com/worksheets/{w.slug} · Play it online and win a card</p>
        </div>

        {/* Kept shut and out of the way, so it doesn't spoil the sheet. */}
        <details className="no-print mt-12 rounded-card border border-card-border bg-card p-4 sm:p-6" onToggle={(e) => { if (!e.currentTarget.open) setKeyShown(false); }}>
          <summary className="cursor-pointer py-3 font-semibold" data-testid="summary-grown-ups">For parents and teachers</summary>
          <p className="mt-2 text-muted-foreground">The full answer key is here. Learners can check their own work above without it.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="outline" className="h-11" onClick={printAnswerKey} data-testid="button-print-answer-key"><KeyRound className="mr-2 h-4 w-4" /> Print answer key</Button>
            {!keyShown && <Button variant="outline" className="h-11" onClick={() => setKeyShown(true)} data-testid="button-show-answer-key">Show answer key</Button>}
          </div>
          {keyShown && <div className="mt-6" data-testid="answer-key"><Answers w={w} /></div>}
        </details>
        {/* Printed only by "Print answer key". */}
        <section className="ws-key hidden" aria-hidden>
          <h2 className="mb-3 text-xl font-semibold">Answer key: {w.h1}{set > 1 && ` (set ${set})`}</h2>
          <Answers w={w} />
        </section>

        <div className="no-print mt-12">
          <p className="text-muted-foreground">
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
          <section className="mt-12">
            <h2 className="mb-3 text-xl font-semibold">More worksheets</h2>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {relatedWorksheets(w).slice(0, RELATED_WORKSHEETS).map((o) => (
                <li key={o.slug}>
                  <Link href={`/worksheets/${o.slug}`} onClick={() => window.scrollTo(0, 0)} className="flex min-h-11 items-center text-primary hover:underline">{o.h1}</Link>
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
