import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import MathText, { Blank, hasBlank } from "@/components/MathText";
import WorksheetArt from "@/components/WorksheetArt";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { rng } from "@shared/worksheets-data/core";
import { TYPE_LIKE, keysFor, mark, toQuestion, type PlayQuestion } from "@shared/worksheets-data/play";
import type { Worksheet, WorksheetPart, WorksheetProblem } from "@shared/worksheets";

/**
 * A worksheet's problems. On screen you type or pick each answer and check
 * them all; an answer is only shown for a problem you got wrong twice. On
 * paper the same problems have empty boxes and lines, whatever was typed.
 */
// Whole class names, so Tailwind finds them. Phones get fewer columns; paper always gets them all.
const COLS: Record<WorksheetPart["cols"], string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2 print:grid-cols-2",
  3: "grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 print:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4 print:grid-cols-4",
};
const ROOM = { none: "h-6", line: "h-6", work: "h-9" };

type Entry = { value: string; state?: "right" | "wrong"; note?: string; misses: number; shown?: boolean };
const EMPTY: Entry = { value: "", misses: 0 };
/** `q` is null for a problem a person has to mark ("Why or why not?"). */
type Item = { p: WorksheetProblem; n: number; q: PlayQuestion | null; keys: "numeric" | "decimal" | "text" };

const field = "h-11 rounded-control border bg-card px-2 text-center text-base text-card-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const edge = (s: Entry["state"]) => (s === "right" ? "border-success" : s === "wrong" ? "border-destructive" : "border-muted-foreground/60");

/** Enter moves to the next answer, like filling in a sheet. */
function onEnter(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const all = Array.from(e.currentTarget.form?.querySelectorAll<HTMLElement>("[data-answer]") ?? []);
  all[all.indexOf(e.currentTarget) + 1]?.focus();
}

function Answer({ item: { n, q, keys }, entry, set, inline, narrow }: { item: Item; entry: Entry; set: (v: string) => void; inline?: boolean; narrow?: boolean }) {
  const label = `Answer to problem ${n}`;
  if (q?.kind === "choice") {
    if (q.choices.length <= 3) {
      return (
        <span className="inline-flex flex-wrap gap-2 print:hidden" role="group" aria-label={label}>
          {q.choices.map((c) => (
            <button key={c} type="button" aria-pressed={entry.value === c} onClick={() => set(c)} data-answer
              className={cn("min-h-11 min-w-11 rounded-control border px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", entry.value === c ? "bg-primary text-primary-foreground" : "bg-card text-card-foreground", edge(entry.value === c ? entry.state : undefined))}>
              <MathText>{c}</MathText>
            </button>
          ))}
        </span>
      );
    }
    return (
      <select value={entry.value} onChange={(e) => set(e.target.value)} aria-label={label} data-answer className={cn(field, "max-w-full print:hidden", edge(entry.state))}>
        <option value="">Choose…</option>
        {q.choices.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    );
  }
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2 align-middle print:hidden">
      {!inline && q?.before && <span>{q.before}</span>}
      <input value={entry.value} onChange={(e) => set(e.target.value)} onKeyDown={onEnter} aria-label={label} aria-invalid={entry.state === "wrong" || undefined} data-answer
        inputMode={q ? keys : "text"} maxLength={q ? 24 : 200} autoComplete="off" autoCapitalize="off" enterKeyHint="next"
        className={cn(field, inline ? cn("mx-1", narrow ? "w-12 px-1 sm:w-16" : "w-16") : q ? "w-28" : "w-80 max-w-full text-left", edge(entry.state))} />
      {!inline && q?.after && <span>{q.after}</span>}
    </span>
  );
}

function Problem({ item, part, entry, set, show }: { item: Item; part: WorksheetPart; entry: Entry; set: (v: string) => void; show: () => void }) {
  const { p, n, q } = item;
  const words = p.prompt ?? p.q;
  const inline = hasBlank(words);
  const stacked = p.art?.kind === "stack" || p.art?.kind === "longdiv";
  const answer = <Answer item={item} entry={entry} set={set} inline={inline} narrow={part.cols >= 3} />;
  return (
    <li className="ws-problem flex gap-2" value={n} data-testid={`problem-${n}`}>
      <span className={cn("w-6 shrink-0 text-right text-sm font-semibold text-muted-foreground print:pt-0 print:text-black", inline && !p.art && "pt-3")} aria-hidden>{n}.</span>
      <div className="min-w-0 flex-1">
        {p.art && <><WorksheetArt art={p.art} />{!words && <span className="sr-only">{p.q}</span>}</>}
        {words && <p className={p.art ? "mt-1" : undefined}><MathText blank={inline ? <>{answer}<span className="hidden print:inline"><Blank /></span></> : undefined}>{words}</MathText></p>}
        {!inline && <div className="mt-2 print:hidden">{answer}</div>}
        {/* On paper: room to work, or a line to write on. */}
        {stacked ? <div className="hidden h-8 print:block" aria-hidden /> : (part.room !== "none" || !words) && <div className={cn("mt-1 hidden max-w-md border-b border-black/60 print:block", ROOM[part.room])} aria-hidden />}
        <div className="print:hidden">
          {entry.state === "right" && <p className="mt-1 flex items-center gap-1 text-sm font-medium"><Check className="h-4 w-4 text-success" aria-hidden /> Right</p>}
          {entry.state === "wrong" && !entry.shown && (
            <p className="mt-1 flex flex-wrap items-center gap-x-1 text-sm"><X className="h-4 w-4 text-destructive" aria-hidden /> {entry.note ?? "Try again"}
              {entry.misses >= 2 && <button type="button" onClick={show} className="min-h-11 px-1 font-medium text-primary underline underline-offset-4">Show answer</button>}
            </p>
          )}
          {entry.shown && <p className="mt-1 text-sm">{q ? "Answer" : "Compare with"}: <strong><MathText>{p.a}</MathText></strong></p>}
        </div>
      </div>
    </li>
  );
}

export default function WorksheetProblems({ worksheet: w }: { worksheet: Worksheet }) {
  const parts = useMemo(() => {
    const r = rng(`sheet-${w.slug}`);
    let n = 0;
    return w.parts.map((part) => {
      const qs = part.problems.map((p) => toQuestion(r, p, part.problems));
      // One keyboard for the whole section, so it doesn't hint at any one answer.
      const extra = keysFor(qs.filter((q): q is PlayQuestion => !!q));
      const keys: Item["keys"] = extra.length === 0 ? "numeric" : extra.every((k) => k === ".") ? "decimal" : "text";
      return { part, items: part.problems.map((p, i): Item => ({ p, n: ++n, q: qs[i], keys })) };
    });
  }, [w]);
  const items = parts.flatMap((x) => x.items);
  const [entries, setEntries] = useState<Record<number, Entry>>({});
  const [status, setStatus] = useState("");
  const get = (n: number) => entries[n] ?? EMPTY;
  const put = (n: number, e: Partial<Entry>) => setEntries((all) => ({ ...all, [n]: { ...(all[n] ?? EMPTY), ...e } }));

  const check = () => {
    const next = { ...entries };
    let right = 0, wrong = 0, open = 0, marked = 0;
    for (const { n, q } of items) {
      const e = get(n);
      if (q) marked++;
      if (!e.value.trim()) { if (q) open++; continue; }
      if (!q) { next[n] = { ...e, shown: true }; continue; }
      const m = mark(q, e.value);
      if (m === "right") { right++; next[n] = { ...e, state: "right", note: undefined }; continue; }
      wrong++;
      // Pressing Check again without changing an answer is not another try.
      const note = m === "simplify" ? "Right amount. Write it in simplest form" : m === "unreadable" && q.kind === "type" ? TYPE_LIKE[q.form] : undefined;
      next[n] = { ...e, state: "wrong", note, misses: e.state === "wrong" || m !== "wrong" ? e.misses : e.misses + 1 };
    }
    setEntries(next);
    setStatus(right + wrong === 0 ? "Fill in an answer first, then check."
      : right === marked ? `All ${marked} right. Well done!`
      : `${right} of ${marked} right.${wrong ? ` ${wrong} to try again.` : ""}${open ? ` ${open} still to do.` : ""}`);
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); check(); }} noValidate>
      {parts.map(({ part, items }) => (
        <section key={part.title} className="ws-part mt-6 print:mt-3">
          <h3 className="mb-4 font-semibold print:mb-2">{part.title}</h3>
          <ol className={cn("grid gap-x-6 gap-y-6 print:gap-x-4 print:gap-y-2", COLS[part.cols])}>
            {items.map((item) => (
              <Problem key={item.p.q} item={item} part={part} entry={get(item.n)}
                set={(value) => { put(item.n, { value, state: undefined, note: undefined, shown: false }); setStatus(""); }}
                show={() => put(item.n, { shown: true })} />
            ))}
          </ol>
        </section>
      ))}
      <div className="mt-8 flex flex-wrap items-center gap-4 print:hidden">
        <Button type="submit" className="h-11" data-testid="button-check-answers">Check my answers</Button>
        <p aria-live="polite" className="text-lg font-medium" data-testid="text-sheet-status">{status}</p>
      </div>
    </form>
  );
}
