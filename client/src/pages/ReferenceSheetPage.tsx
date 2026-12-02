import { useEffect, useMemo } from "react";
import { Link, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import InlineText from "@/components/InlineText";
import { cleanLessonTitle } from "@shared/lessonTitle";
import { LEVEL_LABELS, isLevel } from "@shared/levels";
import type { Principle, Topic } from "@shared/schema";
import { leadSentences } from "@/lib/sheetText";

/**
 * /topic/:slug/sheet: a one-to-three page reference sheet designed for
 * paper. The browser's Print / Save as PDF does the rest, so the PDF has
 * real, selectable text in the brand fonts (the old jsPDF sheet was plain
 * Helvetica and cut explanations off mid-sentence).
 */

const INK = "#0F1E33";
const GOLD = "#B08A3E";

const PRINT_CSS = (url: string) => `
@page { size: A4; margin: 14mm 14mm 16mm; }
@page { @bottom-left { content: "${url.replace(/"/g, "")}"; font: 8pt 'Jost Variable', Jost, sans-serif; color: #7A8291; }
        @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt 'Jost Variable', Jost, sans-serif; color: #7A8291; } }
@media print {
  html, body { background: #fff !important; }
  header, .no-print { display: none !important; }
  .sheet { box-shadow: none !important; margin: 0 !important; width: auto !important; padding: 0 !important; border: 0 !important; }
  .sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .keep { break-inside: avoid; }
}
`;

export default function ReferenceSheetPage() {
  const [, params] = useRoute("/topic/:slug/sheet");
  const slug = params?.slug ?? "";
  const { data: topic, error } = useQuery<Topic>({ queryKey: ["/api/topics", slug], enabled: !!slug });
  const { data: principles } = useQuery<Principle[]>({ queryKey: ["/api/topics", topic?.id, "principles"], enabled: !!topic?.id });

  const url = typeof window !== "undefined" ? `${window.location.host.replace(/^www\./, "")}/topic/${slug}` : `basicstutor.com/topic/${slug}`;
  const ready = !!topic && !!principles;
  const sorted = useMemo(() => [...(principles ?? [])].sort((a, b) => a.orderIndex - b.orderIndex), [principles]);

  useEffect(() => {
    if (topic) document.title = `${cleanLessonTitle(topic.title)} · Reference sheet | BasicsTutor`;
  }, [topic]);

  // Opened from the lesson's button: print once the fonts are in.
  useEffect(() => {
    if (!ready || !new URLSearchParams(window.location.search).has("print")) return;
    let cancelled = false;
    (document.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(() => { if (!cancelled) window.print(); }, 300));
    return () => { cancelled = true; };
  }, [ready]);

  if (error) {
    return <main className="container mx-auto max-w-2xl px-4 py-20 text-center"><p className="mb-6">This lesson couldn't be found.</p><Button asChild><Link href="/topics">Browse lessons</Link></Button></main>;
  }
  if (!ready) {
    return <div className="flex min-h-[60vh] items-center justify-center" aria-busy="true"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const t = topic!;
  const title = cleanLessonTitle(t.title);
  const level = isLevel(t.level) && t.level !== "adult" ? `For ${LEVEL_LABELS[t.level]}` : null;
  const steps = Array.isArray(t.practicalSteps) ? (t.practicalSteps as string[]).filter(Boolean).slice(0, 5) : [];
  const shortAnswer = (t as { shortAnswer?: string | null }).shortAnswer;

  return (
    <div className="min-h-screen bg-muted/40 py-6 print:bg-white print:py-0">
      <style>{PRINT_CSS(url)}</style>

      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center gap-3 px-4">
        <Link href={`/topic/${slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to lesson</Link>
        <Button className="ml-auto" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" /> Print or save as PDF</Button>
      </div>

      <article
        className="sheet mx-auto w-[210mm] max-w-full bg-white px-[14mm] py-[12mm] shadow-xl"
        style={{ color: INK, fontFamily: "'Jost Variable', Jost, ui-sans-serif, sans-serif", fontSize: "10pt", lineHeight: 1.5 }}
      >
        {/* Masthead */}
        <div className="keep mb-6 overflow-hidden rounded-[10px] px-7 py-6" style={{ background: INK, color: "#fff" }}>
          <div className="mb-3 flex items-center justify-between text-[8pt] uppercase tracking-[0.18em]" style={{ color: "#D9C08A" }}>
            <span>BasicsTutor · Reference sheet</span>
            <span>{[level, t.category].filter(Boolean).join(" · ")}</span>
          </div>
          <h1 style={{ fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif", fontSize: "26pt", lineHeight: 1.1, fontWeight: 500 }}>{title}</h1>
          {t.description && <p className="mt-3 max-w-[150mm] text-[10pt]" style={{ color: "#C9D1DE" }}><InlineText text={leadSentences(t.description, 260)} /></p>}
        </div>

        {shortAnswer && (
          <section className="keep mb-6 rounded-r-lg py-3 pl-5 pr-4" style={{ borderLeft: `3pt solid ${GOLD}`, background: "#F7F2E7" }}>
            <p className="mb-1 text-[8pt] font-semibold uppercase tracking-[0.14em]" style={{ color: GOLD }}>The short answer</p>
            <p className="text-[10.5pt]"><InlineText text={shortAnswer} /></p>
          </section>
        )}

        <p className="mb-3 text-[8pt] font-semibold uppercase tracking-[0.14em]" style={{ color: GOLD }}>
          The {sorted.length} first principles, from most fundamental up
        </p>
        <ol className="space-y-3">
          {sorted.map((p, i) => (
            <li key={p.id} className="keep flex gap-4 rounded-lg border px-4 py-3.5" style={{ borderColor: "#E4E1D8" }}>
              <span className="shrink-0 text-[22pt] leading-none" style={{ fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif", color: GOLD, width: "9mm" }}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <h2 className="mb-1 text-[11.5pt] font-semibold leading-snug">{p.title}</h2>
                <p className="text-[9.5pt]" style={{ color: "#3A4556" }}><InlineText text={leadSentences(p.explanation)} /></p>
                {p.analogy && (
                  <p className="mt-2 text-[9.5pt] italic" style={{ fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif", color: "#5B6472" }}>
                    <span className="not-italic text-[7.5pt] font-semibold uppercase tracking-[0.14em]" style={{ color: GOLD, fontFamily: "'Jost Variable', Jost, sans-serif" }}>Analogy&ensp;</span><InlineText text={leadSentences(p.analogy, 220)} />
                  </p>
                )}
                {p.keyTakeaways && p.keyTakeaways.length > 0 && (
                  <ul className="mt-2 grid gap-x-5 gap-y-1 sm:grid-cols-2 print:grid-cols-2">
                    {p.keyTakeaways.slice(0, 4).map((k, j) => (
                      <li key={j} className="flex gap-1.5 text-[8.5pt]" style={{ color: "#3A4556" }}>
                        <span aria-hidden className="mt-[3pt] inline-block h-[7pt] w-[7pt] shrink-0 rounded-[2px] border" style={{ borderColor: GOLD }} />
                        <span><InlineText text={k} /></span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>

        {steps.length > 0 && (
          <section className="keep mt-6 rounded-lg px-5 py-4" style={{ background: "#F3F5F8" }}>
            <p className="mb-2 text-[8pt] font-semibold uppercase tracking-[0.14em]" style={{ color: GOLD }}>Try this</p>
            <ol className="list-decimal space-y-1 pl-5 text-[9.5pt]">
              {steps.map((s, i) => <li key={i}><InlineText text={s} /></li>)}
            </ol>
          </section>
        )}

        <footer className="keep mt-6 flex items-center justify-between border-t pt-3 text-[8pt]" style={{ borderColor: "#E4E1D8", color: "#7A8291" }}>
          <span>Full lesson, visuals and quiz: <strong style={{ color: INK }}>{url}</strong></span>
          <span>Understand anything, from first principles.</span>
        </footer>
      </article>
    </div>
  );
}
