import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import LectureList from './LectureList.tsx'

const failed = {
  id: '2026-12-01-1',
  date: '2026-12-01',
  title: null,
  status: 'failed',
  error: 'Gemini 응답 없음',
}
const queued = { ...failed, status: 'queued', error: null }
const done = { ...failed, status: 'done', title: '경사 하강법', error: null }

function jsonResponse(data: object) {
  return new Response(JSON.stringify(data), { status: 200 })
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('shows text for each status and retry only for failed', async () => {
  const lectures = [
    { ...queued, id: '2026-12-21-1', date: '2026-12-21' },
    { ...queued, id: '2026-12-20-1', date: '2026-12-20', status: 'transcribing' },
    { ...queued, id: '2026-12-19-1', date: '2026-12-19', status: 'writing_notes' },
    { ...done, id: '2026-12-18-1', date: '2026-12-18' },
    failed,
    { ...done, id: 'week 4', date: null, title: null },
    { ...failed, id: 'week 3', date: null },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(lectures))))
  render(<LectureList course="ml" onBack={() => {}} />)
  expect(screen.getByText('불러오는 중…')).toBeTruthy()

  expect((await screen.findAllByRole('listitem')).map((item) => item.textContent)).toEqual([
    '2112월처리 중대기 중',
    '2012월처리 중전사 중',
    '1912월처리 중노트 생성 중',
    '1812월경사 하강법노트 완료',
    '112월처리 실패Gemini 응답 없음다시 시도',
    'week 4노트 완료',
    '처리 실패week 3Gemini 응답 없음다시 시도',
  ])
  expect(screen.queryByText('불러오는 중…')).toBeNull()
})

test('retry sends request and reloads list right away', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([{ ...failed, id: 'week 3' }]))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockResolvedValueOnce(new Response('', { status: 202 }))
    .mockResolvedValueOnce(jsonResponse([{ ...queued, id: 'week 3' }]))
  vi.stubGlobal('fetch', fetchMock)
  render(<LectureList course="영어" onBack={() => {}} />)

  fireEvent.click(await screen.findByRole('button', { name: '다시 시도' }))
  expect((await screen.findByRole('alert')).textContent).toBe('다시 시도하지 못했어요')
  expect(fetchMock).toHaveBeenCalledTimes(2)

  fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
  expect(await screen.findByText('대기 중')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(4)
  const lecturesUrl = `/api/courses/${encodeURIComponent('영어')}/lectures`
  expect(fetchMock).toHaveBeenNthCalledWith(3, `${lecturesUrl}/week%203/retry`, { method: 'POST' })
  expect(fetchMock).toHaveBeenNthCalledWith(4, lecturesUrl)
})

test('reloads every 3 seconds and stops after leaving', async () => {
  vi.useFakeTimers()
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([queued]))
    .mockResolvedValueOnce(jsonResponse([done]))
  vi.stubGlobal('fetch', fetchMock)
  const { unmount } = render(<LectureList course="ml" onBack={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(2999))
  expect(screen.getByText('대기 중')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)

  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(screen.getByText('노트 완료')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(2)

  unmount()
  await vi.advanceTimersByTimeAsync(9000)
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('shows empty message when no lectures', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))
  render(<LectureList course="ml" onBack={() => {}} />)
  expect(await screen.findByText('아직 강의가 없어요')).toBeTruthy()
})

test('keeps list when refresh fails and clears error on next success', async () => {
  vi.useFakeTimers()
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([done]))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockResolvedValueOnce(jsonResponse([done]))
  vi.stubGlobal('fetch', fetchMock)
  render(<LectureList course="ml" onBack={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(screen.getByRole('alert').textContent).toBe('강의를 불러오지 못했어요')
  expect(screen.getByText('경사 하강법')).toBeTruthy()

  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('경사 하강법')).toBeTruthy()
})
