import test from "node:test";
import assert from "node:assert/strict";
import { rewardForAttempt, summarizeProgress } from "./progress.js";

test("combines an imported aggregate with newer attempts without losing lifetime totals", () => {
  const archive = {kind: "archive", count: 80, total: 620, history: [{date: "2026-01-01", score: 5}]};
  const attempt = {date: "2026-12-01", score: 10, mode: "Practice"};
  assert.deepEqual(summarizeProgress([archive, attempt]), {count: 81, total: 630, coins: 0, history: [attempt, ...archive.history]});
});

test("rewards correct practice answers and completed interviews", () => {
  assert.equal(rewardForAttempt("Practice", 10), 10);
  assert.equal(rewardForAttempt("Practice", 0), 0);
  assert.equal(rewardForAttempt("Mock interview", 4), 20);
  assert.equal(rewardForAttempt("Other", 10), 0);
});

test("keeps coins beyond recent history and in imported progress", () => {
  const attempts = Array.from({length: 60}, () => ({date: "2026-01-01", score: 10, coins: 10}));
  const archive = {kind: "archive", count: 80, total: 500, coins: 35, history: []};
  assert.equal(summarizeProgress([archive, ...attempts]).coins, 635);
});

test("limits recent activity while retaining totals for every attempt", () => {
  const attempts = Array.from({length: 60}, (_, i) => ({date: new Date(2026, 0, i + 1).toISOString(), score: 8}));
  const stats = summarizeProgress(attempts);
  assert.equal(stats.count, 60);
  assert.equal(stats.total, 480);
  assert.equal(stats.history.length, 50);
  assert.equal(stats.history[0].date, attempts[59].date);
});
