import { useQuery } from "@tanstack/react-query";

interface MemoryItem { principleId: string; title: string; topicId: string; state: "proven" | "solid" | "shaky" }

/** On a lesson: what this learner got right and what to look at again. Shows nothing until they've answered questions. */
export default function LearnerNote({ topicId }: { topicId: string }) {
  const { data } = useQuery<{ items: MemoryItem[] }>({ queryKey: ["/api/learner/memory"] });
  const here = (data?.items ?? []).filter((m) => m.topicId === topicId);
  if (!here.length) return null;
  const shaky = here.filter((m) => m.state === "shaky");
  const good = here.length - shaky.length;
  return (
    <div className="mb-4 rounded-control border border-border bg-muted/40 px-4 py-3 text-sm" data-testid="learner-note">
      <p className="font-medium">
        {shaky.length === 0
          ? `You got ${good === 1 ? "the idea" : `all ${good} ideas`} we asked you about right`
          : `You got ${good} of the ${here.length} idea${here.length === 1 ? "" : "s"} we asked you about right`}
      </p>
      {shaky.length > 0 && (
        <p className="mt-1 text-muted-foreground">
          Look again at:{" "}
          {shaky.map((m, i) => (
            <span key={m.principleId}>
              {i > 0 && ", "}
              <a href={`#principle-${m.principleId}`} className="text-foreground underline underline-offset-4">{m.title}</a>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
