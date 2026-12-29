import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) =>
      init === undefined ? handler(url) : handler(url, init),
    ),
  )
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
  stubFetch(vi.fn(() => Promise.resolve(jsonResponse(lectures))))
  render(<LectureList course="ml" onOpen={() => {}} />)
  expect(screen.getByText('불러오는 중…')).toBeTruthy()

  const items = await screen.findAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual([
    '12월2112월 21일 강의대기 중처리 중',
    '12월2012월 20일 강의받아 적는 중처리 중',
    '12월1912월 19일 강의노트 생성 중처리 중',
    '12월18경사 하강법노트 완료완료',
    '12월112월 1일 강의Gemini 응답 없음다시 시도',
    'week 4노트 완료완료',
    'week 3Gemini 응답 없음다시 시도',
  ])
  expect(items.slice(0, 3).map((item) => item.querySelectorAll('.prog .on').length)).toEqual([
    1, 2, 3,
  ])
  expect(items[0].querySelector('.date')?.className).toBe('date run')
  expect(items[3].querySelector('.date')?.className).toBe('date')
  expect(items[4].querySelector('.date')?.className).toBe('date bad')
  expect(items[4].querySelector('button')?.className).toBe('mini')
  expect(screen.queryByText('불러오는 중…')).toBeNull()
})

test('retry sends request and reloads list right away', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([{ ...failed, id: 'week 3' }]))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockResolvedValueOnce(new Response('', { status: 202 }))
    .mockResolvedValueOnce(jsonResponse([{ ...queued, id: 'week 3' }]))
  stubFetch(fetchMock)
  render(<LectureList course="영어" onOpen={() => {}} />)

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
  stubFetch(fetchMock)
  const { unmount } = render(<LectureList course="ml" onOpen={() => {}} />)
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

test('keeps list when refresh fails and clears error on next success', async () => {
  vi.useFakeTimers()
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([done]))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockResolvedValueOnce(jsonResponse([done]))
  stubFetch(fetchMock)
  render(<LectureList course="ml" onOpen={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(screen.getByRole('alert').textContent).toBe('강의를 불러오지 못했어요')
  expect(screen.getByText('경사 하강법')).toBeTruthy()

  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('경사 하강법')).toBeTruthy()
})

test('uploads file as FormData and reloads list on 201', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockResolvedValueOnce(new Response(JSON.stringify({ id: '2026-12-01-1' }), { status: 201 }))
    .mockResolvedValueOnce(jsonResponse([queued]))
  stubFetch(fetchMock)
  render(<LectureList course="영어" onOpen={() => {}} />)
  await screen.findByText('아직 강의가 없어요')

  const input = screen.getByLabelText('수업 녹음 올리기')
  Object.defineProperty(input, 'value', {
    value: 'C:\\fakepath\\lecture.m4a',
    writable: true,
    configurable: true,
  })
  const file = new File(['audio'], 'lecture.m4a', { type: 'audio/mp4' })
  fireEvent.change(input, { target: { files: [file] } })

  expect(await screen.findByText('대기 중')).toBeTruthy()
  const lecturesUrl = `/api/courses/${encodeURIComponent('영어')}/lectures`
  expect(fetchMock).toHaveBeenCalledTimes(3)
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe(lecturesUrl)
  expect(init.method).toBe('POST')
  expect(init.body).toBeInstanceOf(FormData)
  expect(init.body.get('file')).toBe(file)
  expect(fetchMock).toHaveBeenNthCalledWith(3, lecturesUrl)
  expect(input).toHaveProperty('value', '')
})

test('shows uploading text and disables input while POST is pending', async () => {
  let resolveUpload: (res: Response) => void = () => {}
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve
        }),
    )
    .mockResolvedValueOnce(jsonResponse([queued]))
  stubFetch(fetchMock)
  render(<LectureList course="ml" onOpen={() => {}} />)
  await screen.findByText('아직 강의가 없어요')

  const input = screen.getByLabelText('수업 녹음 올리기')
  fireEvent.change(input, { target: { files: [new File(['a'], 'lecture.m4a')] } })

  expect(screen.getByText('올리는 중…')).toBeTruthy()
  expect(input).toHaveProperty('disabled', true)

  await act(async () => {
    resolveUpload(new Response(JSON.stringify({ id: '2026-12-01-1' }), { status: 201 }))
  })
  expect(await screen.findByText('대기 중')).toBeTruthy()
  expect(screen.queryByText('올리는 중…')).toBeNull()
  expect(input).toHaveProperty('disabled', false)
})

test('shows upload error messages for 400, 413, and other failures', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockResolvedValueOnce(new Response('', { status: 400 }))
    .mockResolvedValueOnce(new Response('', { status: 413 }))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockRejectedValueOnce(new Error('network'))
  stubFetch(fetchMock)
  render(<LectureList course="ml" onOpen={() => {}} />)
  await screen.findByText('아직 강의가 없어요')

  const input = screen.getByLabelText('수업 녹음 올리기')
  fireEvent.change(input, { target: { files: [new File(['a'], 'bad.txt')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('지원하지 않는 파일 형식이에요')

  fireEvent.change(input, { target: { files: [new File(['a'], 'big.m4a')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('파일이 너무 커요(500MB까지)')

  fireEvent.change(input, { target: { files: [new File(['a'], 'fail.m4a')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('올리지 못했어요')

  fireEvent.change(input, { target: { files: [new File(['a'], 'net.m4a')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('올리지 못했어요')
  expect(fetchMock).toHaveBeenCalledTimes(5)
})

test('sends retry POST only once when clicked twice before response', async () => {
  let resolveRetry: (res: Response) => void = () => {}
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([failed]))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRetry = resolve
        }),
    )
    .mockResolvedValueOnce(jsonResponse([queued]))
  stubFetch(fetchMock)
  render(<LectureList course="ml" onOpen={() => {}} />)

  const button = await screen.findByRole('button', { name: '다시 시도' })
  fireEvent.click(button)
  expect(button).toHaveProperty('disabled', true)
  fireEvent.click(button)
  expect(fetchMock).toHaveBeenCalledTimes(2)

  await act(async () => {
    resolveRetry(new Response('', { status: 202 }))
  })
  expect(await screen.findByText('대기 중')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(3)
})

test('opens done lecture on title button click while failed and queued titles are not buttons', async () => {
  const lectures = [
    { ...done, id: '2026-12-20-1', date: '2026-12-20', title: '운영체제 개요' },
    { ...failed, id: '2026-12-19-1', date: '2026-12-19' },
    { ...queued, id: '2026-12-18-1', date: '2026-12-18' },
  ]
  stubFetch(vi.fn(() => Promise.resolve(jsonResponse(lectures))))
  const onOpen = vi.fn()
  render(<LectureList course="os" onOpen={onOpen} />)

  fireEvent.click(await screen.findByRole('button', { name: '운영체제 개요' }))
  expect(onOpen).toHaveBeenCalledWith('2026-12-20-1')
  expect(screen.queryByRole('button', { name: '12월 19일 강의' })).toBeNull()
  expect(screen.queryByRole('button', { name: '12월 18일 강의' })).toBeNull()
})

test('marks only the open lecture row button with aria-current and none when openPath is empty', async () => {
  const lectures = [
    { ...done, id: 'week 4', date: null, title: '가상 메모리' },
    { ...done, id: '2026-12-20-1', date: '2026-12-20', title: '운영체제 개요' },
  ]
  stubFetch(vi.fn(() => Promise.resolve(jsonResponse(lectures))))
  const { rerender } = render(
    <LectureList course="os" onOpen={() => {}} openPath="lectures/week%204/note" />,
  )

  const openButton = await screen.findByRole('button', { name: '가상 메모리' })
  const otherButton = screen.getByRole('button', { name: '운영체제 개요' })
  expect(openButton.getAttribute('aria-current')).toBe('true')
  expect(otherButton.hasAttribute('aria-current')).toBe(false)

  rerender(<LectureList course="os" onOpen={() => {}} openPath="" />)
  expect(openButton.hasAttribute('aria-current')).toBe(false)
  expect(otherButton.hasAttribute('aria-current')).toBe(false)
})

test('deletes lecture only after confirmation, reloads list, and closes if open', async () => {
  const lectures = [
    { ...done, id: 'week 4', date: null, title: '가상 메모리' },
    { ...queued, id: '2026-12-20-1', date: '2026-12-20' },
  ]
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(lectures))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(jsonResponse([lectures[1]]))
    .mockResolvedValueOnce(new Response('', { status: 409 }))
  stubFetch(fetchMock)
  const onOpen = vi.fn()
  render(<LectureList course="영어" onOpen={onOpen} openPath="lectures/week%204/note" editing />)

  fireEvent.click(await screen.findByRole('button', { name: '가상 메모리 삭제' }))
  expect(fetchMock).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))
  await waitFor(() => expect(screen.queryByText('가상 메모리')).toBeNull())
  expect(screen.getByText('12월 20일 강의')).toBeTruthy()
  const lecturesUrl = `/api/courses/${encodeURIComponent('영어')}/lectures`
  expect(fetchMock).toHaveBeenNthCalledWith(2, `${lecturesUrl}/week%204`, { method: 'DELETE' })
  expect(fetchMock).toHaveBeenNthCalledWith(3, lecturesUrl)
  expect(onOpen).toHaveBeenCalledWith('')

  fireEvent.click(screen.getByRole('button', { name: '12월 20일 강의 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))
  expect((await screen.findByRole('alert')).textContent).toBe('처리 중이라 지울 수 없어요')
})
