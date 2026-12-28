import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import ExamList from './ExamList.tsx'

function jsonResponse(data: object) {
  return new Response(JSON.stringify(data), { status: 200 })
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('opens done exam on click and shows creating status for queued and writing_exam', async () => {
  const exams = [
    { name: 'exam-2026-12-28', status: 'done', error: null },
    { name: 'exam', status: 'writing_exam', error: null },
    { name: 'exam-2026-12-27', status: 'queued', error: null },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(exams))))
  const onOpen = vi.fn()
  render(<ExamList course="os" onOpen={onOpen} />)

  expect(screen.getByRole('heading', { level: 3, name: '시험자료' })).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: 'exam-2026-12-28' }))
  expect(onOpen).toHaveBeenCalledWith('exam-2026-12-28')
  expect(screen.queryByRole('button', { name: 'exam' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'exam-2026-12-27' })).toBeNull()
  expect(screen.getByText('exam')).toBeTruthy()
  expect(screen.getAllByText('만드는 중')).toHaveLength(2)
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
  expect(screen.queryByRole('button', { name: 'exam' })).toBeNull()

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
  expect(screen.getByRole('button', { name: 'exam' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(2)

  unmount()
  await vi.advanceTimersByTimeAsync(9000)
  expect(fetchMock).toHaveBeenCalledTimes(2)
})
