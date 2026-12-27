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

test('creates exam with POST and reloads list on 202 while disabling button during request', async () => {
  let resolvePost: (res: Response) => void = () => {}
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve
        }),
    )
    .mockResolvedValueOnce(jsonResponse([{ name: 'exam', status: 'queued', error: null }]))
  vi.stubGlobal('fetch', fetchMock)
  render(<ExamList course="영어" onOpen={() => {}} />)
  await screen.findByText('아직 시험자료가 없어요')

  const button = screen.getByRole('button', { name: '시험자료 만들기' })
  fireEvent.click(button)
  expect(button).toHaveProperty('disabled', true)

  await act(async () => {
    resolvePost(new Response(JSON.stringify({ name: 'exam' }), { status: 202 }))
  })
  expect(await screen.findByText('만드는 중')).toBeTruthy()
  expect(button).toHaveProperty('disabled', false)

  const examsUrl = `/api/courses/${encodeURIComponent('영어')}/exams`
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect(fetchMock).toHaveBeenNthCalledWith(1, examsUrl)
  expect(fetchMock).toHaveBeenNthCalledWith(2, examsUrl, { method: 'POST' })
  expect(fetchMock).toHaveBeenNthCalledWith(3, examsUrl)
})

test('shows alert message on POST 400 and other failures', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockResolvedValueOnce(new Response('', { status: 400 }))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockRejectedValueOnce(new Error('network'))
  vi.stubGlobal('fetch', fetchMock)
  render(<ExamList course="ml" onOpen={() => {}} />)
  await screen.findByText('아직 시험자료가 없어요')

  const button = screen.getByRole('button', { name: '시험자료 만들기' })
  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('노트가 없어서 만들 수 없어요')

  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('만들지 못했어요')

  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('만들지 못했어요')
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
