import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import NoteView from './NoteView.tsx'

function noteResponse(title: string | null, markdown: string) {
  return new Response(JSON.stringify({ title, markdown }), { status: 200 })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('fetches note and renders markdown heading and paragraph', async () => {
  const noteUrl = `/api/courses/${encodeURIComponent('영어 회화')}/lectures/${encodeURIComponent('week 4')}/note`
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      noteResponse('운영체제 개요', '# 운영체제 개요\n\n프로세스는 실행 중인 프로그램이다.'),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  render(<NoteView url={noteUrl} onBack={() => {}} />)

  expect(screen.getByText('불러오는 중…')).toBeTruthy()
  expect(await screen.findByRole('heading', { name: '운영체제 개요' })).toBeTruthy()
  expect(screen.getByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(screen.queryByText('불러오는 중…')).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith(noteUrl)
})

test('renders markdown table', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(noteResponse(null, '| a | b |\n|---|---|\n| 1 | 2 |'))),
  )
  render(<NoteView url="/api/courses/os/exams/exam-2026-12-28" onBack={() => {}} />)

  expect(await screen.findByRole('table')).toBeTruthy()
  expect(screen.getByText('a')).toBeTruthy()
  expect(screen.getByText('2')).toBeTruthy()
})

test('shows alert message on 404 or network failure', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 404 }))))
  render(<NoteView url="/api/courses/os/lectures/2026-12-20-1/note" onBack={() => {}} />)
  expect((await screen.findByRole('alert')).textContent).toBe('노트를 불러오지 못했어요')

  cleanup()
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network'))))
  render(<NoteView url="/api/courses/os/lectures/2026-12-20-1/note" onBack={() => {}} />)
  expect((await screen.findByRole('alert')).textContent).toBe('노트를 불러오지 못했어요')
})

test('calls onBack when back button is clicked', () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  const onBack = vi.fn()
  render(<NoteView url="/api/courses/os/lectures/2026-12-20-1/note" onBack={onBack} />)

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(onBack).toHaveBeenCalledTimes(1)
})

test('shows document tag and date above title inside note card', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(noteResponse('가상 메모리', '# 가상 메모리\n\n본문'))),
  )
  const { container } = render(
    <NoteView url="/api/courses/os/lectures/2026-12-21-1/note" onBack={() => {}} />,
  )

  const heading = await screen.findByRole('heading', { name: '가상 메모리' })
  const note = container.querySelector('.note')
  const tag = screen.getByText('강의노트')
  const name = screen.getByText('2026년 12월 21일')
  expect(note?.contains(tag)).toBe(true)
  expect(note?.contains(name)).toBe(true)
  expect(tag.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})
