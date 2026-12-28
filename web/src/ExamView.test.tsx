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
  expect(card?.contains(screen.getByText('고정 크기 블록'))).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: '문제 2' }))
  expect(card?.contains(screen.getByText('단편화란?'))).toBe(true)
})

test('형식이 다른 전체 글도 카드 안에, 뒤로는 카드 밖에 그린다', async () => {
  stubExam('# 자유 형식\n\n본문')
  const { container } = render(<ExamView url={examUrl} onBack={() => {}} />)

  const body = await screen.findByText('본문')
  const card = container.querySelector('.card')
  expect(card?.contains(body)).toBe(true)
  expect(card?.contains(screen.getByRole('button', { name: '뒤로' }))).toBe(false)
})
