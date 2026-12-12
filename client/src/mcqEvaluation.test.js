import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMcq } from "./mcqEvaluation.js";

test("grades correct and incorrect choices by their actual position", () => {
  const question = {options: ["B begins with B", "Another choice", "Third", "Fourth"], correctOption: "B", explanation: "Why B is correct."};
  assert.equal(evaluateMcq(question, question.options[0]).score, 0);
  assert.deepEqual(evaluateMcq(question, question.options[1]), {score: 10, correctOption: "B", verdict: "Correct option", feedback: "Correct: option B.", idealAnswer: "Why B is correct."});
});

test("rejects invalid answers instead of awarding a guessed score", () => {
  assert.throws(() => evaluateMcq({options: ["A"], correctOption: "Z"}, "A"));
  assert.throws(() => evaluateMcq({options: ["A"], correctOption: "A"}, "missing"));
});
