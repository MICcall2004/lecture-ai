import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import CoursePage from './CoursePage.tsx'

const courseUrl = `/api/courses/${encodeURIComponent('영어')}`
const summaries = [
  { name: 'ml', lectures: [], materials: 9, exams: 9 },
  { name: '영어', lectures: [{ id: '2026-12-01-1' }, { id: '2026-12-02-1' }], materials: 1, exams: 3 },
]

function jsonResponse(data: object, status = 200) {
  return new Response(JSON.stringify(data), { status })
}

function stubFetch(postExam: () => Promise<Response>, getSummary: () => Response) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return postExam()
    if (url === '/api/summary') return Promise.resolve(getSummary())
    return Promise.resolve(jsonResponse([]))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function Page({ firstTab }: { firstTab: string }) {
  const [tab, setTab] = useState(firstTab)
  return <CoursePage course="영어" tab={tab} onTab={setTab} onBack={() => {}} onOpen={() => {}} onDeleted={() => {}} />
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('shows only the lecture tab first and switches to materials', async () => {
  const fetchMock = stubFetch(vi.fn(), () => jsonResponse(summaries))
  render(<Page firstTab="lectures" />)

  expect(await screen.findByText('아직 강의가 없어요')).toBeTruthy()
  expect(screen.getByText('강의 2개 · PDF 1개 · 시험자료 3개')).toBeTruthy()
  expect(screen.getByRole('button', { name: '강의 2' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: '시험 3' })).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalledWith(`${courseUrl}/materials`)
  expect(fetchMock).not.toHaveBeenCalledWith(`${courseUrl}/exams`)

  fireEvent.click(screen.getByRole('button', { name: '자료 1' }))
  expect(await screen.findByText('아직 강의자료가 없어요')).toBeTruthy()
  expect(screen.queryByText('아직 강의가 없어요')).toBeNull()
})

test('reloads counts every 3 seconds and hides them on failure', async () => {
  vi.useFakeTimers()
  const getSummary = vi
    .fn()
    .mockReturnValueOnce(jsonResponse(summaries))
    .mockReturnValueOnce(jsonResponse({}, 500))
  stubFetch(vi.fn(), getSummary)
  const { unmount } = render(<Page firstTab="lectures" />)

  await act(() => vi.advanceTimersByTimeAsync(2999))
  expect(screen.getByRole('button', { name: '강의 2' })).toBeTruthy()

  await act(() => vi.advanceTimersByTimeAsync(1))
  expect(screen.getByRole('button', { name: '강의' })).toBeTruthy()
  expect(screen.queryByText(/PDF/)).toBeNull()

  unmount()
  await vi.advanceTimersByTimeAsync(9000)
  expect(getSummary).toHaveBeenCalledTimes(2)
})

test('creates exam with one POST and opens the exam tab', async () => {
  let resolvePost: (res: Response) => void = () => {}
  const postExam = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        resolvePost = resolve
      }),
  )
  const fetchMock = stubFetch(postExam, () => jsonResponse(summaries))
  render(<Page firstTab="lectures" />)

  const button = screen.getByRole('button', { name: '시험자료 만들기' })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(button).toHaveProperty('disabled', true)
  expect(screen.queryByText('아직 시험자료가 없어요')).toBeNull()

  await act(async () => resolvePost(jsonResponse({ name: 'exam' }, 202)))
  expect(await screen.findByText('아직 시험자료가 없어요')).toBeTruthy()
  expect(screen.getByRole('button', { name: '시험 3' }).getAttribute('aria-pressed')).toBe('true')
  expect(postExam).toHaveBeenCalledTimes(1)
  expect(fetchMock).toHaveBeenCalledWith(`${courseUrl}/exams`, { method: 'POST' })
  const buttons = screen.getAllByRole('button', { name: '시험자료 만들기' })
  expect(buttons.map((item) => item.className)).toEqual(['cta'])
})

test('reloads exams right away when created from the exam tab', async () => {
  const fetchMock = stubFetch(
    () => Promise.resolve(jsonResponse({ name: 'exam' }, 202)),
    () => jsonResponse(summaries),
  )
  const countExamLoads = () =>
    fetchMock.mock.calls.filter(([url, init]) => url === `${courseUrl}/exams` && !init).length
  render(<Page firstTab="exams" />)
  await screen.findByText('아직 시험자료가 없어요')
  expect(countExamLoads()).toBe(1)

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '시험자료 만들기' }))
  })
  expect(countExamLoads()).toBe(2)
})

test('stays on the tab and shows message when POST fails', async () => {
  const postExam = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 400 }))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockRejectedValueOnce(new Error('network'))
  stubFetch(postExam, () => jsonResponse(summaries))
  render(<Page firstTab="lectures" />)
  const button = screen.getByRole('button', { name: '시험자료 만들기' })

  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('노트가 없어서 만들 수 없어요')
  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('만들지 못했어요')
  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('만들지 못했어요')
  expect(screen.queryByText('아직 시험자료가 없어요')).toBeNull()
  expect(screen.getByRole('button', { name: '강의 2' }).getAttribute('aria-pressed')).toBe('true')
})

test('passes openPath to mark the open lecture or exam row', async () => {
  const lectures = [
    { id: '2026-12-01-1', date: '2026-12-01', title: '첫 강의', status: 'done', error: null },
    { id: '2026-12-02-1', date: '2026-12-02', title: '둘째 강의', status: 'done', error: null },
  ]
  const exams = [{ name: 'exam-2026-12-28', status: 'done', error: null }]
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (url === '/api/summary') return Promise.resolve(jsonResponse(summaries))
      if (url === `${courseUrl}/lectures`) return Promise.resolve(jsonResponse(lectures))
      if (url === `${courseUrl}/exams`) return Promise.resolve(jsonResponse(exams))
      return Promise.resolve(jsonResponse([]))
    }),
  )
  const { rerender } = render(
    <CoursePage
      course="영어"
      tab="lectures"
      onTab={() => {}}
      onBack={() => {}}
      onOpen={() => {}}
      openPath="lectures/2026-12-01-1/note"
      onDeleted={() => {}}
    />,
  )

  expect((await screen.findByRole('button', { name: '첫 강의' })).getAttribute('aria-current')).toBe('true')
  expect(screen.getByRole('button', { name: '둘째 강의' }).hasAttribute('aria-current')).toBe(false)

  rerender(
    <CoursePage
      course="영어"
      tab="exams"
      onTab={() => {}}
      onBack={() => {}}
      onOpen={() => {}}
      openPath="exams/exam-2026-12-28"
      onDeleted={() => {}}
    />,
  )
  expect((await screen.findByRole('button', { name: '12월 28일 시험자료' })).getAttribute('aria-current')).toBe('true')

  rerender(
    <CoursePage
      course="영어"
      tab="exams"
      onTab={() => {}}
      onBack={() => {}}
      onOpen={() => {}}
      openPath=""
      onDeleted={() => {}}
    />,
  )
  expect(screen.getByRole('button', { name: '12월 28일 시험자료' }).hasAttribute('aria-current')).toBe(false)
})

test('shows label as heading while keeping folder name in API requests', async () => {
  const fetchMock = stubFetch(vi.fn(), () => jsonResponse(summaries))
  render(<CoursePage course="ml" label="기계학습" tab="lectures" onTab={() => {}} onBack={() => {}} onOpen={() => {}} onDeleted={() => {}} />)

  expect(screen.getByRole('heading', { name: '기계학습' })).toBeTruthy()
  expect(await screen.findByText('아직 강의가 없어요')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith('/api/courses/ml/lectures')
})

test('shows delete buttons only while editing and deletes course on confirmation', async () => {
  const lectures = [{ id: '2026-12-01-1', date: '2026-12-01', title: '첫 강의', status: 'done', error: null }]
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    if (url === '/api/summary') return Promise.resolve(jsonResponse(summaries))
    if (url === `${courseUrl}/lectures`) return Promise.resolve(jsonResponse(lectures))
    return Promise.resolve(jsonResponse([]))
  })
  vi.stubGlobal('fetch', fetchMock)
  const onDeleted = vi.fn()
  render(
    <CoursePage
      course="영어"
      tab="lectures"
      onTab={() => {}}
      onBack={() => {}}
      onOpen={() => {}}
      onDeleted={onDeleted}
    />,
  )

  await screen.findByRole('button', { name: '첫 강의' })
  expect(screen.queryByRole('button', { name: /삭제/ })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '편집' }))
  expect(screen.getByRole('button', { name: '완료' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '첫 강의 삭제' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '과목 삭제' }))
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(0)

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))
  })
  expect(fetchMock).toHaveBeenCalledWith(courseUrl, { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: '완료' }))
  expect(screen.queryByRole('button', { name: /삭제/ })).toBeNull()
})

test('closes open lecture via onOpen empty string when deleted in CoursePage', async () => {
  const lectures = [{ id: '2026-12-01-1', date: '2026-12-01', title: '첫 강의', status: 'done', error: null }]
  let removed = false
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        removed = true
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      if (url === '/api/summary') return Promise.resolve(jsonResponse(summaries))
      if (url === `${courseUrl}/lectures`) return Promise.resolve(jsonResponse(removed ? [] : lectures))
      return Promise.resolve(jsonResponse([]))
    }),
  )
  const onOpen = vi.fn()
  render(
    <CoursePage
      course="영어"
      tab="lectures"
      onTab={() => {}}
      onBack={() => {}}
      onOpen={onOpen}
      openPath="lectures/2026-12-01-1/note"
      onDeleted={() => {}}
    />,
  )

  await screen.findByRole('button', { name: '첫 강의' })
  fireEvent.click(screen.getByRole('button', { name: '편집' }))
  fireEvent.click(screen.getByRole('button', { name: '첫 강의 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))

  expect(await screen.findByText('아직 강의가 없어요')).toBeTruthy()
  expect(onOpen).toHaveBeenCalledWith('')
})
