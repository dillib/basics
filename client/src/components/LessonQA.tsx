import { LESSON_SHELL } from "@/lib/layout";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, MessageCircleQuestion, Send, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import InlineText from "./InlineText";
import { LESSON_QA_LIMITS, type FaqItem, type LessonAnswer } from "@shared/lesson-qa";

type Asked = { question: string } & ({ status: "loading" } | { status: "done"; reply: LessonAnswer; rated?: boolean } | { status: "error"; message: string });

function Paragraphs({ text }: { text: string }) {
  return <>{text.split(/\n\s*\n/).filter(Boolean).map((p, i) => <p key={i} className="leading-relaxed [&:not(:last-child)]:mb-3"><InlineText text={p.trim()} /></p>)}</>;
}

/**
 * "Students also asked" (written nightly from readers' questions) and
 * "Still curious? Ask about this lesson" (an instant answer, no sign-in).
 * Every question asked here helps improve the lesson (server/lesson-qa.ts).
 */
export default function LessonQA({ topicId }: { topicId: string }) {
  const { data: faq } = useQuery<{ items: FaqItem[] }>({ queryKey: [`/api/topics/${topicId}/faq`] });
  const [draft, setDraft] = useState("");
  const [asked, setAsked] = useState<Asked[]>([]);
  const busy = asked.some((a) => a.status === "loading");

  async function ask(question: string) {
    const q = question.trim();
    if (q.length < 3 || busy) return;
    setDraft("");
    setAsked((xs) => [...xs, { question: q, status: "loading" }]);
    const settle = (a: Asked) => setAsked((xs) => xs.map((x) => (x.question === q && x.status === "loading" ? a : x)));
    try {
      const res = await fetch(`/api/topics/${encodeURIComponent(topicId)}/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ question: q }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return settle({ question: q, status: "error", message: body.message || "Something went wrong. Please try again." });
      settle({ question: q, status: "done", reply: body as LessonAnswer });
    } catch {
      settle({ question: q, status: "error", message: "Couldn't reach BasicsTutor. Check your connection and try again." });
    }
  }

  async function rate(i: number, helpful: boolean) {
    const a = asked[i];
    if (a.status !== "done" || !a.reply.id || a.rated) return;
    setAsked((xs) => xs.map((x, j) => (j === i && x.status === "done" ? { ...x, rated: true } : x)));
    fetch(`/api/lesson-questions/${encodeURIComponent(a.reply.id)}/rate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ helpful }) }).catch(() => {});
  }

  const items = faq?.items ?? [];

  return (
    <section className="border-t border-border" aria-labelledby="lesson-qa-title">
      <div className={`${LESSON_SHELL} py-12`}>
        <div className="max-w-3xl">
          {items.length > 0 && (
            <div className="mb-10">
              <h2 className="mb-1 text-xl font-semibold">Students also asked</h2>
              <p className="mb-3 text-sm text-muted-foreground">Answers to what readers of this lesson asked most.</p>
              <Accordion type="multiple" className="rounded-xl border bg-card px-4">
                {items.map((f, i) => (
                  <AccordionItem key={i} value={`q${i}`} className={i === items.length - 1 ? "border-b-0" : ""}>
                    <AccordionTrigger className="text-left font-medium">{f.q}</AccordionTrigger>
                    <AccordionContent className="text-muted-foreground"><Paragraphs text={f.a} /></AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          )}

          <div className="flex items-center gap-2">
            <MessageCircleQuestion className="h-5 w-5 text-primary" />
            <h2 id="lesson-qa-title" className="text-xl font-semibold">Still curious? Ask about this lesson</h2>
          </div>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">Get an answer right away. Questions readers keep asking get added to the lesson.</p>

          <div className="space-y-4">
            {asked.map((a, i) => (
              <div key={i} className="rounded-xl border bg-card p-4">
                <p className="mb-3 font-medium">{a.question}</p>
                {a.status === "loading" && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Thinking…</p>}
                {a.status === "error" && <p className="text-sm text-destructive">{a.message}</p>}
                {a.status === "done" && (
                  <>
                    <div className="text-muted-foreground"><Paragraphs text={a.reply.answer} /></div>
                    {a.reply.followUps.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {a.reply.followUps.map((f) => (
                          <button key={f} disabled={busy} onClick={() => ask(f)} className="rounded-full border px-3 py-1.5 text-left text-sm hover:border-primary/50 hover:bg-muted disabled:opacity-50">{f}</button>
                        ))}
                      </div>
                    )}
                    {a.reply.id && (
                      <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                        {a.rated ? <span>Thanks, that helps improve this lesson.</span> : (
                          <>
                            <span>Did this help?</span>
                            <button onClick={() => rate(i, true)} aria-label="Yes, this helped" className="rounded p-1 hover:bg-muted hover:text-foreground"><ThumbsUp className="h-4 w-4" /></button>
                            <button onClick={() => rate(i, false)} aria-label="No, this didn't help" className="rounded p-1 hover:bg-muted hover:text-foreground"><ThumbsDown className="h-4 w-4" /></button>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>

          <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, LESSON_QA_LIMITS.questionChars))}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(draft); } }}
              rows={2}
              placeholder="What would you like to know more about?"
              aria-label="Your question about this lesson"
              className="min-h-12 flex-1 resize-none rounded-xl border bg-card px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <Button type="submit" size="icon" className="h-12 w-12 shrink-0 rounded-xl" disabled={busy || draft.trim().length < 3} aria-label="Ask">
              <Send className="h-5 w-5" />
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">Answers are written by AI from this lesson. Please don't include personal details.</p>
        </div>
      </div>
    </section>
  );
}
