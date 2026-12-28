export type QuizQuestion = {
  question: string
  options: string[]
  answer: number
  explanation: string
}

export function scoreQuiz(answers: number[], picks: (number | null)[]): { correct: number; score: number } {
  const correct = answers.filter((answer, index) => picks[index] === answer).length
  const score = answers.length === 0 ? 0 : Math.round((correct * 100) / answers.length)
  return { correct, score }
}
