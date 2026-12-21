import { useId } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { scaleWidths, type VisualSpec } from "@shared/visuals";
import { BALANCE_TARGET, cycleState, timelineGaps } from "@shared/visual-steps";

/**
 * The step-by-step scenes. Each is a plain function of `step`: everything up
 * to `step` has happened, `step` is the point to look at now, and the rest is
 * dimmed but readable, so a paused or half-played scene never looks broken.
 * Gold marks "now" and nothing else. Only transform and opacity move.
 */

type SceneOf<K extends VisualSpec["kind"]> = Extract<VisualSpec, { kind: K }>;

export interface SceneProps<K extends VisualSpec["kind"]> {
  spec: SceneOf<K>;
  step: number;
}

const fade = "transition-opacity duration-300 motion-reduce:transition-none";
const move = "transition-transform duration-500 ease-out motion-reduce:transition-none";
const seen = (reached: boolean) => (reached ? "opacity-100" : "opacity-60");

/** The gold marker. Sharing one layoutId makes it travel to its next place. */
function Token({ id, className }: { id: string; className?: string }) {
  return (
    <motion.span
      aria-hidden
      layoutId={id}
      transition={{ type: "spring", stiffness: 170, damping: 24 }}
      className={cn("absolute inset-0 rounded-full bg-gold", className)}
    />
  );
}

// ---------------------------------------------------------------- flow ----

export function FlowScene({ spec, step }: SceneProps<"flow">) {
  const token = useId();
  const n = spec.steps.length;
  // Up to four steps read left to right on wide screens; more stay stacked.
  const across = n <= 4;
  return (
    <ol className={cn("flex flex-col", across && "md:flex-row")}>
      {spec.steps.map((s, i) => (
        <li
          key={i}
          aria-current={i === step ? "step" : undefined}
          className={cn("relative flex gap-4 pb-7 last:pb-0", across && "md:flex-1 md:flex-col md:items-center md:gap-3 md:px-2 md:pb-0 md:text-center")}
        >
          {i < n - 1 && (
            <span
              aria-hidden
              className={cn(
                "absolute bottom-1 left-[19px] top-11 w-0.5 overflow-hidden rounded-full bg-foreground/15",
                across && "md:bottom-auto md:left-[calc(50%+1.5rem)] md:top-[19px] md:h-0.5 md:w-[calc(100%-3rem)]",
              )}
            >
              <span
                className={cn(
                  "absolute inset-0 bg-foreground",
                  move,
                  i < step ? "translate-x-0 translate-y-0" : cn("-translate-y-full", across && "md:-translate-x-full md:translate-y-0"),
                )}
              />
            </span>
          )}
          <span
            className={cn(
              "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold tabular-nums",
              i < step ? "border-foreground bg-foreground text-background" : i === step ? "border-gold text-ink" : "border-foreground/25 text-muted-foreground",
            )}
          >
            {i === step && <Token id={token} />}
            <span className="relative">{i + 1}</span>
          </span>
          <div className={cn("min-w-0 pt-2 md:pt-0", !across && "md:pt-2", fade, seen(i <= step))}>
            <p className="text-base font-medium leading-snug">{s.label}</p>
            {s.detail && <p className="mt-1 text-sm leading-snug text-muted-foreground">{s.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

// --------------------------------------------------------------- cycle ----

/** Point on the ring; 0 degrees is the top, clockwise. In % of the stage. */
const RING = 35;
function onRing(deg: number, r = RING): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180;
  return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
}

export function CycleScene({ spec, step }: SceneProps<"cycle">) {
  const n = spec.steps.length;
  const slice = 360 / n;
  const { index, round, rounds, size } = cycleState(spec, step);
  const finished = step === n * rounds;
  // Five or six labels collide round a phone-sized ring, so the ring carries
  // numbers and the labels sit in a list beside it.
  const numbered = n > 4;
  const pill = "border-2 text-center text-sm font-medium leading-tight transition-colors duration-300 motion-reduce:transition-none";
  const ring = (
    <div className={cn("relative mx-auto aspect-square w-full", numbered ? "-my-4 max-w-[17rem] md:mx-0 md:shrink-0" : "sm:-my-6 max-w-[24rem]")}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
        {spec.steps.map((_, i) => {
          const [x1, y1] = onRing(i * slice);
          const [x2, y2] = onRing((i + 1) * slice);
          const [mx, my] = onRing((i + 0.5) * slice);
          const travelled = finished || i < index;
          return (
            <g key={i} className={cn("fill-none stroke-foreground", fade, travelled ? "opacity-90" : "opacity-25")} strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round">
              <path d={`M${x1},${y1} A${RING},${RING} 0 0 1 ${x2},${y2}`} />
              {/* Arrowhead: which way the loop runs. */}
              <path d="M-1.6,-2 L1.2,0 L-1.6,2" transform={`translate(${mx} ${my}) rotate(${(i + 0.5) * slice})`} />
            </g>
          );
        })}
      </svg>

      {/* The marker rides an invisible square turned about its centre. */}
      <div aria-hidden className={cn("absolute inset-0", move)} style={{ transform: `rotate(${step * slice}deg)` }}>
        <span className="absolute left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold" style={{ top: `${50 - RING}%` }} />
      </div>

      {size !== null && (
        <div className="absolute left-1/2 top-1/2 flex h-[28%] w-[28%] -translate-x-1/2 -translate-y-1/2 items-center justify-center">
          {spec.effect === "balance" && (
            <span aria-hidden className="absolute inset-0 rounded-full border-2 border-dashed border-foreground/40" style={{ transform: `scale(${BALANCE_TARGET})` }} />
          )}
          <span aria-hidden className={cn("absolute inset-0 rounded-full bg-foreground/15", move)} style={{ transform: `scale(${size})` }} />
          <span className="relative text-center text-xs font-medium leading-tight">Round {round}</span>
        </div>
      )}

      <ol aria-hidden={numbered || undefined}>
        {spec.steps.map((s, i) => {
          const [x, y] = onRing(i * slice);
          const now = i === index;
          return (
            <li
              key={i}
              aria-current={now && !numbered ? "step" : undefined}
              className={cn("absolute -translate-x-1/2 -translate-y-1/2", !numbered && "w-max max-w-[40%]")}
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span
                className={cn(
                  pill,
                  numbered ? "flex h-9 w-9 items-center justify-center rounded-full tabular-nums" : "block rounded-control px-3 py-1.5",
                  now ? "border-gold bg-gold text-ink" : "border-card-border bg-card text-foreground",
                )}
              >
                {numbered ? i + 1 : s.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
  if (!numbered) return ring;
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-8">
      {ring}
      <ol className="flex-1 space-y-1">
        {spec.steps.map((s, i) => (
          <li
            key={i}
            aria-current={i === index ? "step" : undefined}
            className={cn("flex gap-3 rounded-control border-l-4 px-3 py-1.5 text-base leading-snug transition-colors duration-300 motion-reduce:transition-none", i === index ? "border-gold bg-muted/60 font-medium" : "border-transparent")}
          >
            <span className="w-4 shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>
            {s.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------- compare ----

export function CompareScene({ spec, step }: SceneProps<"compare">) {
  const token = useId();
  const rows = Math.max(spec.left.points.length, spec.right.points.length);
  const cell = "flex items-center rounded-control border p-3 text-sm leading-snug";
  const slide = "transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none";
  return (
    <div>
      <div className="mb-3 grid grid-cols-[1fr_1.25rem_1fr] gap-2 text-base font-semibold leading-snug sm:gap-3">
        <p className="text-muted-foreground">{spec.left.title}</p>
        <span aria-hidden />
        <p>{spec.right.title}</p>
      </div>
      <ol className="space-y-2">
        {Array.from({ length: rows }, (_, i) => {
          const reached = i <= step;
          return (
            <li key={i} className="grid grid-cols-[1fr_1.25rem_1fr] items-stretch gap-2 sm:gap-3">
              {spec.left.points[i] ? (
                <p className={cn(cell, slide, seen(reached), "border-border bg-muted/60", !reached && "-translate-x-2")}>{spec.left.points[i]}</p>
              ) : <span aria-hidden />}
              <span aria-hidden className="relative flex items-center justify-center">
                <span className="relative h-3 w-3 rounded-full bg-foreground/20">{i === step && <Token id={token} />}</span>
              </span>
              {spec.right.points[i] ? (
                <p className={cn(cell, slide, seen(reached), "border-foreground/30 bg-card font-medium", !reached && "translate-x-2")}>{spec.right.points[i]}</p>
              ) : <span aria-hidden />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------ timeline ----

export function TimelineScene({ spec, step }: SceneProps<"timeline">) {
  const token = useId();
  const gaps = timelineGaps(spec.events.map((e) => e.when));
  // Real gaps only say something when they differ.
  const uneven = !!gaps && new Set(gaps).size > 1;
  return (
    <div>
      <ol>
        {spec.events.map((e, i) => {
          const isLast = i === spec.events.length - 1;
          return (
            <li
              key={i}
              aria-current={i === step ? "step" : undefined}
              className="relative grid grid-cols-[5rem_1rem_1fr] gap-3 sm:grid-cols-[6.5rem_1rem_1fr] sm:gap-4"
              style={{ paddingBottom: isLast ? 0 : gaps ? 12 + gaps[i] * 60 : 24 }}
            >
              <span className={cn("text-right text-base font-semibold leading-6 tabular-nums", fade, seen(i <= step))}>{e.when}</span>
              <span aria-hidden className="relative">
                {!isLast && (
                  <span className="absolute left-[7px] top-4 w-0.5 overflow-hidden bg-foreground/15" style={{ height: gaps ? `calc(100% + ${4 + gaps[i] * 60}px)` : "calc(100% + 16px)" }}>
                    <span className={cn("absolute inset-0 bg-foreground", move, i < step ? "translate-y-0" : "-translate-y-full")} />
                  </span>
                )}
                <span className={cn("absolute left-0 top-1 h-4 w-4 rounded-full border-2 bg-card", i <= step ? "border-foreground" : "border-foreground/30")}>
                  {i === step && <Token id={token} className="-inset-0.5" />}
                </span>
              </span>
              <span className={cn("min-w-0 text-base leading-6", fade, seen(i <= step))}>{e.label}</span>
            </li>
          );
        })}
      </ol>
      {uneven && <p className="mt-4 text-sm text-muted-foreground">A longer gap means more time passed.</p>}
    </div>
  );
}

// --------------------------------------------------------------- scale ----

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const times = new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 2 });

export function ScaleScene({ spec, step }: SceneProps<"scale">) {
  const values = spec.items.map((i) => i.value);
  const { widths, log } = scaleWidths(values);
  const smallest = Math.min(...values);
  return (
    <div>
      <ol className="space-y-4">
        {spec.items.map((item, i) => {
          const ratio = item.value / smallest;
          return (
            <li key={i} aria-current={i === step ? "step" : undefined} className={cn(fade, seen(i <= step))}>
              <div className="mb-1.5 flex items-baseline justify-between gap-4">
                <span className="text-sm font-medium leading-snug">{item.label}</span>
                <span className="shrink-0 text-sm tabular-nums">
                  <span className="font-semibold">{compact.format(item.value)}{spec.unit ? ` ${spec.unit}` : ""}</span>
                  {ratio >= 1.5 && <span className="ml-2 text-muted-foreground">{times.format(ratio)}× the smallest</span>}
                </span>
              </div>
              <div className="h-4 overflow-hidden rounded-full bg-foreground/10">
                {/* A full-width bar slid into place, so its end stays round. */}
                <div
                  className={cn("h-full rounded-full transition-[transform,background-color] duration-700 ease-out motion-reduce:transition-none", i === step ? "bg-gold" : "bg-foreground")}
                  style={{ transform: `translateX(${i <= step ? widths[i] - 100 : -100}%)` }}
                />
              </div>
            </li>
          );
        })}
      </ol>
      {log && <p className="mt-4 text-sm text-muted-foreground">The bars are squeezed to fit (a log scale). Go by the numbers for the real difference.</p>}
    </div>
  );
}

// -------------------------------------------------------------- layers ----

export function LayersScene({ spec, step }: SceneProps<"layers">) {
  const n = spec.layers.length;
  return (
    // column-reverse puts layers[0] (the foundation) at the bottom while it
    // stays first in reading order.
    <ol className="flex flex-col-reverse items-center gap-1.5">
      {spec.layers.map((layer, i) => {
        const placed = i <= step;
        const foundation = i === 0;
        return (
          <li
            key={i}
            aria-current={i === step ? "step" : undefined}
            style={{ width: `${100 - (n > 1 ? (i * 34) / (n - 1) : 0)}%` }}
            // The dashed slot shows where the next block will land.
            className={cn("rounded-control border-2 border-dashed", placed ? "border-transparent" : "border-foreground/20")}
          >
            <div
              className={cn(
                "-m-0.5 rounded-control border-2 px-3 py-3 text-center transition-[transform,opacity,border-color] duration-500 ease-out motion-reduce:transition-none",
                placed ? "translate-y-0 opacity-100" : "-translate-y-3 opacity-40",
                foundation ? "bg-foreground text-background" : "bg-muted text-foreground",
                i === step ? "border-gold" : foundation ? "border-foreground" : "border-foreground/20",
              )}
            >
              <p className="text-base font-medium leading-snug">{layer.label}</p>
              {layer.detail && <p className={cn("mt-1 text-sm leading-snug", foundation ? "text-background/80" : "text-muted-foreground")}>{layer.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
