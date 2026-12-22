import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { BookOpen, Calculator, Camera, Mic, MicOff, PencilLine, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { KID_GRADES, INTERESTS, KID_TUTOR_LIMITS, MAX_LIKES, toggleLike, SUBJECT_LABELS, type Interest, gradeLabel, gradeName, type Grade, type Subject } from "@shared/kid-tutor";
import { loadPrefs, savePrefs, startSession } from "@/lib/kidTutorSessions";
import { fileToDataUrl, shrinkImage } from "@/lib/pasteContent";
import { useDictation } from "@/lib/speech";

/** "own": they brought something to work on. "made": the tutor makes one up, and only then do likes matter. */
type Start = "own" | "made";

const SUBJECTS: {
  id: Subject; icon: typeof Calculator; blurb: string;
  own: string; made: string;
  ask: string; placeholder: string; needs: string;
  about: string; make: string;
}[] = [
  {
    id: "math", icon: Calculator, blurb: "Work through problems, step by step",
    own: "I have a math problem", made: "Give me one to practice",
    ask: "What's the problem?", placeholder: "Type a math problem, like: Sam has 23 stickers and gives away 8. How many are left?", needs: "Type a problem or add a photo first.",
    about: "What should your problem be about?", make: "Make my problem",
  },
  {
    id: "reading", icon: BookOpen, blurb: "Read a story and understand it",
    own: "I have something to read", made: "Give me a story",
    ask: "What are you reading?", placeholder: "Type or paste the page you're reading.", needs: "Add some text or a photo of the page first.",
    about: "What should your story be about?", make: "Make my story",
  },
  {
    id: "writing", icon: PencilLine, blurb: "Plan, write and make it better",
    own: "I have something to write", made: "Give me an idea",
    ask: "What do you need to write?", placeholder: "Like: a paragraph about my favorite animal.", needs: "Say what you need to write or add a photo first.",
    about: "What should your idea be about?", make: "Get my idea",
  },
];

/** Likes shown before "More". */
const LIKES_SHOWN = 6;

/** Kids' tutor start form, used on /tutor and the home page. */
export default function TutorForm({ resetKey = 0 }: { resetKey?: number }) {
  const [, setLocation] = useLocation();
  const [prefs] = useState(loadPrefs);
  const [grade, setGrade] = useState<Grade>(prefs.grade !== undefined && prefs.grade <= 8 ? prefs.grade : 3);
  const [subject, setSubject] = useState<Subject>(SUBJECTS.some((x) => x.id === prefs.subject) ? prefs.subject! : "math");
  const [likes, setLikes] = useState<Interest[]>(prefs.interests ?? []);
  // "Forget all of this" on /tutor clears saved likes too.
  useEffect(() => { if (resetKey) setLikes([]); }, [resetKey]);
  const [how, setHow] = useState<Start>("own");
  const [allLikes, setAllLikes] = useState(false);
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What they typed, when it wasn't a problem: offer a lesson on it instead. */
  const [lessonOffer, setLessonOffer] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const before = useRef("");
  const dictation = useDictation((spoken, final) => {
    setText(`${before.current}${before.current ? " " : ""}${spoken}`.slice(0, KID_TUTOR_LIMITS.startChars));
    if (final) before.current = "";
  });

  function pickLike(i: Interest) {
    const next = toggleLike(likes, i);
    setLikes(next);
    savePrefs({ interests: next });
  }

  function pickStart(next: Start) {
    if (dictation.listening) dictation.stop();
    setHow(next);
    setError(null);
    setLessonOffer(null);
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    try {
      setImage(await shrinkImage(await fileToDataUrl(file), KID_TUTOR_LIMITS.maxImageSide));
    } catch {
      setError("That photo couldn't be read. Try another one.");
    }
  }

  async function start() {
    setBusy(true);
    setError(null);
    setLessonOffer(null);
    try {
      const s = await startSession({ subject, grade, ...(how === "made" ? {} : { text, ...(image ? { image } : {}) }) });
      setLocation(`/tutor/${s.id}`);
    } catch (e) {
      setError((e as Error).message);
      if ((e as { code?: string }).code === "not_problem" && text.trim()) setLessonOffer(text.trim().slice(0, 100));
      setBusy(false);
    }
  }

  const current = SUBJECTS.find((s) => s.id === subject)!;
  const hasInput = !!text.trim() || !!image;
  const likesFull = likes.length >= MAX_LIKES;
  const shownLikes = allLikes ? INTERESTS : INTERESTS.filter((x, n) => n < LIKES_SHOWN || likes.includes(x));

  return (
    <div className="rounded-card border border-card-border bg-card p-4 sm:p-6">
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
        <legend className="mb-2 text-sm font-semibold">How do you want to start?</legend>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="How to start">
          {(["own", "made"] as const).map((h) => (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={how === h}
              onClick={() => pickStart(h)}
              disabled={busy}
              className={`min-h-12 rounded-control border px-4 py-2 text-left text-base font-medium transition-colors ${how === h ? "border-primary bg-primary/10" : "hover:border-primary/40 hover:bg-muted/60"}`}
              data-testid={`tutor-start-${h}`}
            >
              {current[h]}
            </button>
          ))}
        </div>
      </fieldset>

      {how === "own" ? (
        <div className="mt-6">
          <label htmlFor="tutor-input" className="mb-2 block text-sm font-semibold">{current.ask}</label>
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
              <Camera className="mr-1.5 h-4 w-4" /> Add a photo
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
                <img src={image} alt="Your photo" className="h-10 w-10 rounded object-cover" />
                Photo added
                <button onClick={() => setImage(null)} aria-label="Remove photo" className="rounded p-0.5 hover:bg-muted"><X className="h-4 w-4" /></button>
              </span>
            )}
          </div>
          {dictation.error && <p className="mt-2 text-sm text-destructive">{dictation.error}</p>}
        </div>
      ) : (
        <fieldset className="mt-6">
          <legend className="mb-2 text-sm font-semibold">{current.about} <span className="font-normal text-muted-foreground">(optional)</span></legend>
          <div className="flex flex-wrap gap-2">
            {shownLikes.map((i) => {
              const on = likes.includes(i);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on}
                  disabled={busy || (likesFull && !on)}
                  onClick={() => pickLike(i)}
                  className={`min-h-11 rounded-full border px-4 text-sm transition-colors disabled:opacity-50 sm:min-h-9 ${on ? "border-primary bg-primary/15 text-foreground" : "text-foreground/80 hover:border-primary/40 hover:bg-muted"}`}
                >
                  <span className="inline-block first-letter:uppercase">{i}</span>
                </button>
              );
            })}
            {!allLikes && shownLikes.length < INTERESTS.length && (
              <button type="button" onClick={() => setAllLikes(true)} className="min-h-11 rounded-full px-3 text-sm font-medium underline underline-offset-4 sm:min-h-9" data-testid="tutor-more-likes">
                More
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
            {likesFull ? `That's ${MAX_LIKES}. Tap one to take it off.` : likes.length ? `Pick up to ${MAX_LIKES}. We'll use one of them.` : `Pick up to ${MAX_LIKES}, or skip this and we'll choose.`}
          </p>
        </fieldset>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button size="lg" className="min-h-12 text-base" loading={busy} disabled={how === "own" && !hasInput} onClick={start} data-testid="button-tutor-start">
          {how === "own" ? "Help me with this" : current.make}
        </Button>
        {how === "own" && !hasInput && <p className="text-sm text-muted-foreground">{current.needs}</p>}
      </div>
      {busy && <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">Getting it ready. Your tutor works it out first so it can help you…</p>}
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
  );
}
