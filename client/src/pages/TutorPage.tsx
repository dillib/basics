import { ProductFaq, MoreWaysToLearn } from "@/components/ProductFaq";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import TutorForm from "@/components/start/TutorForm";
import { SUBJECT_LABELS } from "@shared/kid-tutor";
import { forgetEverything, loadSessions, type SavedSession } from "@/lib/kidTutorSessions";

/** /tutor: pick a grade and subject, then say what you're working on (or let us pick). */
export default function TutorPage() {
  const [recent, setRecent] = useState<SavedSession[]>([]);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => setRecent(loadSessions()), []);

  function forget() {
    forgetEverything();
    setRecent([]);
    setResetKey((k) => k + 1);
  }

  return (
    <div className="min-h-screen">
      <PageHero
        eyebrow="Tutor"
        title={<>Stuck? <span className="text-brand-emphasis">Let's work it out together.</span></>}
        subtitle="A patient tutor for math, reading and writing, kindergarten to grade 8. It asks questions and gives hints one step at a time, so you do the thinking and it sticks."
      />
      <main className="container mx-auto max-w-3xl px-4 pb-16 pt-12">
        <TutorForm resetKey={resetKey} />

        {recent.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-lg font-semibold">Keep going</h2>
            <ul className="divide-y rounded-xl border bg-card">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link href={`/tutor/${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{SUBJECT_LABELS[s.subject]}</span>
                    <span className="flex-1 truncate">{s.title}</span>
                    <span className="text-xs text-muted-foreground">{new Date(s.createdAt).toLocaleDateString()}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Saved on this device, along with what you've practised, so your tutor can pick up where you left off. Sessions are deleted after 30 days.{" "}
              <button onClick={forget} className="underline underline-offset-2 hover:text-foreground">Forget all of this</button>
            </p>
          </section>
        )}

        <section className="mt-12" aria-labelledby="grownups">
          <h2 id="grownups" className="mb-4 text-lg font-semibold">For parents and teachers</h2>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            {[
              ["It doesn't give answers away", "The tutor solves the problem privately first, then guides your child one step at a time with questions and hints that get more specific only when needed."],
              ["Built for young learners", "Read-aloud and talk-to-answer for kids who can't type yet. Short messages, one question at a time, and praise for effort and strategy."],
              ["Private and safe", "No accounts or names. Every message is safety-checked, photos aren't kept, and sessions are deleted after 30 days. You get a short summary when your child finishes."],
            ].map(([t, b]) => (
              <div key={t} className="rounded-xl border bg-card p-4">
                <h3 className="mb-1 font-semibold">{t}</h3>
                <p className="text-muted-foreground">{b}</p>
              </div>
            ))}
          </div>
        </section>
        <ProductFaq path="/tutor" />
        <MoreWaysToLearn current="/tutor" />
      </main>
      <Footer />
    </div>
  );
}
