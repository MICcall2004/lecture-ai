import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import ExamList, { documentLabel } from './ExamList.tsx'

function jsonResponse(data: object) {
  return new Response(JSON.stringify(data), { status: 200 })
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('formats exam names, opens done exams on click, and shows running status', async () => {
  const exams = [
    { name: 'exam-2026-12-28-2', status: 'done', error: null },
    { name: 'exam-2026-12-28', status: 'done', error: null },
    { name: 'exam', status: 'writing_exam', error: null },
    { name: 'exam-2026-12-27', status: 'queued', error: null },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(exams))))
  const onOpen = vi.fn()
  render(<ExamList course="os" onOpen={onOpen} />)

  fireEvent.click(await screen.findByRole('button', { name: '12월 28일 시험자료' }))
  expect(onOpen).toHaveBeenCalledWith('exam-2026-12-28')
  fireEvent.click(screen.getByRole('button', { name: '12월 28일 시험자료 2' }))
  expect(onOpen).toHaveBeenCalledWith('exam-2026-12-28-2')
  expect(screen.queryByRole('button', { name: '첫 시험자료' })).toBeNull()
  expect(screen.queryByRole('button', { name: '12월 27일 시험자료' })).toBeNull()
  expect(screen.getByText('첫 시험자료')).toBeTruthy()
  expect(screen.getAllByText('만들기 완료')).toHaveLength(2)
  expect(screen.getAllByText('만드는 중')).toHaveLength(2)
  const items = screen.getAllByRole('listitem')
  expect(items[1].querySelector('.date')?.textContent).toBe('12월28')
  expect(items[2].querySelector('.sq')).toBeTruthy()
  expect(items[3].querySelector('.date')?.className).toBe('date run')
})

test('shows failed error text and empty or load error messages', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        jsonResponse([{ name: 'exam', status: 'failed', error: 'Gemini 응답 없음' }]),
      ),
    ),
  )
  render(<ExamList course="ml" onOpen={() => {}} />)
  expect(await screen.findByText('Gemini 응답 없음')).toBeTruthy()
  expect(screen.getByText('첫 시험자료')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '첫 시험자료' })).toBeNull()

  cleanup()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))
  render(<ExamList course="ml" onOpen={() => {}} />)
  expect(await screen.findByText('아직 시험자료가 없어요')).toBeTruthy()

  cleanup()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 500 }))))
  render(<ExamList course="ml" onOpen={() => {}} />)
  expect((await screen.findByRole('alert')).textContent).toBe('시험자료를 불러오지 못했어요')
})

test('reloads every 3 seconds and stops after unmount', async () => {
  vi.useFakeTimers()
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([{ name: 'exam', status: 'writing_exam', error: null }]))
    .mockResolvedValueOnce(jsonResponse([{ name: 'exam', status: 'done', error: null }]))
  vi.stubGlobal('fetch', fetchMock)
  const { unmount } = render(<ExamList course="ml" onOpen={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(2999))
  expect(screen.getByText('만드는 중')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(screen.getByRole('button', { name: '첫 시험자료' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(2)

  unmount()
  await vi.advanceTimersByTimeAsync(9000)
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('documentLabel formats note and exam urls', () => {
  expect(documentLabel('/api/courses/os/lectures/2026-12-21-1/note')).toEqual({
    tag: '강의노트',
    name: '2026년 12월 21일',
  })
  expect(documentLabel('/api/courses/os/exams/exam')).toEqual({
    tag: '시험자료',
    name: '첫 시험자료',
  })
  expect(documentLabel('/api/courses/os/exams/exam-2026-12-27')).toEqual({
    tag: '시험자료',
    name: '12월 27일 시험자료',
  })
})

test('marks only the open exam row button with aria-current and none when openPath is empty', async () => {
  const exams = [
    { name: 'exam-2026-12-28', status: 'done', error: null },
    { name: 'exam-2026-12-28-2', status: 'done', error: null },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(exams))))
  const { rerender } = render(
    <ExamList course="os" onOpen={() => {}} openPath="exams/exam-2026-12-28" />,
  )

  const openButton = await screen.findByRole('button', { name: '12월 28일 시험자료' })
  const otherButton = screen.getByRole('button', { name: '12월 28일 시험자료 2' })
  expect(openButton.getAttribute('aria-current')).toBe('true')
  expect(otherButton.hasAttribute('aria-current')).toBe(false)

  rerender(<ExamList course="os" onOpen={() => {}} openPath="" />)
  expect(openButton.hasAttribute('aria-current')).toBe(false)
  expect(otherButton.hasAttribute('aria-current')).toBe(false)
})

test('deletes exam when editing, reloads list, and closes if open', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([{ name: 'exam-2026-12-28', status: 'done', error: null }]))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  const onOpen = vi.fn()
  render(<ExamList course="영어" onOpen={onOpen} openPath="exams/exam-2026-12-28" editing />)

  fireEvent.click(await screen.findByRole('button', { name: '12월 28일 시험자료 삭제' }))
  expect(fetchMock).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))
  expect(await screen.findByText('아직 시험자료가 없어요')).toBeTruthy()
  const examsUrl = `/api/courses/${encodeURIComponent('영어')}/exams`
  expect(fetchMock).toHaveBeenNthCalledWith(2, `${examsUrl}/exam-2026-12-28`, { method: 'DELETE' })
  expect(fetchMock).toHaveBeenNthCalledWith(3, examsUrl)
  expect(onOpen).toHaveBeenCalledWith('')
})
