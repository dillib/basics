import { useMutation, useQuery } from "@tanstack/react-query";
import { onTarget, type GoalsOverview, type Proposal } from "@shared/goals";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";

// Admin > Goals: this week's numbers, and what the goals agent proposes.

const pct = (x: { correct?: number; total?: number }) => (x.total ? `${Math.round((100 * (x.correct ?? 0)) / x.total)}%` : null);

const STATUS: Record<Proposal["status"], string> = {
  pending: "Waiting for you", approved: "Approved", dismissed: "Dismissed", done: "Done", failed: "Not used",
};

function ProposalRow({ p }: { p: Proposal }) {
  const { toast } = useToast();
  const decide = useMutation({
    mutationFn: (decision: "approve" | "dismiss" | "done") => apiRequest("POST", `/api/admin/proposals/${p.id}`, { decision }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/admin/goals"] }),
    onError: () => toast({ title: "Couldn't save your decision", description: "Reload the page and try again.", variant: "destructive" }),
  });
  const lesson = p.kind === "improve_lesson";
  const before = pct(p.evidence), after = p.after && p.after.total >= 5 ? pct(p.after) : null;
  return (
    <li className="space-y-2 py-4" data-testid={`proposal-${p.id}`}>
      <p className="font-medium">{p.title}</p>
      <p className="text-sm text-muted-foreground">{p.why}</p>
      {p.notes && (
        <details className="text-sm">
          <summary className="cursor-pointer underline-offset-4 hover:underline">What would change</summary>
          <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{p.notes}</p>
        </details>
      )}
      <p className="text-sm text-muted-foreground">
        {STATUS[p.status]}
        {p.status === "approved" && (lesson ? ": the agent does this tonight, or on the next free night" : ": needs building")}
        {p.result && `: ${p.result}`}
        {p.status === "done" && lesson && (after ? ` Right answers: ${before} before, ${after} since.` : " Too few answers since to say if it helped.")}
        {lesson && p.slug && <> · <a href={`/topic/${p.slug}`} className="underline underline-offset-4">Open lesson</a></>}
      </p>
      {p.status === "pending" && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" loading={decide.isPending} onClick={() => decide.mutate("approve")} data-testid={`button-approve-${p.id}`}>Approve</Button>
          <Button size="sm" variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate("dismiss")} data-testid={`button-dismiss-${p.id}`}>Dismiss</Button>
        </div>
      )}
      {p.status === "approved" && !lesson && (
        <Button size="sm" variant="outline" loading={decide.isPending} onClick={() => decide.mutate("done")}>Mark as built</Button>
      )}
    </li>
  );
}

export default function AdminGoals() {
  const { data, isLoading, isError } = useQuery<GoalsOverview>({ queryKey: ["/api/admin/goals"] });
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (isError || !data) return <p role="alert" className="text-sm text-destructive">Couldn't load the goals. Reload the page to try again.</p>;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {data.goals.map((g) => (
          <Card key={g.id} data-testid={`goal-${g.id}`}>
            <CardHeader>
              <CardTitle className="text-base">{g.title}</CardTitle>
              <CardDescription>{g.measure}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p><span className="text-2xl font-bold">{g.value}</span> <span className="text-muted-foreground">target {g.target} · {onTarget(g, g.value, g.target) ? "on target" : "not there yet"}</span></p>
              <p className="text-muted-foreground">
                {g.history.length ? `Saved each week: ${g.history.map((h) => h.value).join(", ")}` : "The first weekly number is saved tonight."}
              </p>
              <p className="text-muted-foreground">{g.agent}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">What the agent suggests</CardTitle>
          <CardDescription>Nothing here changes the site until you approve it. Approved lesson rewrites must still pass the fact check and safety check.</CardDescription>
        </CardHeader>
        <CardContent>
          {data.proposals.length
            ? <ul className="divide-y divide-border">{data.proposals.map((p) => <ProposalRow key={p.id} p={p} />)}</ul>
            : <p className="text-sm text-muted-foreground">No suggestions yet. The agent looks once a week, and needs at least 10 quiz answers on a lesson to judge it.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
