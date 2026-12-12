// The question response already contains the answer and explanation, so an MCQ
// can be graded without a network request.
export function evaluateMcq(question, choice) {
  const correctOption = typeof question?.correctOption === "string" ? question.correctOption.trim().toUpperCase() : "";
  const index = Array.isArray(question?.options) ? question.options.indexOf(choice) : -1;
  if (!/^[A-D]$/.test(correctOption) || index < 0 || index > 3) throw new Error("Question cannot be graded");
  const isCorrect = "ABCD"[index] === correctOption;
  return {
    score: isCorrect ? 10 : 0,
    correctOption,
    verdict: isCorrect ? "Correct option" : "Incorrect option",
    feedback: isCorrect ? `Correct: option ${correctOption}.` : `The correct answer is option ${correctOption}.`,
    idealAnswer: question.explanation || `The correct option is **${correctOption}**.`,
  };
}
