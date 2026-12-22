import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { ArrowLeft, ArrowRight, Loader2, Mic, MicOff, PartyPopper, RotateCcw, Send, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KID_TUTOR_LIMITS, SUBJECT_LABELS, gradeName, nextDifficulty, type ClientTutorSession, type TutorMessage } from "@shared/kid-tutor";
import { getSession, loadPrefs, nextProblem, rememberFinished, savePrefs, sendMessage, startSession } from "@/lib/kidTutorSessions";
import { canSpeak, speak, stopSpeaking, useDictation } from "@/lib/speech";
import { useAppConfig } from "@/hooks/useAppConfig";
import ParentSummary from "./ParentSummary";

const QUICK = ["I'm stuck", "Can you say it another way?", "Why does that work?"];

/** /tutor/:id: the one-on-one session. */
export default function TutorSession() {
  const { parentSummaryEmail } = useAppConfig();
  const [, params] = useRoute("/tutor/:id");
  const [, setLocation] = useLocation();
  const id = params?.id ?? "";
  const [s, setS] = useState<ClientTutorSession | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [readAloud, setReadAloud] = useState<boolean | null>(null);
  const spoken = useRef(0);
  const home = s?.mode === "homework" ? "/homework" : "/tutor";
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const before = useRef("");
  const dictation = useDictation((text, final) => {
    setDraft(`${before.current}${before.current ? " " : ""}${text}`.slice(0, KID_TUTOR_LIMITS.messageChars));
    if (final) before.current = "";
  });

  useEffect(() => {
    let live = true;
    setS(null);
    setLoadError(null);
    setReadAloud(null); // re-decide (and read the opening) for each new session
    getSession(id).then((x) => { if (live) setS(x); }).catch((e) => { if (live) setLoadError((e as Error).message); });
    return () => { live = false; stopSpeaking(); };
  }, [id]);

  // Read-aloud: on by default for K-2 (pre-readers), remembered after that.
  useEffect(() => {
    if (s && readAloud === null) {
      setReadAloud(canSpeak() && (loadPrefs().readAloud ?? s.grade <= 2));
      // A fresh session reads its opening; a reloaded one doesn't replay the transcript.
      spoken.current = s.messages.length === 1 ? 0 : s.messages.length;
    }
  }, [s, readAloud]);

  useEffect(() => {
    if (!s || !readAloud) return;
    const fresh = s.messages.slice(spoken.current).filter((m) => m.role === "tutor");
    spoken.current = s.messages.length;
    if (fresh.length) speak(fresh.map((m) => m.text).join(" "), { slow: s.grade <= 2 });
  }, [s, readAloud]);

  // Remember how it went, so the tutor can pick up from here next time.
  useEffect(() => {
    if (s?.status === "done" && s.effort) rememberFinished({ id: s.id, subject: s.subject, skill: s.skill, effort: s.effort });
  }, [s?.id, s?.status, s?.effort]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [s?.messages.length, pending]);

  async function send(text: string) {
    const t = text.trim();
    if (!t || !s || pending) return;
    dictation.stop();
    setPending(t);
    setDraft("");
    setError(null);
    try {
      setS(await sendMessage(s.id, t));
    } catch (e) {
      setError((e as Error).message);
      setDraft(t);
    } finally {
      setPending(null);
      inputRef.current?.focus();
    }
  }

  async function nextOnSheet() {
    if (!s) return;
    setStarting(true);
    setError(null);
    try {
      setLocation(`/tutor/${(await nextProblem(s.id)).id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  async function another(sameSkill: boolean) {
    if (!s) return;
    if (!sameSkill) return setLocation(home);
    setStarting(true);
    setError(null);
    try {
      const next = await startSession({ subject: s.subject, grade: s.grade, mode: s.mode, skill: s.skill, difficulty: s.effort ? nextDifficulty(s.effort) : "same" });
      setLocation(`/tutor/${next.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStarting(false);
    }
  }

  function toggleRead() {
    const next = !readAloud;
    setReadAloud(next);
    savePrefs({ readAloud: next });
    if (!next) stopSpeaking();
  }

  if (loadError) {
    return (
      <main className="container mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="mb-6 text-lg">{loadError}</p>
        <Button asChild><Link href={home}>Start a new one</Link></Button>
      </main>
    );
  }
  if (!s) {
    return <div className="flex min-h-[60vh] items-center justify-center" aria-busy="true"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  const big = s.grade <= 2;
  const messages: TutorMessage[] = pending ? [...s.messages, { role: "child", text: pending }] : s.messages;

  return (
    <main className="container mx-auto flex max-w-3xl flex-col px-4 pb-6 pt-6">
      <div className="mb-4 flex items-center gap-2">
        <Link href={home} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> {s.mode === "homework" ? "Homework help" : "Tutor"}
        </Link>
        <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">{SUBJECT_LABELS[s.subject]} · {gradeName(s.grade)}</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-1" role="img" aria-label={`Step ${Math.min(s.stepsDone + 1, s.steps)} of ${s.steps}`}>
            {Array.from({ length: s.steps }, (_, i) => (
              <span key={i} className={`h-2.5 w-6 rounded-full ${i < s.stepsDone ? "bg-primary" : i === s.stepsDone && s.status === "active" ? "bg-primary/40" : "bg-muted"}`} />
            ))}
          </div>
          {canSpeak() && (
            <Button variant="ghost" size="icon" onClick={toggleRead} aria-pressed={!!readAloud} aria-label={readAloud ? "Stop reading aloud" : "Read aloud"} title={readAloud ? "Reading aloud" : "Read aloud"}>
              {readAloud ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </Button>
          )}
        </div>
      </div>

      <section className="mb-4 rounded-2xl border bg-card p-5" aria-label="Problem">
        <div className="mb-2 flex items-start gap-2">
          <h1 className="flex-1 text-lg font-semibold">{s.title}</h1>
          {canSpeak() && (
            <button onClick={() => speak(s.problem, { slow: true })} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Read the problem aloud">
              <Volume2 className="h-5 w-5" />
            </button>
          )}
        </div>
        <p className={`whitespace-pre-wrap leading-relaxed ${big ? "text-2xl" : "text-lg"}`}>{s.problem}</p>
      </section>

      <div className="flex-1 space-y-3" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "child" ? "justify-end" : "justify-start"}`}>
            <div className={`group relative max-w-[85%] rounded-2xl px-4 py-3 ${big ? "text-xl" : "text-base"} leading-relaxed ${m.role === "child" ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border bg-card"}`}>
              {m.text}
              {m.role === "tutor" && canSpeak() && (
                <button onClick={() => speak(m.text, { slow: big })} className="ml-2 inline-flex translate-y-0.5 rounded p-0.5 text-muted-foreground opacity-60 hover:opacity-100" aria-label="Read this aloud">
                  <Volume2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
        {pending && (
          <div className="flex justify-start" aria-label="Tutor is thinking">
            <div className="flex gap-1 rounded-2xl rounded-bl-md border bg-card px-4 py-4">
              {[0, 150, 300].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${d}ms` }} />)}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {s.status === "done" ? (
        <section className="mt-6 rounded-2xl border border-primary/40 bg-primary/5 p-5">
          <p className="mb-1 flex items-center gap-2 text-lg font-semibold"><PartyPopper className="h-5 w-5 text-primary" /> You did it!</p>
          <p className="mb-4 text-sm text-muted-foreground">
            {s.effort === "easy" ? "That was quick. You're ready for a challenge." : s.effort === "hard" ? "That one was tough, and you kept going. That's how your brain gets stronger." : "You worked through it step by step."}
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {s.moreOnSheet > 0 && (
              <Button size="lg" onClick={nextOnSheet} disabled={starting}>
                {starting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ArrowRight className="mr-2 h-5 w-5" />}
                Next problem on your homework ({s.moreOnSheet} left)
              </Button>
            )}
            <Button size="lg" variant={s.moreOnSheet > 0 ? "outline" : "default"} onClick={() => another(true)} disabled={starting}>
              {starting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <RotateCcw className="mr-2 h-5 w-5" />}
              {s.effort === "easy" ? "Try a harder one" : s.effort === "hard" ? "Try one more, a bit easier" : "Another one like this"}
            </Button>
            <Button size="lg" variant="outline" onClick={() => another(false)}>Something new</Button>
          </div>
          {s.recap && (
            <details className="mt-5 rounded-xl border bg-card p-4 text-sm">
              <summary className="cursor-pointer font-semibold">
                For grown-ups: how it went{parentSummaryEmail ? " (and email it to yourself)" : ""}
              </summary>
              <p className="mt-2 text-muted-foreground">{s.recap}</p>
              {parentSummaryEmail && <ParentSummary sessionId={s.id} />}
            </details>
          )}
        </section>
      ) : s.turnsLeft <= 0 ? (
        <section className="mt-6 rounded-2xl border bg-card p-5 text-center">
          <p className="mb-4">That was a long session. Take a little break, then start a fresh one!</p>
          <Button asChild><Link href={home}>Start a new one</Link></Button>
        </section>
      ) : (
        <div className="sticky bottom-0 mt-6 bg-background/95 pb-2 pt-3 backdrop-blur">
          <div className="mb-2 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button key={q} disabled={!!pending} onClick={() => send(q)} className="rounded-full border px-3 py-1.5 text-sm text-foreground/80 hover:border-primary/50 hover:bg-muted disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, KID_TUTOR_LIMITS.messageChars))}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }}
              rows={s.subject === "writing" ? 3 : 1}
              placeholder={dictation.listening ? "Listening…" : s.subject === "writing" ? "Write here…" : "Type your answer…"}
              aria-label="Your answer"
              className={`min-h-12 flex-1 resize-none rounded-xl border bg-card px-4 py-3 ${big ? "text-xl" : "text-base"} focus:outline-none focus:ring-2 focus:ring-primary`}
            />
            {dictation.supported && (
              <Button
                type="button"
                size="icon"
                variant={dictation.listening ? "default" : "outline"}
                className="h-12 w-12 shrink-0 rounded-xl"
                onClick={() => { if (dictation.listening) dictation.stop(); else { before.current = draft; dictation.start(); } }}
                aria-pressed={dictation.listening}
                aria-label={dictation.listening ? "Stop listening" : "Say your answer"}
              >
                {dictation.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </Button>
            )}
            <Button type="submit" size="icon" className="h-12 w-12 shrink-0 rounded-xl" disabled={!draft.trim() || !!pending} aria-label="Send">
              <Send className="h-5 w-5" />
            </Button>
          </form>
          {(error || dictation.error) && <p role="alert" className="mt-2 text-sm text-destructive">{error || dictation.error}</p>}
        </div>
      )}
      {s.status === "done" && error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </main>
  );
}
