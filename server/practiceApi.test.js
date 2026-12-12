import test from "node:test";
import assert from "node:assert/strict";

test("category fallback and answer evaluation work without Gemini", async () => {
  process.env.VERCEL = "1";
  const {default: app} = await import("./index.js");
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEYS;
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const post = (path, body) => fetch(base + path, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)}).then(response => response.json());
  try {
    const category = "Python Scripting MCQs";
    const question = await post("/viva/question", {topic: "Placement Technical MCQ & Pseudo-Code", subTopic: category});
    assert.equal(question.topic, category);
    assert.equal(question.isCurated, true);
    assert.equal(question.options.length, 4);
    const result = await post("/viva/evaluate", {isMcq: true, userAnswer: "not a letter-prefixed option", selectedOption: question.correctOption, correctOption: question.correctOption, explanation: question.explanation});
    assert.equal(result.score, 10);
    assert.equal(result.correctOption, question.correctOption);
    assert.equal(result.idealAnswer, question.explanation);
    const wrong = await post("/viva/evaluate", {isMcq: true, userAnswer: "A tempting answer", selectedOption: "A", correctOption: "B"});
    assert.equal(wrong.score, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
