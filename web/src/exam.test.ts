import { expect, test } from 'vitest'
import { parseExam, resolveImages, splitSummary } from './exam.ts'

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

test('인용문과 주제 2개를 3조각으로 나누고 번호와 제목을 분리한다', () => {
  const text = `> **핵심 포인트**
> TLB를 이해한다.

### 1. 가상 메모리
주소 변환

### 페이지 교체
시계 알고리즘`
  expect(splitSummary(text)).toEqual([
    { number: '', title: '', body: '> **핵심 포인트**\n> TLB를 이해한다.' },
    { number: '1', title: '가상 메모리', body: '주소 변환' },
    { number: '', title: '페이지 교체', body: '시계 알고리즘' },
  ])
})

test('소제목이 없는 요약은 1조각이다', () => {
  expect(splitSummary('주소를 나눈다.')).toEqual([{ number: '', title: '', body: '주소를 나눈다.' }])
})

test('최상위 라벨 목록을 소제목과 다음 줄 설명으로 바꾼다', () => {
  const text = `### 1. 가상 메모리
- **구조**: 페이지로 나눈다.
- **구조:** 프레임으로 나눈다.
* **매핑**: 페이지 테이블을 쓴다.
* **TLB:** 소형 캐시다.`
  expect(splitSummary(text)).toEqual([
    {
      number: '1',
      title: '가상 메모리',
      body: '- #### 구조\n  페이지로 나눈다.\n- #### 구조\n  프레임으로 나눈다.\n- #### 매핑\n  페이지 테이블을 쓴다.\n- #### TLB\n  소형 캐시다.',
    },
  ])
})

test('조각 끝의 구분선은 지우고 빈 조각은 버린다', () => {
  const text = `---

### 1. 첫째
내용 1

---

### 2. 둘째
내용 2

---`
  expect(splitSummary(text)).toEqual([
    { number: '1', title: '첫째', body: '내용 1' },
    { number: '2', title: '둘째', body: '내용 2' },
  ])
})

test('하위 목록, 콜론 없는 굵은 글씨, 문장 중간의 굵은 글씨는 그대로 둔다', () => {
  const text = `### 1. 예외
- **구조**: 바깥 설명
  - **하위**: 들여쓴 목록
- **중요** 뒤에 콜론 없는 줄
문장 중간의 **굵은**: 글씨`
  expect(splitSummary(text)).toEqual([
    {
      number: '1',
      title: '예외',
      body: '- #### 구조\n  바깥 설명\n  - **하위**: 들여쓴 목록\n- **중요** 뒤에 콜론 없는 줄\n문장 중간의 **굵은**: 글씨',
    },
  ])
})

test('설명 없이 콜론으로 끝나고 하위 목록이 이어지는 줄도 라벨로 바꾼다', () => {
  const text = `### 1. 특징
- **장점**:
  - 빠르다
- **단점:**
  - 복잡하다
* **주의**:
  - 메모리`
  expect(splitSummary(text)).toEqual([
    {
      number: '1',
      title: '특징',
      body: '- #### 장점\n  - 빠르다\n- #### 단점\n  - 복잡하다\n- #### 주의\n  - 메모리',
    },
  ])
})

test('resolveImages는 exam_images 링크만 API 경로로 바꾸고 외부 링크는 그대로 둔다', () => {
  const markdown = [
    '![페이지 테이블](exam_images/exam/1.jpg)',
    '![외부 그림](https://example.com/a.jpg)',
    '[참고](https://example.com/exam_images/exam/1.jpg)',
    '![다른 그림](exam_images/exam/2.jpg)',
  ].join('\n\n')

  expect(resolveImages(markdown, '/api/courses/os/exams/exam')).toBe(
    [
      '![페이지 테이블](/api/courses/os/exam_images/exam/1.jpg)',
      '![외부 그림](https://example.com/a.jpg)',
      '[참고](https://example.com/exam_images/exam/1.jpg)',
      '![다른 그림](/api/courses/os/exam_images/exam/2.jpg)',
    ].join('\n\n'),
  )
})

test('resolveImages는 이미 인코딩된 한글 과목 주소를 이중 인코딩하지 않는다', () => {
  const result = resolveImages(
    '![그림](exam_images/exam/1.jpg)',
    '/api/courses/%EC%9A%B4%EC%98%81%20%EC%B2%B4%EC%A0%9C/exams/exam',
  )
  expect(result).toBe('![그림](/api/courses/%EC%9A%B4%EC%98%81%20%EC%B2%B4%EC%A0%9C/exam_images/exam/1.jpg)')
  expect(result).not.toContain('%25')
})
