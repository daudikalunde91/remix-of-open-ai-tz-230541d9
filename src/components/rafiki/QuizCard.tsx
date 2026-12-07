import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, RotateCcw, XCircle } from "lucide-react";
import { scoreQuiz, type Quiz } from "@/lib/quiz";

export function QuizCard({ quiz }: { quiz: Quiz }) {
  const total = (quiz.timerMinutes ?? 0) * 60;
  const [picks, setPicks] = useState<(number | null)[]>(() => quiz.questions.map(() => null));
  const [submitted, setSubmitted] = useState(false);
  const [started, setStarted] = useState(total === 0);
  const [left, setLeft] = useState(total);

  useEffect(() => {
    if (!started || submitted || total === 0) return;
    if (left <= 0) { setSubmitted(true); return; }
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [started, submitted, left, total]);

  const score = scoreQuiz(quiz, picks);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const reset = () => { setPicks(quiz.questions.map(() => null)); setSubmitted(false); setLeft(total); setStarted(total === 0); };

  return (
    <div className="not-prose my-3 w-full rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
      <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h3 className="truncate text-base font-semibold">{quiz.title}</h3>
        {total > 0 && (
          <span className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-1 font-mono text-sm ${left <= 60 && !submitted ? "bg-destructive/15 text-destructive" : "bg-secondary"}`} aria-label="Time left">
            <Clock className="size-3.5" /> {mm}:{ss}
          </span>
        )}
      </div>
      {!started ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">{quiz.questions.length} questions · {quiz.timerMinutes} min</p>
          <Button onClick={() => setStarted(true)}>Start quiz</Button>
        </div>
      ) : (
        <ol className="flex flex-col gap-4">
          {quiz.questions.map((q, i) => (
            <li key={i} className="flex flex-col gap-2">
              <p className="text-sm font-medium">{i + 1}. {q.question}</p>
              <div className="flex flex-col gap-1.5">
                {q.options.map((opt, j) => {
                  const picked = picks[i] === j;
                  const state = submitted ? (j === q.answer ? "border-primary bg-primary/10" : picked ? "border-destructive bg-destructive/10" : "border-border") : picked ? "border-primary bg-primary/10" : "border-border hover:bg-secondary";
                  return (
                    <button key={j} type="button" disabled={submitted}
                      onClick={() => setPicks((p) => p.map((v, k) => (k === i ? j : v)))}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${state}`}>
                      <span className="font-mono text-xs text-muted-foreground">{String.fromCharCode(65 + j)}</span>
                      <span className="min-w-0 flex-1">{opt}</span>
                      {submitted && j === q.answer && <CheckCircle2 className="size-4 shrink-0 text-primary" />}
                      {submitted && picked && j !== q.answer && <XCircle className="size-4 shrink-0 text-destructive" />}
                    </button>
                  );
                })}
              </div>
              {submitted && q.explanation && <p className="text-xs text-muted-foreground">{q.explanation}</p>}
            </li>
          ))}
        </ol>
      )}
      {started && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
          {submitted ? (
            <>
              <p className="text-sm font-semibold">Score: {score}/{quiz.questions.length} ({Math.round((score / quiz.questions.length) * 100)}%){total > 0 && left <= 0 ? " · Time's up" : ""}</p>
              <Button variant="outline" size="sm" onClick={reset}><RotateCcw className="size-3.5" /> Retry</Button>
            </>
          ) : (
            <Button onClick={() => setSubmitted(true)}>Submit answers</Button>
          )}
        </div>
      )}
    </div>
  );
}
