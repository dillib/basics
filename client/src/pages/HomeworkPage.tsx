import { ProductFaq, MoreWaysToLearn } from "@/components/ProductFaq";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import HomeworkForm from "@/components/start/HomeworkForm";
import { SUBJECT_LABELS } from "@shared/kid-tutor";
import { loadSessions, type SavedSession } from "@/lib/kidTutorSessions";

/**
 * /homework: snap or type homework (any subject, K-12) and work through it
 * with the tutor, one problem at a time. Same engine as /tutor: the tutor
 * guides with questions and hints and never just hands over the answer.
 */
export default function HomeworkPage() {
  const [recent, setRecent] = useState<SavedSession[]>([]);

  useEffect(() => setRecent(loadSessions()), []);

  return (
    <div className="min-h-screen">
      <PageHero
        eyebrow="Homework help"
        title={<>Stuck on homework? <span className="text-brand-emphasis">Work it out, step by step.</span></>}
        subtitle="Snap a photo of your homework or type the question. Your tutor guides you through each problem with questions and hints, so you understand it, not just finish it."
      />
      <main className="container mx-auto max-w-3xl px-4 pb-16 pt-12">
        <HomeworkForm />

        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-lg font-semibold">Keep going</h2>
            <ul className="divide-y rounded-xl border bg-card">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link href={`/tutor/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{SUBJECT_LABELS[s.subject] ?? s.subject}</span>
                    <span className="flex-1 truncate">{s.title}</span>
                    <span className="text-xs text-muted-foreground">{new Date(s.createdAt).toLocaleDateString()}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Saved on this device. Sessions are deleted after 30 days.</p>
          </section>
        )}

        <section className="mt-12" aria-labelledby="how">
          <h2 id="how" className="mb-4 text-lg font-semibold">How homework help works</h2>
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            {[
              ["Snap or type it", "A photo of the whole worksheet is fine. We start with the first problem, then go through the rest with you."],
              ["Work it out together", "Your tutor asks one question at a time and gives hints that get more specific only when you need them."],
              ["Understand, don't copy", "It never just hands over the answer, so what you hand in is your own work and you're ready for the test. Parents and teachers can trust that."],
            ].map(([t, b]) => (
              <div key={t} className="rounded-xl border bg-card p-4">
                <h3 className="mb-1 font-semibold">{t}</h3>
                <p className="text-muted-foreground">{b}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Have a test coming up? <Link href="/test-prep" className="font-medium text-primary underline underline-offset-4">Prep for a test</Link> turns your practice questions into a study set.
          </p>
        </section>
        <ProductFaq path="/homework" />
        <MoreWaysToLearn current="/homework" />
      </main>
      <Footer />
    </div>
  );
}
