import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { BookOpen, Calculator, Camera, Loader2, Mic, MicOff, PencilLine, Sparkles, X } from "lucide-react";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { KID_GRADES, INTERESTS, KID_TUTOR_LIMITS, SUBJECT_LABELS, type Interest, gradeLabel, gradeName, type Grade, type Subject } from "@shared/kid-tutor";
import { forgetEverything, loadPrefs, loadSessions, savePrefs, startSession, type SavedSession } from "@/lib/kidTutorSessions";
import { fileToDataUrl, shrinkImage } from "@/lib/pasteContent";
import { useDictation } from "@/lib/speech";

const SUBJECTS: { id: Subject; icon: typeof Calculator; blurb: string; placeholder: string }[] = [
  { id: "math", icon: Calculator, blurb: "Homework problems, step by step", placeholder: "Type a math problem, like: Sam has 23 stickers and gives away 8. How many are left?" },
  { id: "reading", icon: BookOpen, blurb: "Read a story and understand it", placeholder: "Paste a page you're reading, or leave this empty for a short story at your level." },
  { id: "writing", icon: PencilLine, blurb: "Plan, write and make it better", placeholder: "What do you need to write? Like: a paragraph about my favorite animal." },
];

/** /tutor: pick a grade and subject, then say what you're working on (or let us pick). */
export default function TutorPage() {
  const [, setLocation] = useLocation();
  const [prefs] = useState(loadPrefs);
  const [grade, setGrade] = useState<Grade>(prefs.grade !== undefined && prefs.grade <= 8 ? prefs.grade : 3);
  const [subject, setSubject] = useState<Subject>(SUBJECTS.some((x) => x.id === prefs.subject) ? prefs.subject! : "math");
  const [likes, setLikes] = useState<Interest[]>(prefs.interests ?? []);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What they typed, when it wasn't a problem: offer a lesson on it instead. */
  const [lessonOffer, setLessonOffer] = useState<string | null>(null);
  const [recent, setRecent] = useState<SavedSession[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const before = useRef("");
  const dictation = useDictation((spoken, final) => {
    setText(`${before.current}${before.current ? " " : ""}${spoken}`.slice(0, KID_TUTOR_LIMITS.startChars));
    if (final) before.current = "";
  });

  useEffect(() => setRecent(loadSessions()), []);

  function toggleLike(i: Interest) {
    const next = likes.includes(i) ? likes.filter((x) => x !== i) : [...likes, i].slice(-3);
    setLikes(next);
    savePrefs({ interests: next });
  }

  function forget() {
    forgetEverything();
    setRecent([]);
    setLikes([]);
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    try {
      setImage(await shrinkImage(await fileToDataUrl(file), KID_TUTOR_LIMITS.maxImageSide));
    } catch {
      setError("That photo couldn't be read. Try another one.");
    }
  }

  async function start(pick = false) {
    setBusy(true);
    setError(null);
    setLessonOffer(null);
    try {
      const s = await startSession({ subject, grade, ...(pick ? {} : { text, ...(image ? { image } : {}) }) });
      setLocation(`/tutor/${s.id}`);
    } catch (e) {
      setError((e as Error).message);
      if ((e as { code?: string }).code === "not_problem" && text.trim()) setLessonOffer(text.trim().slice(0, 100));
      setBusy(false);
    }
  }

  const current = SUBJECTS.find((s) => s.id === subject)!;
  const hasInput = !!text.trim() || !!image;

  return (
    <div className="min-h-screen">
      <PageHero
        eyebrow="Tutor"
        title={<>Stuck? <span className="text-brand-emphasis">Let's work it out together.</span></>}
        subtitle="A patient tutor for math, reading and writing, kindergarten to grade 8. It asks questions and gives hints one step at a time, so you do the thinking and it sticks."
      />
      <main className="container mx-auto max-w-3xl px-4 pb-16">
        <div className="rounded-2xl border bg-card p-5 sm:p-7 shadow-sm">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">What grade are you in?</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Grade">
              {KID_GRADES.map((g) => (
                <button
                  key={g}
                  role="radio"
                  aria-checked={grade === g}
                  aria-label={gradeName(g)}
                  onClick={() => setGrade(g)}
                  className={`h-11 min-w-11 rounded-full border px-3 text-base font-semibold transition-colors ${grade === g ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/50 hover:bg-muted"}`}
                >
                  {gradeLabel(g)}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-semibold">What do you want help with?</legend>
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Subject">
              {SUBJECTS.map(({ id, icon: Icon, blurb }) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={subject === id}
                  onClick={() => setSubject(id)}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${subject === id ? "border-primary bg-primary/10" : "hover:border-primary/40 hover:bg-muted/60"}`}
                >
                  <Icon className={`mt-0.5 h-6 w-6 shrink-0 ${subject === id ? "text-primary" : "text-muted-foreground"}`} />
                  <span>
                    <span className="block text-base font-semibold">{SUBJECT_LABELS[id]}</span>
                    <span className="block text-sm text-muted-foreground">{blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-semibold">What do you like? <span className="font-normal text-muted-foreground">(pick up to 3, optional)</span></legend>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={likes.includes(i)}
                  onClick={() => toggleLike(i)}
                  className={`rounded-full border px-3 py-1.5 text-sm capitalize transition-colors ${likes.includes(i) ? "border-primary bg-primary/15 text-foreground" : "text-foreground/80 hover:border-primary/40 hover:bg-muted"}`}
                >
                  {i}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Your tutor uses these to make up problems and stories you'll enjoy.</p>
          </fieldset>

          <div className="mt-6">
            <label htmlFor="tutor-input" className="mb-2 block text-sm font-semibold">What are you working on?</label>
            <Textarea
              id="tutor-input"
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, KID_TUTOR_LIMITS.startChars))}
              placeholder={current.placeholder}
              rows={4}
              className="text-base"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <Camera className="mr-1.5 h-4 w-4" /> Photo of homework
              </Button>
              {dictation.supported && (
                <Button
                  type="button"
                  variant={dictation.listening ? "default" : "outline"}
                  size="sm"
                  onClick={() => { if (dictation.listening) dictation.stop(); else { before.current = text; dictation.start(); } }}
                  aria-pressed={dictation.listening}
                >
                  {dictation.listening ? <MicOff className="mr-1.5 h-4 w-4" /> : <Mic className="mr-1.5 h-4 w-4" />}
                  {dictation.listening ? "Stop" : "Say it"}
                </Button>
              )}
              {image && (
                <span className="inline-flex items-center gap-2 rounded-lg border bg-muted/40 p-1 pr-2 text-sm">
                  <img src={image} alt="Your homework photo" className="h-10 w-10 rounded object-cover" />
                  Photo added
                  <button onClick={() => setImage(null)} aria-label="Remove photo" className="rounded p-0.5 hover:bg-muted"><X className="h-4 w-4" /></button>
                </span>
              )}
            </div>
            {dictation.error && <p className="mt-2 text-sm text-destructive">{dictation.error}</p>}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" className="text-base" disabled={busy || !hasInput} onClick={() => start(false)}>
              {busy ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : null}
              Help me with this
            </Button>
            <Button size="lg" variant="outline" className="text-base" disabled={busy} onClick={() => start(true)}>
              <Sparkles className="mr-2 h-5 w-5" />
              Pick one for me
            </Button>
          </div>
          {busy && <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">Getting your problem ready. The tutor is working it out first so it can help you…</p>}
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          {lessonOffer && (
            <p className="mt-2 text-sm">
              Want to learn about it instead?{" "}
              <Link href={`/topics?topic=${encodeURIComponent(lessonOffer)}`} className="font-medium text-primary underline underline-offset-4">
                Get a lesson on "{lessonOffer}"
              </Link>
            </p>
          )}
          <p className="mt-4 text-xs text-muted-foreground">Please don't type your name, school or other personal details. Photos are read once and not kept.</p>
        </div>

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
      </main>
      <Footer />
    </div>
  );
}
