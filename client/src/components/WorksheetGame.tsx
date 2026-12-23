import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Check, Delete, X } from "lucide-react";
import BasicsCard, { Creature } from "@/components/BasicsCard";
import MathText from "@/components/MathText";
import WorksheetArt from "@/components/WorksheetArt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { growCard, growthOf, readyToGrow, useCards, winCard } from "@/lib/cards";
import { cn } from "@/lib/utils";
import { CREATURES } from "@shared/worksheets-data/cards";
import { GROW_PASS, GROW_QUESTIONS, GROWN_FACTS, growthNote, type Form } from "@shared/worksheets-data/grow";
import { ROUND, TYPE_LIKE, keysFor, makeRound, mark, starsFor, type PlayQuestion } from "@shared/worksheets-data/play";
import { relatedWorksheets, remake, worksheetTopic, type Worksheet } from "@shared/worksheets";

/**
 * A worksheet as a ten-question game. No timer and no account. The first try
 * counts for the score; a typed answer gets a hint and a second try. 7 right
 * wins the sheet's card. `grow` is the short check, days later, that helps a
 * creature grow (shared/worksheets-data/grow.ts).
 */
type Result = { right: boolean; given: string };

function Keypad({ keys, onKey }: { keys: string[]; onKey: (k: string) => void }) {
  return (
    <div className="mx-auto mt-4 grid max-w-xs grid-cols-3 gap-2 lg:hidden" aria-label="Number keys" role="group">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", ...keys, "0", "⌫"].map((k) => (
        <Button key={k} type="button" variant="outline" className="h-12 text-lg" onClick={() => onKey(k)} aria-label={k === "⌫" ? "Delete" : k}>
          {k === "⌫" ? <Delete className="h-5 w-5" /> : k}
        </Button>
      ))}
    </div>
  );
}

function Score({ results, at, of }: { results: Result[]; at: number; of: number }) {
  return (
    <ol className="flex flex-1 gap-1" aria-label={`Question ${Math.min(at + 1, of)} of ${of}. ${results.filter((r) => r.right).length} right so far.`}>
      {Array.from({ length: of }, (_, i) => (
        <li key={i} aria-hidden className={cn("flex h-5 flex-1 items-center justify-center rounded-full", results[i] ? (results[i].right ? "bg-success text-success-foreground" : "bg-muted-foreground/40 text-background") : i === at ? "border-2 border-primary" : "bg-muted")}>
          {results[i] && (results[i].right ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />)}
        </li>
      ))}
    </ol>
  );
}

function Missed({ qs, results }: { qs: PlayQuestion[]; results: Result[] }) {
  const missed = qs.map((q, i) => ({ q, r: results[i] })).filter((x) => !x.r.right);
  if (!missed.length) return null;
  return (
    <section className="mt-12 text-left">
      <h2 className="text-xl font-semibold">Worth another look</h2>
      <ul className="mt-3 divide-y rounded-card border border-card-border bg-card">
        {missed.map(({ q, r }) => (
          <li key={q.q} className="p-4">
            <p><MathText>{q.q}</MathText></p>
            <p className="mt-1 text-sm text-muted-foreground">You said <MathText>{r.given}</MathText>. The answer is <strong className="text-foreground"><MathText>{q.a}</MathText></strong>.</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The end of a growing check: the creature changes in front of you, or is ready again tomorrow. */
function Grown({ w, qs, results }: { w: Worksheet; qs: PlayQuestion[]; results: Result[] }) {
  const score = results.filter((r) => r.right).length;
  const before = useRef<Form>(growthOf(w.slug)?.form ?? 1);
  const [grew, setGrew] = useState<boolean | null>(null);
  useCards();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const r = growCard(w.slug, score); if (r) setGrew(r.grew); title.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  const { name } = CREATURES[w.slug], now = growthOf(w.slug);
  const form = now?.form ?? 1;
  return (
    <div className="mx-auto max-w-lg text-center" data-testid="grow-finish">
      <h1 ref={title} tabIndex={-1} className="font-display text-3xl outline-none sm:text-5xl">{grew ? form === 3 ? `${name} is fully grown!` : `${name} grew!` : "Nearly there"}</h1>
      <p className="mt-3 text-lg" data-testid="text-grow-result">
        {score} out of {qs.length}. {grew ? "You remembered, and that is what makes it grow." : `${GROW_PASS} right helps ${name} grow. It will be ready again tomorrow.`}
      </p>
      <div className="relative mx-auto mt-6 aspect-square w-60 rounded-card bg-paper p-4">
        {grew && <div aria-hidden className="absolute inset-4 motion-safe:animate-out motion-safe:fade-out motion-safe:zoom-out-75 motion-safe:fill-mode-forwards motion-safe:duration-700 motion-reduce:hidden"><Creature slug={w.slug} form={before.current} /></div>}
        <div key={form} className={cn("h-full", grew && "motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-50 motion-safe:fill-mode-both motion-safe:delay-500 motion-safe:duration-700")}><Creature slug={w.slug} form={form} /></div>
      </div>
      {grew && form > 1 && <p className="mx-auto mt-4 max-w-sm"><strong>{name} says:</strong> {GROWN_FACTS[w.slug][form - 2]}</p>}
      {grew && now?.due != null && <p className="mt-2 text-sm text-muted-foreground">{growthNote(now, Date.now())}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button className="h-11" asChild><Link href="/cards" onClick={() => window.scrollTo(0, 0)}>See all your cards</Link></Button>
        <Button variant="outline" className="h-11" asChild><a href="#play" onClick={() => window.scrollTo(0, 0)} data-testid="button-practise">Practice this skill</a></Button>
      </div>
      <Missed qs={qs} results={results} />
    </div>
  );
}

function Finish({ w, qs, results, again, exit }: { w: Worksheet; qs: PlayQuestion[]; results: Result[]; again: () => void; exit: () => void }) {
  const score = results.filter((r) => r.right).length;
  const stars = starsFor(score);
  const [news, setNews] = useState<"new" | "better" | "same">("same");
  const cards = useCards();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (stars) setNews(winCard(w.slug, stars)); title.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  const best = cards[w.slug] ?? 0;
  const growth = growthOf(w.slug);
  const next = relatedWorksheets(w).filter((o) => o.group === w.group).find((o) => !cards[o.slug]) ?? relatedWorksheets(w)[0];
  const { name } = CREATURES[w.slug];
  const line = news === "new" ? `You won ${name}!` : news === "better" ? `${name} has ${stars} stars now.` : best ? `${name} is already yours.` : `${7 - score} more right wins this card.`;
  return (
    <div className="mx-auto max-w-lg text-center" data-testid="game-finish">
      <h1 ref={title} tabIndex={-1} className="font-display text-3xl outline-none sm:text-5xl">{score} out of {ROUND}</h1>
      <p className="mt-3 text-lg" data-testid="text-card-result">{line}</p>
      <BasicsCard worksheet={w} stars={best as 0 | 1 | 2 | 3} form={growth?.form} note={growth ? growthNote(growth, Date.now()) : undefined} className="mx-auto mt-6 w-60 text-left motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90 motion-safe:duration-300" />
      <p className="mt-4 text-sm text-muted-foreground">7 right wins the card. 9 adds a star, and all 10 turns it gold. Cards are saved on this device only.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button className="h-11" onClick={again} data-testid="button-play-again">Play again with new questions</Button>
        <Button variant="outline" className="h-11" asChild><Link href="/cards" onClick={() => window.scrollTo(0, 0)}>See all your cards</Link></Button>
      </div>
      <Missed qs={qs} results={results} />
      <p className="mt-8 text-sm">
        <Link href={`/worksheets/${next.slug}#play`} onClick={() => window.scrollTo(0, 0)} className="font-medium text-primary underline underline-offset-4">Next: {worksheetTopic(next)}</Link>
        {" · "}<button type="button" onClick={exit} className="font-medium text-primary underline underline-offset-4">Back to the worksheet</button>
      </p>
    </div>
  );
}

export default function WorksheetGame({ worksheet: w, exit, grow = false }: { worksheet: Worksheet; exit: () => void; grow?: boolean }) {
  // Decided once: growing makes the creature "not ready" while this screen is still open.
  const [growing] = useState(() => grow && readyToGrow(w.slug));
  // A new set each round, never the printed page's own numbers (version 0).
  const [version, setVersion] = useState(() => 1 + Math.floor(Math.random() * 1e6));
  const qs = useMemo(() => makeRound(remake(w, version), version, () => remake(w, version + 1e6), growing ? GROW_QUESTIONS : ROUND), [w, version, growing]);
  const keys = useMemo(() => keysFor(qs), [qs]);
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [value, setValue] = useState("");
  const [tries, setTries] = useState(0);
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null), next = useRef<HTMLButtonElement>(null), title = useRef<HTMLHeadingElement>(null);
  const q = qs[at], result = results[at], started = useRef(false);

  // Touch screens use our keys, so the phone keyboard doesn't cover the picture.
  const touch = useMemo(() => window.matchMedia?.("(pointer: coarse)").matches ?? false, []);
  useEffect(() => {
    if (!started.current) { started.current = true; if (!touch) input.current?.focus(); return; }
    if (result) next.current?.focus();
    else if (q?.kind === "type") input.current?.focus({ preventScroll: true });
    else title.current?.focus({ preventScroll: true });
  }, [at, result, version]);

  const restart = () => { setVersion((v) => v + 1); setAt(0); setResults([]); setValue(""); setTries(0); setNote(""); window.scrollTo(0, 0); };
  if (at >= qs.length && growing) return <Grown w={w} qs={qs} results={results} />;
  if (at >= qs.length) return <Finish key={version} w={w} qs={qs} results={results} again={restart} exit={exit} />;

  const answer = (given: string) => {
    if (result) return;
    const m = mark(q, given);
    if (m === "unreadable") return setNote(q.kind === "type" ? TYPE_LIKE[q.form] : "");
    if (m === "simplify") return setNote("Right amount. Now write it in simplest form.");
    if (m === "wrong" && q.kind === "type" && tries === 0) {
      setTries(1);
      return setNote("Not quite. Have one more try.");
    }
    setNote("");
    setResults([...results, { right: m === "right" && tries === 0, given }]);
  };
  const go = () => { setAt(at + 1); setValue(""); setTries(0); setNote(""); };
  const key = (k: string) => { if (!result) { setNote(""); setValue((v) => (k === "⌫" ? v.slice(0, -1) : (v + k).slice(0, 14))); } };
  const gotIt = result && mark(q, result.given) === "right";

  return (
    <div className="mx-auto max-w-lg" data-testid="worksheet-game">
      <div className="flex items-center gap-4">
        <Score results={results} at={at} of={qs.length} />
        <Button variant="ghost" className="h-11" onClick={exit}>Stop</Button>
      </div>
      {growing && at === 0 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <div className="h-20 w-20 shrink-0 rounded-control bg-paper p-1"><Creature slug={w.slug} form={growthOf(w.slug)?.form} /></div>
          <p data-testid="text-grow-intro"><strong>{CREATURES[w.slug].name} is ready to grow!</strong><br />Get {GROW_PASS} of {GROW_QUESTIONS} right to help it.</p>
        </div>
      )}
      <div key={`${version}-${at}`} className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
        {q.art && <div className="mt-8 flex justify-center [&_svg]:w-full [&_svg]:max-w-xs [&_svg]:max-h-60"><WorksheetArt art={q.art} /></div>}
        <h1 ref={title} tabIndex={-1} className="mt-8 text-balance text-center text-xl font-semibold outline-none" data-testid="text-question"><MathText>{q.q.replace(/ = \?$/, " =")}</MathText></h1>
        {q.kind === "choice" ? (
          <div className={cn("mt-8 grid gap-3", q.choices.every((c) => c.length < 13) && "grid-cols-2", q.choices.length === 3 && q.choices.every((c) => c.length < 8) && "grid-cols-3")}>
            {q.choices.map((c) => {
              const right = result && c === q.right, wrong = result && !right && c === result.given;
              return (
                <Button key={c} variant="outline" disabled={!!result} onClick={() => answer(c)} data-testid="button-choice"
                  className={cn("h-auto min-h-12 whitespace-normal py-3 text-lg disabled:opacity-100", right && "border-success bg-success/15", wrong && "border-destructive bg-destructive/10", result && !right && !wrong && "disabled:opacity-50")}>
                  {right && <Check className="mr-2 h-5 w-5 shrink-0" />}{wrong && <X className="mr-2 h-5 w-5 shrink-0" />}<span><MathText>{c}</MathText></span>
                </Button>
              );
            })}
          </div>
        ) : (
          <form className="mt-8" onSubmit={(e) => { e.preventDefault(); answer(value); }}>
            <div className="flex items-center justify-center gap-2 text-lg">
              {q.before && <span>{q.before}</span>}
              <Input ref={input} value={value} onChange={(e) => { setNote(""); setValue(e.target.value); }} inputMode={touch ? "none" : undefined} readOnly={!!result} maxLength={24}
                aria-label="Your answer" aria-describedby="game-note" autoComplete="off" autoCapitalize="off" className="h-12 w-36 bg-card text-center text-xl" data-testid="input-answer" />
              {q.after && <span>{q.after}</span>}
            </div>
            {!result && (
              <>
                <Keypad keys={keys} onKey={key} />
                <div className="mt-4 text-center"><Button type="submit" className="h-12 px-8" data-testid="button-check">Check</Button></div>
              </>
            )}
          </form>
        )}
        <div id="game-note" aria-live="polite" className="mt-6 text-center">
          {note && <p className="font-medium">{note}</p>}
          {tries > 0 && !result && (
            <ul className="mx-auto mt-2 max-w-md list-disc rounded-card bg-muted p-4 pl-8 text-left text-sm">{w.steps.map((s) => <li key={s}>{s}</li>)}</ul>
          )}
          {result && (
            <p className="flex items-center justify-center gap-2 text-lg font-semibold" data-testid="text-feedback">
              {gotIt ? <><Check className="h-5 w-5 text-success" /> {result.right ? "Right!" : "Got it that time."}</> : <span>The answer is <MathText>{q.a}</MathText></span>}
            </p>
          )}
        </div>
        {result && <div className="mt-4 text-center"><Button ref={next} className="h-12 px-8" onClick={go} data-testid="button-next">{at + 1 < qs.length ? "Next" : growing ? "See what happens" : "See your score"}</Button></div>}
      </div>
    </div>
  );
}
