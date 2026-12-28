import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import ExamView from './ExamView.tsx'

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
