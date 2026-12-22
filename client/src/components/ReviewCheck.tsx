import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest } from "@/lib/queryClient";

interface CheckQuestion { id: string; questionText: string; options: string[] }
interface Marked { correct: boolean; correctAnswer: number; explanation: string | null; nextReviewIn: number }

/**
 * A real question on an idea learned a week or more ago (server/learning.ts).
 * If no question can be found or written, onNoQuestion shows the flashcard.
 */
export default function ReviewCheck({ reviewId, onNoQuestion, onNext }: { reviewId: string; onNoQuestion: () => void; onNext: () => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const { data, isError } = useQuery<{ question: CheckQuestion | null }>({
    queryKey: ["review-check", reviewId],
    queryFn: async () => (await apiRequest("POST", `/api/reviews/${reviewId}/check`)).json(),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const question = data?.question;
  const none = isError || (data !== undefined && !question);
  useEffect(() => { if (none) onNoQuestion(); }, [none]);

  const answer = useMutation<Marked, Error, number>({
    mutationFn: async (index) => (await apiRequest("POST", `/api/reviews/${reviewId}/answer`, { questionId: question!.id, answer: index })).json(),
    onError: () => setPicked(null),
  });
  const marked = answer.data;

  if (!question) {
    return (
      <div className="space-y-3" role="status" aria-label="Getting your question">
        <Skeleton className="h-6 w-3/4" />
        {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
      </div>
    );
  }

  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">You learned this a week or more ago. Do you still have it?</p>
      <h3 className="mb-4 text-lg font-semibold" data-testid="text-check-question">{question.questionText}</h3>
      <div className="mb-4 space-y-3">
        {question.options.map((option, i) => {
          const right = marked && i === marked.correctAnswer;
          const wrong = marked && i === picked && !marked.correct;
          return (
            <button
              key={i}
              type="button"
              disabled={picked !== null}
              onClick={() => { setPicked(i); answer.mutate(i); }}
              className={`flex min-h-11 w-full items-center gap-3 rounded-control border p-4 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                right ? "border-success bg-success/10 font-medium"
                  : wrong ? "border-destructive bg-destructive/10 font-medium"
                  : i === picked ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/40"
              }`}
              data-testid={`button-check-option-${i}`}
            >
              {right ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-label="Correct answer" />
                : wrong ? <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-label="Your answer, incorrect" />
                : <span className="w-4 shrink-0 text-center text-xs font-medium">{String.fromCharCode(65 + i)}</span>}
              {option}
            </button>
          );
        })}
      </div>
      {answer.isError && <p role="alert" className="text-sm text-destructive">Your answer didn't save. Pick it again to retry.</p>}
      {marked && (
        <>
          <div role="status" className={`mb-4 rounded-control border-l-4 bg-muted/50 p-4 ${marked.correct ? "border-l-success" : "border-l-warning"}`} data-testid="text-check-result">
            <p className="mb-1 text-sm font-medium">{marked.correct ? "Still got it" : "Not quite"}</p>
            {marked.explanation && <p className="text-sm text-muted-foreground">{marked.explanation}</p>}
            <p className="mt-2 text-sm text-muted-foreground">
              We'll ask again in {marked.nextReviewIn} day{marked.nextReviewIn === 1 ? "" : "s"}.
            </p>
          </div>
          <Button onClick={onNext} className="min-h-11 w-full" data-testid="button-check-next">
            Next <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        </>
      )}
    </div>
  );
}
