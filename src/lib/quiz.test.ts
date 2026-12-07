import { describe, expect, it } from "vitest";
import { extractQuiz, scoreQuiz } from "./quiz";
import { needsWebSearch } from "./web-search";

const block = '```quiz\n{"title":"Hesabu","timerMinutes":10,"questions":[{"question":"2+2?","options":["3","4"],"answer":1},{"question":"bad","options":["x"],"answer":0}]}\n```';

describe("quiz", () => {
  it("parses a quiz with timer and drops invalid questions", () => {
    const r = extractQuiz("Hapa:\n" + block + "\nKila la heri");
    expect(r.quiz?.timerMinutes).toBe(10);
    expect(r.quiz?.questions.length).toBe(1);
    expect(r.after.trim()).toBe("Kila la heri");
  });
  it("scores only correct picks", () => {
    const quiz = extractQuiz(block).quiz!;
    expect(scoreQuiz(quiz, [1])).toBe(1);
    expect(scoreQuiz(quiz, [0])).toBe(0);
    expect(scoreQuiz(quiz, [null])).toBe(0);
  });
});

describe("automatic web search", () => {
  it("searches for live information", () => {
    expect(needsWebSearch("What is the latest news in Tanzania?")).toBe(true);
    expect(needsWebSearch("Bei ya dola leo ni ngapi?")).toBe(true);
  });
  it("does not search for timeless or creative requests", () => {
    expect(needsWebSearch("Explain photosynthesis")).toBe(false);
    expect(needsWebSearch("Nitungie mtihani wa maswali 5 ya leo")).toBe(false);
  });
});
