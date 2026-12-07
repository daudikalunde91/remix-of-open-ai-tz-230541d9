export type QuizQuestion = { question: string; options: string[]; answer: number; explanation?: string };
export type Quiz = { title: string; timerMinutes?: number; questions: QuizQuestion[] };

const QUIZ_BLOCK_RE = /```quiz\s*([\s\S]*?)```/;

/** Splits an assistant reply into text before/after a ```quiz JSON block and the parsed quiz. */
export function extractQuiz(text: string): { before: string; quiz: Quiz | null; after: string; pending: boolean } {
  const match = QUIZ_BLOCK_RE.exec(text);
  if (!match) {
    const open = text.indexOf("```quiz");
    if (open >= 0) return { before: text.slice(0, open), quiz: null, after: "", pending: true };
    return { before: text, quiz: null, after: "", pending: false };
  }
  const before = text.slice(0, match.index);
  const after = text.slice(match.index + match[0].length);
  return { before, quiz: parseQuiz(match[1] ?? ""), after, pending: false };
}

export function parseQuiz(raw: string): Quiz | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;
    const d = data as Record<string, unknown>;
    const qs = Array.isArray(d["questions"]) ? d["questions"] : [];
    const questions: QuizQuestion[] = [];
    for (const item of qs) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const options = Array.isArray(r["options"]) ? r["options"].filter((o): o is string => typeof o === "string") : [];
      const answer = typeof r["answer"] === "number" ? r["answer"] : -1;
      if (typeof r["question"] !== "string" || options.length < 2 || answer < 0 || answer >= options.length) continue;
      const q: QuizQuestion = { question: r["question"], options, answer };
      if (typeof r["explanation"] === "string") q.explanation = r["explanation"];
      questions.push(q);
    }
    if (questions.length === 0) return null;
    const quiz: Quiz = { title: typeof d["title"] === "string" ? d["title"] : "Quiz", questions };
    const t = d["timerMinutes"];
    if (typeof t === "number" && t > 0) quiz.timerMinutes = Math.min(t, 180);
    return quiz;
  } catch { return null; }
}

export function scoreQuiz(quiz: Quiz, picks: (number | null)[]): number {
  return quiz.questions.reduce((n, q, i) => n + (picks[i] === q.answer ? 1 : 0), 0);
}
