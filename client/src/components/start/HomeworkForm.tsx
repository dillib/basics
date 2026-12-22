import { useRef, useState } from "react";
import { useLocation } from "wouter";
import { Atom, BookOpen, Calculator, Camera, Globe2, Loader2, Mic, MicOff, PencilLine, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { GRADES, KID_TUTOR_LIMITS, SUBJECT_LABELS, gradeLabel, gradeName, type Grade, type Subject } from "@shared/kid-tutor";
import { loadHomeworkPrefs, startSession } from "@/lib/kidTutorSessions";
import { fileToDataUrl, shrinkImage } from "@/lib/pasteContent";
import { useDictation } from "@/lib/speech";

const SUBJECTS: { id: Subject; icon: typeof Calculator }[] = [
  { id: "math", icon: Calculator },
  { id: "science", icon: Atom },
  { id: "reading", icon: BookOpen },
  { id: "writing", icon: PencilLine },
  { id: "social_studies", icon: Globe2 },
];

/** Homework help start form, used on /homework and the home page. */
export default function HomeworkForm() {
  const [, setLocation] = useLocation();
  const [prefs] = useState(loadHomeworkPrefs);
  const [grade, setGrade] = useState<Grade>(prefs.grade ?? 5);
  const [subject, setSubject] = useState<Subject>(prefs.subject ?? "math");
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const before = useRef("");
  const dictation = useDictation((spoken, final) => {
    setText(`${before.current}${before.current ? " " : ""}${spoken}`.slice(0, KID_TUTOR_LIMITS.startChars));
    if (final) before.current = "";
  });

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
    try {
      const s = await startSession({ subject, grade, text, mode: "homework", ...(image ? { image } : {}) });
      setLocation(`/tutor/${s.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      {image ? (
        <div className="flex items-center gap-4 rounded-xl border bg-muted/30 p-3">
          <img src={image} alt="Your homework" className="h-24 w-24 rounded-lg object-cover" />
          <div className="flex-1">
            <p className="font-semibold">Homework photo added</p>
            <p className="text-sm text-muted-foreground">We'll start with the first problem and go through the rest one by one.</p>
          </div>
          <button onClick={() => setImage(null)} aria-label="Remove photo" className="rounded-md p-1.5 hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 px-4 py-8 text-center transition-colors hover:border-primary hover:bg-primary/10"
        >
          <Camera className="h-8 w-8 text-primary" />
          <span className="text-lg font-semibold">Take or upload a photo of your homework</span>
          <span className="text-sm text-muted-foreground">A worksheet, a textbook page or your notebook</span>
        </button>
      )}

      <div className="mt-5">
        <label htmlFor="homework-input" className="mb-2 block text-sm font-semibold">{image ? "Anything to add? (optional)" : "Or type the question"}</label>
        <div className="relative">
          <Textarea
            id="homework-input"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, KID_TUTOR_LIMITS.startChars))}
            placeholder={image ? "Like: I'm stuck on number 3" : "Paste or type your homework question here."}
            rows={3}
            className="pr-12 text-base"
          />
          {dictation.supported && (
            <button
              type="button"
              onClick={() => { if (dictation.listening) dictation.stop(); else { before.current = text; dictation.start(); } }}
              aria-pressed={dictation.listening}
              aria-label={dictation.listening ? "Stop listening" : "Say your question"}
              className={`absolute right-2 top-2 rounded-md p-2 ${dictation.listening ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              {dictation.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
        </div>
        {dictation.error && <p className="mt-2 text-sm text-destructive">{dictation.error}</p>}
      </div>

      <fieldset className="mt-6">
        <legend className="mb-2 text-sm font-semibold">Subject</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Subject">
          {SUBJECTS.map(({ id, icon: Icon }) => (
            <button
              key={id}
              role="radio"
              aria-checked={subject === id}
              onClick={() => setSubject(id)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${subject === id ? "border-primary bg-primary/10 text-foreground" : "text-foreground/80 hover:border-primary/40 hover:bg-muted"}`}
            >
              <Icon className={`h-4 w-4 ${subject === id ? "text-primary" : "text-muted-foreground"}`} /> {SUBJECT_LABELS[id]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-6">
        <legend className="mb-2 text-sm font-semibold">Grade</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Grade">
          {GRADES.map((g) => (
            <button
              key={g}
              role="radio"
              aria-checked={grade === g}
              aria-label={gradeName(g)}
              onClick={() => setGrade(g)}
              className={`h-10 min-w-10 rounded-full border px-2.5 text-sm font-semibold transition-colors ${grade === g ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/50 hover:bg-muted"}`}
            >
              {gradeLabel(g)}
            </button>
          ))}
        </div>
      </fieldset>

      <Button size="lg" className="mt-7 w-full text-base sm:w-auto" disabled={busy || (!text.trim() && !image)} onClick={start}>
        {busy && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
        Help me with my homework
      </Button>
      {!busy && !text.trim() && !image && <p className="mt-2 text-sm text-muted-foreground">Add a photo or type a question first.</p>}
      {busy && <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">Reading your homework and working out the first problem, so your tutor can guide you…</p>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <p className="mt-4 text-xs text-muted-foreground">Please don't include your name, school or other personal details. Photos are read once and not kept.</p>
    </div>
  );
}
