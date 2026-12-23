import { Star } from "lucide-react";
import { CREATURES } from "@shared/worksheets-data/cards";
import { FORM_NAMES, GROWN_FACTS, canGrow, type Form } from "@shared/worksheets-data/grow";
import { rng } from "@shared/worksheets-data/core";
import { WORKSHEETS, worksheetTopic, type Worksheet } from "@shared/worksheets";
import { cn } from "@/lib/utils";
import type { Stars } from "@/lib/cards";

/**
 * A Basics card: one of our own creatures, drawn from its worksheet's slug so
 * it always looks the same. No image files, no AI.
 */
const INK = "hsl(var(--ink))", PAPER = "hsl(var(--paper))", GOLD = "hsl(var(--gold))";
const COATS = ["hsl(var(--level-teen))", "hsl(var(--level-kid))", GOLD, "hsl(var(--success))"];
const ink = { stroke: INK, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const BODIES = [
  "M60 34C86 34 94 56 94 78C94 100 80 108 60 108C40 108 26 100 26 78C26 56 34 34 60 34Z", // egg
  "M38 36H82Q94 36 94 48V94Q94 106 82 106H38Q26 106 26 94V48Q26 36 38 36Z", // block
  "M60 30Q66 30 70 37L97 92Q102 106 88 106H32Q18 106 23 92L50 37Q54 30 60 30Z", // peak
  "M24 74C24 46 42 40 60 40C78 40 96 46 96 74V104L84 96L72 106L60 96L48 106L36 96L24 104Z", // ghost
  "M60 32L90 48V88L60 106L30 88V48Z", // hexagon
  "M34 52C34 34 86 34 86 52C102 58 102 100 82 106H38C18 100 18 58 34 52Z", // pear
];

/** Bigger each time it grows. A creature that can't grow yet is drawn at full size. */
const SIZE: Record<Form, number> = { 1: 0.7, 2: 0.86, 3: 0.98 };

/** Growing adds to a creature and never redraws it, so it is always the same one: back spikes and cheeks, then wings and a crown. */
export function Creature({ slug, form }: { slug: string; form?: Form }) {
  const r = rng(`card-${slug}`);
  const i = WORKSHEETS.findIndex((w) => w.slug === slug);
  // Neighbours always differ in coat and shape.
  const coat = COATS[i % COATS.length], body = BODIES[(i * 5 + Math.floor(i / 6)) % BODIES.length];
  const top = r.int(0, 5), arms = r.int(0, 3), feet = r.int(0, 2), eyes = r.pick([1, 2, 2, 2, 3] as const), mouth = r.int(0, 3), spots = r.int(0, 2);
  const look = r.int(-1, 1) * 1.5, size = (eyes === 1 ? 11 : eyes === 3 ? 6 : 8) * (form === 1 ? 1.2 : 1);
  const xs = eyes === 1 ? [60] : eyes === 3 ? [44, 60, 76] : [49, 71];
  const mark = CREATURES[slug].mark;
  const both = (draw: React.ReactNode) => <>{draw}<g transform="translate(120 0) scale(-1 1)">{draw}</g></>;
  return (
    <svg viewBox="0 0 120 124" className="h-full w-full" aria-hidden focusable="false">
      <ellipse cx={60} cy={117} rx={34} ry={4} fill={INK} opacity={0.15} />
      <g transform={form && `translate(60 117) scale(${SIZE[form]}) translate(-60 -117)`}>
      {form === 3 && both(<><path d="M36 74C20 66 6 46 3 18C18 20 24 26 27 32C32 30 36 34 40 46Z" fill={PAPER} {...ink} /><path d="M32 62C24 54 15 40 11 27M37 52C33 46 30 40 27 32" fill="none" {...ink} strokeWidth={2} /></>)}
      {(form ?? 1) > 1 && both(<path d="M48 48L20 44L28 58L15 62L38 72" fill={coat} {...ink} />)}
      {top === 0 && both(<path d="M42 44L30 14L56 36Z" fill={coat} {...ink} />)}
      {top === 1 && both(<><path d="M50 40C48 24 40 20 34 18" fill="none" {...ink} /><circle cx={33} cy={17} r={5} fill={GOLD} {...ink} /></>)}
      {top === 2 && both(<ellipse cx={42} cy={26} rx={8} ry={18} transform="rotate(-14 42 26)" fill={coat} {...ink} />)}
      {top === 3 && <path d="M44 40L48 16L60 32L72 16L76 40Z" fill={GOLD} {...ink} />}
      {top === 4 && <path d="M60 38C52 26 66 24 58 10C74 16 76 28 66 38Z" fill={coat} {...ink} />}
      {top === 5 && both(<circle cx={37} cy={38} r={11} fill={coat} {...ink} />)}
      {arms === 0 && both(<path d="M29 74C16 72 12 60 10 54" fill="none" {...ink} strokeWidth={6} />)}
      {arms === 1 && both(<path d="M28 64C4 50 4 84 28 86Z" fill={coat} {...ink} />)}
      {arms === 2 && both(<path d="M28 80C18 84 14 92 14 98" fill="none" {...ink} strokeWidth={6} />)}
      {arms === 3 && both(<path d="M29 62L8 52L16 68L6 78L28 82Z" fill={coat} {...ink} />)}
      {feet === 0 && both(<ellipse cx={46} cy={110} rx={11} ry={6} fill={coat} {...ink} />)}
      {feet === 1 && both(<path d="M46 102V115H38" fill="none" {...ink} strokeWidth={5} />)}
      <path d={body} fill={coat} {...ink} />
      {feet === 2 && both(<path d="M36 114Q44 102 54 114Z" fill={PAPER} {...ink} />)}
      {(form ?? 1) > 1 && both(<ellipse cx={37} cy={70} rx={5} ry={3.5} fill="hsl(var(--level-kid))" opacity={0.55} />)}
      {spots === 1 && both(<g fill={INK} opacity={0.18}><circle cx={35} cy={76} r={3.5} /><circle cx={38} cy={90} r={2.5} /></g>)}
      {spots === 2 && both(<circle cx={38} cy={71} r={5} fill={PAPER} opacity={0.5} />)}
      {xs.map((x) => (
        <g key={x}>
          <circle cx={x} cy={58} r={size} fill={PAPER} {...ink} strokeWidth={2.5} />
          <circle cx={x + look} cy={59} r={size * 0.5} fill={INK} /><circle cx={x + look + size * 0.18} cy={59 - size * 0.2} r={size * 0.16} fill={PAPER} />
        </g>
      ))}
      {mouth === 0 && <path d="M53 72Q60 79 67 72" fill="none" {...ink} />}
      {mouth === 1 && <path d="M52 71H68Q66 81 60 81Q54 81 52 71Z" fill={INK} {...ink} strokeWidth={2} />}
      {mouth === 2 && <><path d="M51 72H69" fill="none" {...ink} /><path d="M55 72V77H59V72" fill={PAPER} {...ink} strokeWidth={1.5} /></>}
      {mouth === 3 && <path d="M52 73Q56 78 60 73Q64 78 68 73" fill="none" {...ink} />}
      <rect x={60 - Math.max(11, mark.length * 4 + 6)} y={84} width={Math.max(22, mark.length * 8 + 12)} height={17} rx={8.5} fill={PAPER} {...ink} strokeWidth={2} />
      <text x={60} y={93} fill={INK} fontSize={11} fontWeight={700} textAnchor="middle" dominantBaseline="central">{mark}</text>
      {form === 3 && <><path d="M44 36L41 16L52 25L60 10L68 25L79 16L76 36Q60 30 44 36Z" fill={GOLD} {...ink} /><circle cx={60} cy={26} r={3} fill={PAPER} {...ink} strokeWidth={1.5} /></>}
      </g>
    </svg>
  );
}

export const StarRow = ({ stars }: { stars: number }) => (
  <span className="inline-flex gap-0.5" role="img" aria-label={`${stars} of 3 stars`}>
    {[1, 2, 3].map((n) => <Star key={n} className={cn("h-4 w-4", n <= stars ? "fill-brand-accent text-brand-accent" : "opacity-30")} aria-hidden />)}
  </span>
);

/** `stars` 0 is a card not won yet: a silhouette with a "?" for its name. `form` is how far a creature that can grow has got. */
export default function BasicsCard({ worksheet: w, stars, form = 1, note, className }: { worksheet: Worksheet; stars: Stars | 0; form?: Form; note?: string; className?: string }) {
  const c = CREATURES[w.slug], won = stars > 0, grows = canGrow(w.slug);
  const fact = grows && form > 1 ? GROWN_FACTS[w.slug][form - 2] : c.fact;
  const number = WORKSHEETS.findIndex((o) => o.slug === w.slug) + 1;
  return (
    <article
      className={cn("flex flex-col overflow-hidden rounded-card border-2 bg-card text-card-foreground", stars === 3 ? "border-brand-accent ring-2 ring-brand-accent" : won ? "border-foreground/70" : "border-dashed border-muted-foreground/40", className)}
      aria-label={won ? `${c.name}, ${stars} of 3 stars${grows ? `, ${note ?? FORM_NAMES[form]}` : ""}` : `Card not won yet: ${worksheetTopic(w)}`}
    >
      <h3 className="px-3 pt-3 font-display text-lg leading-tight">{won ? c.name : "?"}</h3>
      <div className={cn("mx-3 mt-2 aspect-square rounded-control p-2", won ? "bg-paper" : "bg-muted")}>
        <div className={cn("h-full", !won && "opacity-20 brightness-0 dark:invert")}><Creature slug={w.slug} form={grows ? form : undefined} /></div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{number} of {WORKSHEETS.length}</span>{won && <StarRow stars={stars} />}</div>
        <p className="text-xs text-muted-foreground">{w.grade} · {worksheetTopic(w)}</p>
        {won && <p className="text-sm">{fact}</p>}
        {won && note && <p className={cn("mt-auto text-sm", note === "Ready to grow" ? "font-semibold" : "text-muted-foreground")}>{note}</p>}
      </div>
    </article>
  );
}
