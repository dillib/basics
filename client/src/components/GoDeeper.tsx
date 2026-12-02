import { useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Cog, Layers, Loader2, Microscope, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import InlineText from "./InlineText";
import type { DeepDive } from "@shared/deep-dive";

type State = { status: "idle" } | { status: "loading" } | { status: "ready"; dive: DeepDive } | { status: "error"; message: string };

async function fetchDive(principleId: string, method: "GET" | "POST"): Promise<{ deeper: DeepDive | null; locked?: boolean; message?: string }> {
  const res = await fetch(`/api/principles/${encodeURIComponent(principleId)}/deeper`, { method, credentials: "include" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || "Something went wrong. Please try again.");
  return body;
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n\s*\n/).filter(Boolean).map((p, i) => (
        <p key={i} className="leading-relaxed text-muted-foreground [&:not(:last-child)]:mb-3"><InlineText text={p.trim()} /></p>
      ))}
    </>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Cog; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-foreground/80">
        <Icon className="h-4 w-4 text-primary" /> {title}
      </h4>
      {children}
    </section>
  );
}

/**
 * "Go deeper" on one principle: the mechanism in more depth, a worked
 * example, its limits, misconceptions and what to learn next. Written once
 * per principle on the server and shared, so most readers get it instantly.
 */
export default function GoDeeper({ principleId, principleTitle }: { principleId: string; principleTitle: string }) {
  const [state, setState] = useState<State>({ status: "idle" });
  const [open, setOpen] = useState(false);

  async function load() {
    setOpen(true);
    if (state.status === "ready" || state.status === "loading") return;
    setState({ status: "loading" });
    try {
      let r = await fetchDive(principleId, "GET");
      if (!r.deeper && !r.locked) r = await fetchDive(principleId, "POST");
      if (r.locked) return setState({ status: "error", message: "Going deeper is part of Pro." });
      setState(r.deeper ? { status: "ready", dive: r.deeper } : { status: "error", message: r.message || "Not available yet. Try asking the AI Tutor." });
    } catch (e) {
      setState({ status: "error", message: (e as Error).message });
    }
  }

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); void load(); }} data-testid={`button-go-deeper-${principleId}`}>
        <Layers className="mr-2 h-4 w-4" /> Go deeper
      </Button>
    );
  }

  return (
    <div className="rounded-xl border border-primary/25 bg-primary/[0.04] p-5" onClick={(e) => e.stopPropagation()} aria-live="polite">
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="font-display text-lg">Going deeper: {principleTitle}</p>
        <button onClick={() => setOpen(false)} className="text-sm text-muted-foreground hover:text-foreground">Hide</button>
      </div>

      {state.status === "loading" && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Writing a deeper explanation and fact-checking it. This takes about 20 seconds the first time.
        </p>
      )}
      {state.status === "error" && (
        <p className="text-sm text-muted-foreground">
          {state.message}{" "}
          <button onClick={() => { setState({ status: "idle" }); void load(); }} className="underline underline-offset-2 hover:text-foreground">Try again</button>
        </p>
      )}
      {state.status === "ready" && (
        <div className="space-y-6">
          <Section icon={Cog} title="How it really works"><Paragraphs text={state.dive.mechanism} /></Section>
          <Section icon={Microscope} title="Worked example"><Paragraphs text={state.dive.example} /></Section>
          {state.dive.limits && <Section icon={TriangleAlert} title="Where it breaks down"><Paragraphs text={state.dive.limits} /></Section>}
          {state.dive.misconceptions.length > 0 && (
            <Section icon={XCircle} title="Common misconceptions">
              <ul className="space-y-3">
                {state.dive.misconceptions.map((m, i) => (
                  <li key={i} className="rounded-lg border bg-card p-3 text-sm">
                    <p className="mb-1 text-foreground/70"><span className="font-semibold text-foreground">Myth:</span> <InlineText text={m.myth} /></p>
                    <p className="text-muted-foreground"><span className="font-semibold text-foreground">Actually:</span> <InlineText text={m.truth} /></p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {state.dive.further.length > 0 && (
            <Section icon={ArrowRight} title="Learn next">
              <div className="flex flex-wrap gap-2">
                {state.dive.further.map((t) => (
                  <Link key={t} href={`/topics?topic=${encodeURIComponent(t)}`} className="rounded-full border bg-card px-3 py-1.5 text-sm hover:border-primary/50 hover:bg-muted">
                    {t}
                  </Link>
                ))}
              </div>
            </Section>
          )}
          <p className="text-xs text-muted-foreground">Written with AI and checked against established knowledge by a second model. Spot something off? Use the feedback button on this lesson.</p>
        </div>
      )}
    </div>
  );
}
