import test from "node:test";
import assert from "node:assert/strict";
import { practiceQuestions, selectPracticeQuestion } from "./practiceQuestions.js";

test("each practice category returns a valid question from its own pool", () => {
  for (const [category, questions] of Object.entries(practiceQuestions)) {
    const result = selectPracticeQuestion(category, [], () => 0);
    assert.ok(questions.includes(result));
    assert.equal(result.options.length, 4);
    assert.match(result.correctOption, /^[A-D]$/);
    assert.ok(result.explanation);
  }
});

test("avoids recently asked questions when another is available", () => {
  const category = "DBMS & SQL Queries MCQs";
  const first = practiceQuestions[category][0];
  assert.notEqual(selectPracticeQuestion(category, [first.question], () => 0).question, first.question);
});
