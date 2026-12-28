import { expect, test } from 'vitest'
import { parseExam } from './exam.ts'

const summary = '## 핵심 개념 요약\n\n### 페이징\n주소를 나눈다.\n\n---\n\n'
const terms =
  '## 용어 정리표\n\n| 용어 | 영어 원문 | 설명 |\n| --- | --- | --- |\n| **페이지** | page | `a \\| b` 블록 |\n\n---\n\n'

function examWith(question: string) {
  return `# 시험공부\n\n${summary}${terms}## 예상 문제와 답\n\n${question}`
}

test('섹션별로 요약, 용어, 문제를 나눈다', () => {
  const exam = parseExam(
    examWith('### 문제 1\n이유는?\n\n- **모범 답안**:\n  - 캐시\n\n---\n\n### 문제 2\n또?\n\n**모범 답안**: 둘째'),
  )
  expect(exam?.summary).toBe('### 페이징\n주소를 나눈다.')
  expect(exam?.terms).toEqual([{ word: '페이지', english: 'page', desc: '`a | b` 블록' }])
  expect(exam?.questions).toEqual([
    { title: '문제 1', question: '이유는?', answer: '- **모범 답안**:\n  - 캐시' },
    { title: '문제 2', question: '또?', answer: '**모범 답안**: 둘째' },
  ])
})

test('답 표시가 없는 문제는 answer가 빈 문자열이다', () => {
  expect(parseExam(examWith('### 문제 1\n이유는?'))?.questions).toEqual([
    { title: '문제 1', question: '이유는?', answer: '' },
  ])
})

test('섹션이나 문제가 없으면 null이다', () => {
  const question = '## 예상 문제와 답\n\n### 문제 1\n이유는?'
  expect(parseExam(terms + question)).toBeNull()
  expect(parseExam(summary + question)).toBeNull()
  expect(parseExam(summary + terms)).toBeNull()
  expect(parseExam(examWith('문제가 없다'))).toBeNull()
})
