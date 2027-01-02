import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import ExamView from './ExamView.tsx'
import type { QuizQuestion } from './quiz.ts'

const examUrl = '/api/courses/os/exams/exam'
const examMarkdown = `## 핵심 개념 요약
주소를 나눈다.

## 용어 정리표
| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| 페이지 | page | 고정 크기 블록 |

## 예상 문제와 답
### 문제 1
TLB가 빠른 이유는?

**모범 답안**: 캐시에서 찾는다.

### 문제 2
단편화란?`

function stubExam(markdown: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ markdown }), { status: 200 }))),
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('요약을 먼저 보여주고 용어 탭에서 표를 카드로 보여준다', async () => {
  stubExam(examMarkdown)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  expect(await screen.findByText('주소를 나눈다.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '용어 1' }))
  expect(screen.getByRole('heading', { name: '페이지 page' })).toBeTruthy()
  expect(screen.getByText('고정 크기 블록')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(fetch).toHaveBeenCalledWith(examUrl)
})

test('답은 답 보기를 눌러야 보이고 답이 없는 문제에는 버튼이 없다', async () => {
  stubExam(examMarkdown)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  fireEvent.click(await screen.findByRole('button', { name: '문제 2' }))
  expect(screen.getByText('단편화란?')).toBeTruthy()
  expect(screen.queryByText(/캐시에서 찾는다/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '답 보기' }))
  expect(screen.getByText(/캐시에서 찾는다/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '답 숨기기' }))
  expect(screen.queryByText(/캐시에서 찾는다/)).toBeNull()
})

test('형식이 다르면 전체 글을 그대로 보여준다', async () => {
  stubExam('# 자유 형식\n\n본문')
  render(<ExamView url={examUrl} onBack={() => {}} />)

  expect(await screen.findByRole('heading', { name: '자유 형식' })).toBeTruthy()
  expect(screen.getByText('본문')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '요약' })).toBeNull()
})

test('불러오기 실패를 알리고 뒤로 버튼을 연결한다', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 404 }))))
  const onBack = vi.fn()
  render(<ExamView url={examUrl} onBack={onBack} />)

  expect((await screen.findByRole('alert')).textContent).toBe('시험자료를 불러오지 못했어요')
  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('탭 아래 내용은 카드 안에, 뒤로와 탭은 카드 밖에 그린다', async () => {
  stubExam(examMarkdown)
  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)

  const summary = await screen.findByText('주소를 나눈다.')
  const card = container.querySelector('.card')
  expect(card?.contains(summary)).toBe(true)
  expect(card?.contains(screen.getByRole('button', { name: '뒤로' }))).toBe(false)
  expect(card?.contains(screen.getByRole('button', { name: '요약' }))).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: '용어 1' }))
  expect(container.querySelector('.card')?.contains(screen.getByText('고정 크기 블록'))).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: '문제 2' }))
  expect(container.querySelector('.card')?.contains(screen.getByText('단편화란?'))).toBe(true)
})

test('형식이 다른 전체 글도 카드 안에, 뒤로는 카드 밖에 그린다', async () => {
  stubExam('# 자유 형식\n\n본문')
  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)

  const body = await screen.findByText('본문')
  const card = container.querySelector('.card')
  expect(card?.contains(body)).toBe(true)
  expect(card?.contains(screen.getByRole('button', { name: '뒤로' }))).toBe(false)
})

test('요약 탭은 인용문과 주제를 카드별로 나누고 번호·제목·라벨을 배치한다', async () => {
  stubExam(`## 핵심 개념 요약
> **시험 핵심 포인트**
> TLB를 설명할 수 있어야 한다.

### 1. 가상 메모리
- **구조**: 페이지로 나눈다.
  - **하위**: 세부 설명
- **매핑:** 프레임에 연결한다.

---

### 페이지 교체
- **시계**: LRU를 근사한다.
- **장점**:
  - 구현이 단순하다

## 용어 정리표
| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| 페이지 | page | 고정 크기 블록 |

## 예상 문제와 답
### 문제 1
이유는?`)

  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)
  expect(await screen.findByRole('heading', { level: 3, name: '가상 메모리' })).toBeTruthy()

  const cards = container.querySelectorAll('.card')
  expect(cards).toHaveLength(3)

  expect(cards[0].querySelector('.summary-head')).toBeNull()
  expect(cards[0].textContent).toContain('시험 핵심 포인트')

  expect(cards[1].querySelector('.summary-num')?.textContent).toBe('1')
  expect(cards[1].querySelector('h3')?.textContent).toBe('가상 메모리')
  const labels = Array.from(cards[1].querySelectorAll('h4')).map((el) => el.textContent)
  expect(labels).toEqual(['구조', '매핑'])
  expect(cards[1].querySelector('ul ul li')?.textContent).toContain('하위')

  expect(cards[2].querySelector('.summary-num')).toBeNull()
  expect(cards[2].querySelector('h3')?.textContent).toBe('페이지 교체')
  const items = cards[2].querySelectorAll(':scope > ul > li')
  expect(items).toHaveLength(2)
  expect(items[0].querySelector('h4')?.textContent).toBe('시계')
  expect(items[1].querySelector('h4')?.textContent).toBe('장점')
  expect(items[1].querySelector('ul li')?.textContent).toBe('구현이 단순하다')
})

test('뒤로와 탭 사이에 시험자료 태그와 이름을 보여주고 전체 글일 때도 보인다', async () => {
  stubExam(examMarkdown)
  const { container } = render(
    <ExamView url="/api/courses/os/exams/exam-2026-12-27" onBack={() => {}} />,
  )

  const back = screen.getByRole('button', { name: '뒤로' })
  const tab = await screen.findByRole('button', { name: '요약' })
  const tag = screen.getByText('시험자료')
  const name = screen.getByText('12월 27일 시험자료')
  expect(container.querySelector('.card')?.contains(tag)).toBe(false)
  expect(back.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(tag.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(name).toBeTruthy()

  cleanup()
  stubExam('# 자유 형식\n\n본문')
  const plain = render(<ExamView url={examUrl} onBack={() => {}} />)
  expect(await screen.findByRole('heading', { name: '자유 형식' })).toBeTruthy()
  expect(plain.container.querySelector('.card')?.contains(screen.getByText('시험자료'))).toBe(false)
  expect(screen.getByText('첫 시험자료')).toBeTruthy()
})

test('요약 탭 카드 안에 설명 그림과 캡션 글자를 보여준다', async () => {
  stubExam(`## 핵심 개념 요약
### 1. 가상 메모리
주소를 나눈다.

![페이지 테이블 구조](exam_images/exam/1.jpg)

페이지 테이블 구조 (AI 생성 그림)

## 용어 정리표
| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| 페이지 | page | 고정 크기 블록 |

## 예상 문제와 답
### 문제 1
이유는?`)

  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)

  const img = await screen.findByRole('img', { name: '페이지 테이블 구조' })
  const caption = screen.getByText('페이지 테이블 구조 (AI 생성 그림)')
  const card = container.querySelector('.summary-card')
  expect(img.getAttribute('src')).toBe('/api/courses/os/exam_images/exam/1.jpg')
  expect(card?.contains(img)).toBe(true)
  expect(card?.contains(caption)).toBe(true)
})

const sampleQuiz = [
  {
    question: 'TLB의 역할은?',
    options: ['주소 변환 캐시', '디스크 스케줄링', '교착상태 탐지', '파일 압축'],
    answer: 0,
    explanation: 'TLB는 최근 페이지 테이블 항목을 캐싱한다.',
  },
  {
    question: '외부 단편화가 생기는 방식은?',
    options: ['페이징', '세그멘테이션', '캐시', '파이프라인'],
    answer: 1,
    explanation: '세그멘테이션은 가변 크기여서 외부 단편화가 생긴다.',
  },
]

function stubExamWithQuiz(quiz: QuizQuestion[] | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ markdown: examMarkdown, quiz }), { status: 200 }))),
  )
}

test('quiz가 있으면 모의시험 탭에서 답을 고르고 채점하면 점수, 정답, 해설이 보인다', async () => {
  stubExamWithQuiz(sampleQuiz)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  fireEvent.click(await screen.findByRole('button', { name: '모의시험' }))
  expect(screen.getByText('0 / 2 풀이 완료')).toBeTruthy()

  const firstPick = screen.getByRole('radio', { name: '주소 변환 캐시' })
  const secondPick = screen.getByRole('radio', { name: '페이징' })
  expect(firstPick.getAttribute('name')).not.toBe(secondPick.getAttribute('name'))

  fireEvent.click(screen.getByText('주소 변환 캐시'))
  expect(screen.getByText('1 / 2 풀이 완료')).toBeTruthy()
  fireEvent.click(screen.getByText('페이징'))
  expect(screen.getByText('2 / 2 풀이 완료')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '채점하기' }))
  expect(screen.getByText('50점 · 1 / 2 정답')).toBeTruthy()
  expect(screen.getAllByText('정답')).toHaveLength(2)
  expect(screen.getAllByText('내 답')).toHaveLength(2)
  expect(screen.getByText('TLB는 최근 페이지 테이블 항목을 캐싱한다.')).toBeTruthy()
  expect(screen.getByText('세그멘테이션은 가변 크기여서 외부 단편화가 생긴다.')).toBeTruthy()
  expect(firstPick).toHaveProperty('disabled', true)
  expect(secondPick).toHaveProperty('disabled', true)
})

test('틀린 문제만 보기는 틀린 문항만 남기고 다시 풀기는 선택과 채점을 지운다', async () => {
  stubExamWithQuiz(sampleQuiz)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  fireEvent.click(await screen.findByRole('button', { name: '모의시험' }))
  fireEvent.click(screen.getByText('주소 변환 캐시'))
  fireEvent.click(screen.getByText('페이징'))
  fireEvent.click(screen.getByRole('button', { name: '채점하기' }))

  fireEvent.click(screen.getByRole('button', { name: '틀린 문제만 보기' }))
  expect(screen.queryByText(/TLB의 역할은\?/)).toBeNull()
  expect(screen.getByText(/외부 단편화가 생기는 방식은\?/)).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '다시 풀기' }))
  expect(screen.getByText('0 / 2 풀이 완료')).toBeTruthy()
  expect(screen.getByText(/TLB의 역할은\?/)).toBeTruthy()
  expect(screen.queryByText('50점 · 1 / 2 정답')).toBeNull()
  const radio = screen.getByRole('radio', { name: '주소 변환 캐시' })
  expect(radio).toHaveProperty('checked', false)
  expect(radio).toHaveProperty('disabled', false)
})

test('요약 탭에 갔다 와도 고른 답이 남는다', async () => {
  stubExamWithQuiz(sampleQuiz)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  fireEvent.click(await screen.findByRole('button', { name: '모의시험' }))
  fireEvent.click(screen.getByText('세그멘테이션'))
  expect(screen.getByText('1 / 2 풀이 완료')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '요약' }))
  expect(screen.getByText('주소를 나눈다.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '모의시험' }))
  expect(screen.getByText('1 / 2 풀이 완료')).toBeTruthy()
  expect(screen.getByRole('radio', { name: '세그멘테이션' })).toHaveProperty('checked', true)
})

test('quiz가 null이면 모의시험 탭이 없다', async () => {
  stubExamWithQuiz(null)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  expect(await screen.findByText('주소를 나눈다.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '모의시험' })).toBeNull()
})

test('하나도 안 풀고 채점하기를 눌러도 0점으로 채점된다', async () => {
  stubExamWithQuiz(sampleQuiz)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  fireEvent.click(await screen.findByRole('button', { name: '모의시험' }))
  fireEvent.click(screen.getByRole('button', { name: '채점하기' }))
  expect(screen.getByText('0점 · 0 / 2 정답')).toBeTruthy()
  expect(screen.getAllByText('정답')).toHaveLength(2)
  expect(screen.queryByText('내 답')).toBeNull()
})

const tocMarkdown = `## 핵심 개념 요약
### 1. 가상 메모리
주소를 나눈다.

### 페이지 교체
LRU를 근사한다.

## 용어 정리표
| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| 페이지 | page | 고정 크기 블록 |

## 예상 문제와 답
### 문제 1
이유는?`

test('주제 2개면 목차에 링크 2개가 순서대로 보인다', async () => {
  stubExam(tocMarkdown)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  const nav = await screen.findByRole('navigation', { name: '주제 목차' })
  const links = within(nav).getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['1. 가상 메모리', '페이지 교체'])
})

test('각 링크의 href는 해당 주제 카드의 id를 가리킨다', async () => {
  stubExam(tocMarkdown)
  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)

  const nav = await screen.findByRole('navigation', { name: '주제 목차' })
  const links = within(nav).getAllByRole('link')
  const cards = container.querySelectorAll('.summary-card')
  expect(links.map((link) => link.getAttribute('href'))).toEqual([`#${cards[0].id}`, `#${cards[1].id}`])
  expect(cards[0].id).toBe('topic-0')
  expect(cards[1].id).toBe('topic-1')
  expect(cards[0].querySelector('h3')?.textContent).toBe('가상 메모리')
  expect(cards[1].querySelector('h3')?.textContent).toBe('페이지 교체')
})

test('제목 없는 머리말은 목차에서 빠진다', async () => {
  stubExam(`## 핵심 개념 요약
> 시험 핵심 포인트

### 1. 가상 메모리
주소를 나눈다.

### 2. 페이지 교체
LRU를 근사한다.

## 용어 정리표
| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| 페이지 | page | 고정 크기 블록 |

## 예상 문제와 답
### 문제 1
이유는?`)
  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)

  const nav = await screen.findByRole('navigation', { name: '주제 목차' })
  const links = within(nav).getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['1. 가상 메모리', '2. 페이지 교체'])
  const cards = container.querySelectorAll('.summary-card')
  expect(cards).toHaveLength(3)
  expect(links.map((link) => link.getAttribute('href'))).toEqual(['#topic-1', '#topic-2'])
  expect(cards[1].id).toBe('topic-1')
  expect(cards[2].id).toBe('topic-2')
})

test('제목 있는 주제가 2개 미만이면 목차가 없다', async () => {
  stubExam(`## 핵심 개념 요약
> 시험 핵심 포인트

### 1. 가상 메모리
주소를 나눈다.

## 용어 정리표
| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| 페이지 | page | 고정 크기 블록 |

## 예상 문제와 답
### 문제 1
이유는?`)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  expect(await screen.findByRole('heading', { level: 3, name: '가상 메모리' })).toBeTruthy()
  expect(screen.queryByRole('navigation', { name: '주제 목차' })).toBeNull()
})

test('용어 탭으로 바꾸면 목차가 없다', async () => {
  stubExam(tocMarkdown)
  render(<ExamView url={examUrl} onBack={() => {}} />)

  expect(await screen.findByRole('navigation', { name: '주제 목차' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '용어 1' }))
  expect(screen.queryByRole('navigation', { name: '주제 목차' })).toBeNull()
})
