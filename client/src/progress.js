export const emptyProgress = () => ({count: 0, total: 0, coins: 0, history: []});

export function rewardForAttempt(mode, score) {
  if (mode === "Practice") return Number(score) === 10 ? 10 : 0;
  return mode === "Mock interview" ? 20 : 0;
}

export function summarizeProgress(records) {
  const result = emptyProgress();
  for (const item of records) {
    if (item.kind === "archive") {
      result.count += Number(item.count) || 0;
      result.total += Number(item.total) || 0;
      result.coins += Number(item.coins) || 0;
      result.history.push(...(Array.isArray(item.history) ? item.history : []));
    } else {
      result.count++;
      result.total += Number(item.score) || 0;
      result.coins += Number(item.coins) || 0;
      result.history.push(item);
    }
  }
  result.history.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  result.history = result.history.slice(0, 50);
  return result;
}
