import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MotionConfig, useInView, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, Sparkles, StepBack, StepForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseVisualSpec, type VisualKind, type VisualSpec } from "@shared/visuals";
import { sceneStepCount, stepMs } from "@shared/visual-steps";
import { CompareScene, CycleScene, FlowScene, LayersScene, ScaleScene, TimelineScene } from "./scenes";
import ParticlesScene from "./ParticlesScene";

const KIND_LABEL: Record<VisualKind, string> = {
  particles: "Simulation",
  flow: "Process",
  cycle: "Feedback loop",
  compare: "Comparison",
  timeline: "Timeline",
  scale: "By the numbers",
  layers: "Building blocks",
};

function Scene({ spec, step, still }: { spec: VisualSpec; step: number; still: boolean }) {
  switch (spec.kind) {
    case "particles": return <ParticlesScene spec={spec} step={step} still={still} />;
    case "flow": return <FlowScene spec={spec} step={step} />;
    case "cycle": return <CycleScene spec={spec} step={step} />;
    case "compare": return <CompareScene spec={spec} step={step} />;
    case "timeline": return <TimelineScene spec={spec} step={step} />;
    case "scale": return <ScaleScene spec={spec} step={step} />;
    case "layers": return <LayersScene spec={spec} step={step} />;
  }
}

/**
 * Plays a scene one step at a time, then holds the finished picture. Waits
 * while off screen. With reduced motion it starts finished, and the buttons
 * still walk through the steps.
 */
function useScenePlayer(spec: VisualSpec, onScreen: boolean, still: boolean) {
  const last = sceneStepCount(spec) - 1;
  const [step, setStep] = useState(still ? last : 0);
  const [playing, setPlaying] = useState(!still);
  const done = step >= last;

  useEffect(() => {
    if (!playing || !onScreen || done) return;
    const id = setTimeout(() => setStep((s) => Math.min(last, s + 1)), stepMs(spec));
    return () => clearTimeout(id);
  }, [playing, onScreen, done, step, last, spec]);

  return {
    step,
    last,
    done,
    playing: playing && !done,
    toggle: () => {
      if (done) { setStep(0); setPlaying(true); }
      else setPlaying((p) => !p);
    },
    go: (to: number) => { setPlaying(false); setStep(Math.max(0, Math.min(last, to))); },
  };
}

/** Standalone renderer for a known scene (no fetching) -- also used for previews. */
export function ConceptVisualView({ spec }: { spec: VisualSpec }) {
  // The ref'd element must exist on first render: useInView only starts
  // observing if ref.current is set when its effect runs.
  const ref = useRef<HTMLElement>(null);
  const onScreen = useInView(ref, { amount: 0.3 });
  const still = !!useReducedMotion();
  const { step, last, done, playing, toggle, go } = useScenePlayer(spec, onScreen, still);

  const PlayIcon = done ? RotateCcw : playing ? Pause : Play;
  const playLabel = done ? "Replay" : playing ? "Pause" : "Play";
  const control = "h-11 w-11 sm:h-9 sm:w-9 text-muted-foreground hover:text-foreground";

  return (
    <MotionConfig reducedMotion="user">
      <figure ref={ref} className="overflow-hidden rounded-card border border-card-border bg-card" data-testid={`visual-${spec.kind}`}>
        <div className="p-4 sm:p-6">
          <p className="mb-5 text-sm font-medium text-muted-foreground">{KIND_LABEL[spec.kind]}</p>
          <Scene spec={spec} step={step} still={still} />
          <figcaption className="mt-6 text-base leading-relaxed text-foreground">{spec.caption}</figcaption>
        </div>
        <div className="flex items-center gap-3 border-t border-card-border bg-muted/30 px-2 py-1 sm:px-4">
          <div className="flex items-center" role="group" aria-label="Animation controls">
            <Button variant="ghost" size="icon" className={control} onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous step" data-testid="button-visual-back">
              <StepBack />
            </Button>
            <Button variant="ghost" size="icon" className={control} onClick={toggle} aria-label={playLabel} data-testid="button-visual-replay">
              <PlayIcon />
            </Button>
            <Button variant="ghost" size="icon" className={control} onClick={() => go(step + 1)} disabled={done} aria-label="Next step" data-testid="button-visual-next">
              <StepForward />
            </Button>
          </div>
          <div aria-hidden className="flex flex-1 gap-1">
            {Array.from({ length: last + 1 }, (_, i) => (
              <span key={i} className="relative h-1 flex-1 overflow-hidden rounded-full bg-foreground/15">
                <span className={`absolute inset-0 rounded-full bg-gold transition-opacity duration-300 motion-reduce:transition-none ${i <= step ? "opacity-100" : "opacity-0"}`} />
              </span>
            ))}
          </div>
          <span className="shrink-0 pr-2 text-xs tabular-nums text-muted-foreground" data-testid="text-visual-step">
            {step + 1} of {last + 1}
          </span>
        </div>
      </figure>
    </MotionConfig>
  );
}

/**
 * Animated concept visual for one principle. The scene is generated by the
 * server on first request and cached in the DB (server/visuals.ts); anything
 * that isn't a valid scene renders nothing -- a visual is an enhancement, never
 * a blocker for reading the lesson.
 */
export default function ConceptVisual({ principleId }: { principleId: string }) {
  // Only fetch (and, server-side, possibly generate) once the reader is about
  // to reach this principle -- a long lesson shouldn't generate scenes for
  // sections nobody scrolls to. The wrapper div must render from the first
  // pass so useInView has a node to observe.
  const ref = useRef<HTMLDivElement>(null);
  const nearView = useInView(ref, { once: true, margin: "300px 0px" });
  const { data, isLoading } = useQuery<{ spec: unknown; locked?: boolean }>({
    queryKey: ["/api/principles", principleId, "visual"],
    staleTime: Infinity,
    retry: false,
    enabled: nearView,
  });

  // Same object between renders: a new one would restart the scene whenever
  // anything else on the lesson page changes.
  const spec = useMemo(() => parseVisualSpec(data?.spec), [data?.spec]);
  const loading = !nearView || isLoading;

  // Only reachable once monetization is on: the server marks visuals Pro-only.
  if (!loading && data?.locked) {
    return (
      <div ref={ref}>
        <a
          href="/pricing"
          className="flex items-center gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 px-4 py-3 text-sm transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="link-visual-upgrade"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <span>
            <span className="font-medium">Animated visuals are part of Pro.</span>{" "}
            <span className="text-muted-foreground">See every principle in motion.</span>
          </span>
        </a>
      </div>
    );
  }
  if (!loading && !spec) return <div ref={ref} />;
  return (
    <div ref={ref}>
      {loading ? (
        <div className="flex h-64 animate-pulse items-center justify-center rounded-card motion-reduce:animate-none border border-card-border bg-muted/30 text-xs text-muted-foreground">
          Drawing a visual…
        </div>
      ) : (
        <ConceptVisualView spec={spec!} />
      )}
    </div>
  );
}
