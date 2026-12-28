import { expect, test } from 'vitest'
import { scoreQuiz } from './quiz.ts'

test('3문항 중 2개 정답이고 안 푼 문항이 있으면 correct 2, score 67이다', () => {
  expect(scoreQuiz([0, 1, 2], [0, null, 2])).toEqual({ correct: 2, score: 67 })
})

test('모두 안 풀면 0점, 모두 맞히면 100점이다', () => {
  expect(scoreQuiz([1, 3], [null, null])).toEqual({ correct: 0, score: 0 })
  expect(scoreQuiz([1, 3], [1, 3])).toEqual({ correct: 2, score: 100 })
})
