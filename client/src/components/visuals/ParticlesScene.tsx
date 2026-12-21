import { useEffect, useRef, useState } from "react";
import { createParticles, makeRng, seedFromString, stepParticles, type Particle } from "@shared/particle-sim";
import { sceneStepCount } from "@shared/visual-steps";
import type { SceneProps } from "./scenes";

// ~9s in all, then the scene holds its end state (no endless battery drain).
const TICKS = 540;
const TICKS_PER_MS = 60 / 1000;
const LABEL_SWITCH_AT = 0.55;
/** How many past positions of the followed particle to draw. */
const TRAIL = 90;
/** Columns in the "how evenly spread" chart under the box. */
const COLUMNS = 16;

/** Read a shadcn-style "H S% L%" CSS variable as a usable color string. */
function themeColor(varName: string): string {
  return `hsl(${getComputedStyle(document.documentElement).getPropertyValue(varName).trim()})`;
}

/**
 * Many small things moving at random. `step` picks how far the simulation has
 * run; it plays forward to there, and going back re-runs it from the start
 * (seeded from the caption, so it is the same run every time).
 *  - spread: one particle is followed in gold, and a chart shows the crowd evening out
 *  - mix: the second group is gold
 */
export default function ParticlesScene({ spec, step, still }: SceneProps<"particles"> & { still: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const goToRef = useRef<(tick: number) => void>(() => {});
  const target = Math.round((step / (sceneStepCount(spec) - 1)) * TICKS);
  const targetRef = useRef(target);
  targetRef.current = target;
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let rng: () => number, particles: Particle[], trail: [number, number][], tick: number;
    const reset = () => {
      rng = makeRng(seedFromString(spec.caption));
      particles = createParticles(spec.mode, spec.mode === "mix" ? 140 : 120, rng);
      trail = [];
      tick = 0;
    };
    const advance = () => {
      stepParticles(particles, spec.mode, rng);
      trail.push([particles[0].x, particles[0].y]);
      if (trail.length > TRAIL) trail.shift();
      tick++;
    };
    reset();

    let colors = { ink: "", gold: "", quiet: "" };
    const readColors = () => {
      colors = { ink: themeColor("--foreground"), gold: themeColor("--gold"), quiet: themeColor("--muted-foreground") };
    };
    readColors();

    const draw = () => {
      const { width } = canvas;
      const chart = spec.mode === "spread" ? canvas.height * 0.2 : 0;
      const height = canvas.height - chart;
      ctx.clearRect(0, 0, width, canvas.height);

      // The wall that "lifts" at the start of spread/mix, fading as it goes.
      const wall = spec.mode === "cluster" ? 0 : Math.max(0, 1 - tick / 90);
      if (wall > 0) {
        const x = (spec.mode === "spread" ? 0.21 : 0.5) * width;
        ctx.globalAlpha = 0.6 * wall;
        ctx.strokeStyle = colors.quiet;
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = Math.max(1, width / 400);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const r = Math.max(1.8, width / 220);
      for (const p of particles) {
        ctx.globalAlpha = p.group === 1 ? 1 : 0.75;
        ctx.fillStyle = p.group === 1 ? colors.gold : colors.ink;
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (spec.mode === "spread") {
        // Follow one: its path is random, yet the crowd still evens out.
        ctx.strokeStyle = ctx.fillStyle = colors.gold;
        ctx.lineWidth = r * 0.7;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        trail.forEach(([x, y], i) => (i ? ctx.lineTo(x * width, y * height) : ctx.moveTo(x * width, y * height)));
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(particles[0].x * width, particles[0].y * height, r * 1.8, 0, Math.PI * 2);
        ctx.fill();

        // How many are in each part of the box.
        const counts = new Array(COLUMNS).fill(0);
        for (const p of particles) counts[Math.min(COLUMNS - 1, Math.floor(p.x * COLUMNS))]++;
        const most = particles.length / 3; // the tallest the packed start gets
        ctx.fillStyle = colors.ink;
        ctx.globalAlpha = 0.3;
        const col = width / COLUMNS, pad = col * 0.12;
        counts.forEach((c, i) => {
          const h = Math.min(1, c / most) * (chart - 4);
          ctx.fillRect(i * col + pad, canvas.height - h, col - pad * 2, h);
        });
      }
      ctx.globalAlpha = 1;
    };

    let frame = 0, last = 0, owed = 0;
    const loop = (now: number) => {
      // By the clock, not by frame, so 120 Hz screens don't run it double speed.
      owed += Math.min(50, now - last) * TICKS_PER_MS;
      last = now;
      while (owed >= 1 && tick < targetRef.current) { advance(); owed--; }
      draw();
      setEnded(tick >= TICKS * LABEL_SWITCH_AT);
      frame = tick < targetRef.current ? requestAnimationFrame(loop) : 0;
      if (!frame) owed = 0;
    };

    goToRef.current = (to) => {
      if (to < tick || still) {
        // Back (or no motion wanted): jump straight there.
        if (to < tick) reset();
        while (tick < to) advance();
        draw();
        setEnded(tick >= TICKS * LABEL_SWITCH_AT);
      } else if (!frame && tick < to) {
        last = performance.now();
        frame = requestAnimationFrame(loop);
      }
    };

    const ro = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      draw();
    });
    ro.observe(canvas);

    // Theme toggles flip the `dark` class on <html>; recolor without restarting.
    const mo = new MutationObserver(() => { readColors(); draw(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
    };
  }, [spec, still]);

  useEffect(() => goToRef.current(target), [target, spec, still]);

  return (
    <div>
      <p className="mb-2 flex items-center justify-between gap-4 text-sm font-medium">
        <span className={`transition-opacity duration-300 ${ended ? "opacity-40" : ""}`}>{spec.startLabel}</span>
        <span className={`text-right transition-opacity duration-300 ${ended ? "" : "opacity-40"}`}>{spec.endLabel}</span>
      </p>
      <div className="relative aspect-[8/5] w-full overflow-hidden rounded-control bg-muted/50 sm:aspect-[2/1]">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" role="img" aria-label={`${spec.startLabel} to ${spec.endLabel}`} />
      </div>
      {spec.mode === "spread" && (
        <p className="mt-2 text-sm text-muted-foreground">Bars show how many are in each part of the box. One is followed in gold.</p>
      )}
    </div>
  );
}
