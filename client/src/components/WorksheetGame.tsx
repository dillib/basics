import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { Check, Delete, X } from "lucide-react";
import BasicsCard from "@/components/BasicsCard";
import MathText from "@/components/MathText";
import WorksheetArt from "@/components/WorksheetArt";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCards, winCard } from "@/lib/cards";
import { cn } from "@/lib/utils";
import { CREATURES } from "@shared/worksheets-data/cards";
import { ROUND, keysFor, makeRound, mark, starsFor, type PlayQuestion } from "@shared/worksheets-data/play";
import { relatedWorksheets, remake, worksheetTopic, type Worksheet } from "@shared/worksheets";

/**
 * A worksheet as a ten-question game. No timer and no account. The first try
 * counts for the score; a typed answer gets a hint and a second try. 7 right
 * wins the sheet's card.
 */
type Result = { right: boolean; given: string };
const TELL: Record<string, string> = { time: "Type the time like 3:30", pair: "Type it like 2, 5", ratio: "Type it like 2:3", remainder: "Type it like 12 R 3", number: "Type your answer" };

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

function Score({ results, at }: { results: Result[]; at: number }) {
  return (
    <ol className="flex flex-1 gap-1" aria-label={`Question ${Math.min(at + 1, ROUND)} of ${ROUND}. ${results.filter((r) => r.right).length} right so far.`}>
      {Array.from({ length: ROUND }, (_, i) => (
        <li key={i} aria-hidden className={cn("flex h-5 flex-1 items-center justify-center rounded-full", results[i] ? (results[i].right ? "bg-success text-success-foreground" : "bg-muted-foreground/40 text-background") : i === at ? "border-2 border-primary" : "bg-muted")}>
          {results[i] && (results[i].right ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />)}
        </li>
      ))}
    </ol>
  );
}

function Finish({ w, qs, results, again, exit }: { w: Worksheet; qs: PlayQuestion[]; results: Result[]; again: () => void; exit: () => void }) {
  const score = results.filter((r) => r.right).length;
  const stars = starsFor(score);
  const [news, setNews] = useState<"new" | "better" | "same">("same");
  const cards = useCards();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (stars) setNews(winCard(w.slug, stars)); title.current?.focus(); }, []);
  const best = cards[w.slug] ?? 0;
  const missed = qs.map((q, i) => ({ q, r: results[i] })).filter((x) => !x.r.right);
  const next = relatedWorksheets(w).filter((o) => o.group === w.group).find((o) => !cards[o.slug]) ?? relatedWorksheets(w)[0];
  const { name } = CREATURES[w.slug];
  const line = news === "new" ? `You won ${name}!` : news === "better" ? `${name} has ${stars} stars now.` : best ? `${name} is already yours.` : `${7 - score} more right wins this card.`;
  return (
    <div className="mx-auto max-w-lg text-center" data-testid="game-finish">
      <h1 ref={title} tabIndex={-1} className="font-display text-3xl outline-none sm:text-5xl">{score} out of {ROUND}</h1>
      <p className="mt-3 text-lg" data-testid="text-card-result">{line}</p>
      <BasicsCard worksheet={w} stars={best as 0 | 1 | 2 | 3} className="mx-auto mt-6 w-60 text-left motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90 motion-safe:duration-300" />
      <p className="mt-4 text-sm text-muted-foreground">7 right wins the card. 9 adds a star, and all 10 turns it gold. Cards are saved on this device only.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button className="h-11" onClick={again} data-testid="button-play-again">Play again with new questions</Button>
        <Button variant="outline" className="h-11" asChild><Link href="/cards" onClick={() => window.scrollTo(0, 0)}>See all your cards</Link></Button>
      </div>
      {missed.length > 0 && (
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
      )}
      <p className="mt-8 text-sm">
        <Link href={`/worksheets/${next.slug}#play`} onClick={() => window.scrollTo(0, 0)} className="font-medium text-primary underline underline-offset-4">Next: {worksheetTopic(next)}</Link>
        {" · "}<button type="button" onClick={exit} className="font-medium text-primary underline underline-offset-4">Back to the worksheet</button>
      </p>
    </div>
  );
}

export default function WorksheetGame({ worksheet: w, exit }: { worksheet: Worksheet; exit: () => void }) {
  // A new set each round, never the printed page's own numbers (version 0).
  const [version, setVersion] = useState(() => 1 + Math.floor(Math.random() * 1e6));
  const qs = useMemo(() => makeRound(remake(w, version), version, () => remake(w, version + 1e6)), [w, version]);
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
  if (at >= qs.length) return <Finish key={version} w={w} qs={qs} results={results} again={restart} exit={exit} />;

  const answer = (given: string) => {
    if (result) return;
    const m = mark(q, given);
    if (m === "unreadable") return setNote(q.kind === "type" ? TELL[q.form] : "");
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
        <Score results={results} at={at} />
        <Button variant="ghost" className="h-11" onClick={exit}>Stop</Button>
      </div>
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
        {result && <div className="mt-4 text-center"><Button ref={next} className="h-12 px-8" onClick={go} data-testid="button-next">{at + 1 === qs.length ? "See your score" : "Next"}</Button></div>}
      </div>
    </div>
  );
}
