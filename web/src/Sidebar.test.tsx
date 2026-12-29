import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Sidebar from './Sidebar.tsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('lists courses with counts and marks the chosen one', async () => {
  const summary = [
    { name: 'databases', lectures: [{ id: '2026-12-21-1' }], materials: 4, exams: 0 },
    { name: 'networks', lectures: [], materials: 0, exams: 0 },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(summary)))))
  const onHome = vi.fn()
  const onOpenCourse = vi.fn()
  render(<Sidebar course="databases" onHome={onHome} onOpenCourse={onOpenCourse} onDeleted={() => {}} />)

  const chosen = await screen.findByRole('button', { name: /databases/ })
  const other = screen.getByRole('button', { name: /networks/ })
  expect(screen.getByText('내 과목 · 2')).toBeTruthy()
  expect(screen.getByText('강의 1개 · PDF 4개')).toBeTruthy()
  expect(chosen.getAttribute('aria-current')).toBe('true')
  expect(other.hasAttribute('aria-current')).toBe(false)

  fireEvent.click(other)
  expect(onOpenCourse).toHaveBeenCalledWith('networks')
  fireEvent.click(screen.getByRole('button', { name: '달력 홈' }))
  expect(onHome).toHaveBeenCalled()
})

test('shows an error when the course list fails to load', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 500 }))))
  render(<Sidebar course="" onHome={() => {}} onOpenCourse={() => {}} onDeleted={() => {}} />)
  expect((await screen.findByRole('alert')).textContent).toBe('목록을 불러오지 못했어요')
})

test('displays timetable titles and first-character icons while opening folder names', async () => {
  const summary = [
    { name: 'databases', lectures: [{ id: '2026-12-21-1' }], materials: 4, exams: 0 },
    { name: 'networks', lectures: [], materials: 0, exams: 0 },
  ]
  const entries = [{ course: 'databases', title: '데이터베이스', slots: [{ day: 0, start: '09:00', end: '10:15' }] }]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(summary)))))
  const onOpenCourse = vi.fn()
  render(<Sidebar course="databases" entries={entries} onHome={() => {}} onOpenCourse={onOpenCourse} onDeleted={() => {}} />)

  const dbButton = await screen.findByRole('button', { name: /데이터베이스/ })
  expect(dbButton.querySelector('.sq')?.textContent).toBe('데')
  expect(dbButton.querySelector('.sq')?.className).toBe('sq k0')
  expect(dbButton.getAttribute('aria-current')).toBe('true')
  const netSq = screen.getByRole('button', { name: /networks/ }).querySelector('.sq')
  expect(netSq?.textContent).toBe('N')
  expect(netSq?.className).toBe('sq')

  fireEvent.click(dbButton)
  expect(onOpenCourse).toHaveBeenCalledWith('databases')
})

test('hides delete icon when there are no courses', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify([])))))
  render(<Sidebar course="" onHome={() => {}} onOpenCourse={() => {}} onDeleted={() => {}} />)
  await waitFor(() => expect(screen.getByText('내 과목 · 0')).toBeTruthy())
  expect(screen.queryByRole('button', { name: '과목 삭제' })).toBeNull()
})

test('toggles per-course and delete-all buttons without nesting buttons', async () => {
  const summary = [
    { name: 'databases', lectures: [], materials: 0, exams: 0 },
    { name: 'networks', lectures: [], materials: 0, exams: 0 },
  ]
  const entries = [{ course: 'databases', title: '데이터베이스', slots: [{ day: 0, start: '09:00', end: '10:15' }] }]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(summary)))))
  render(<Sidebar course="" entries={entries} onHome={() => {}} onOpenCourse={() => {}} onDeleted={() => {}} />)

  await screen.findByRole('button', { name: /데이터베이스/ })
  expect(screen.queryByRole('button', { name: '데이터베이스 삭제' })).toBeNull()
  expect(screen.queryByRole('button', { name: '과목 전체 삭제' })).toBeNull()

  const toggle = screen.getByRole('button', { name: '과목 삭제' })
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(toggle)

  const done = screen.getByRole('button', { name: '완료' })
  expect(done.getAttribute('aria-pressed')).toBe('true')
  const dbDel = screen.getByRole('button', { name: '데이터베이스 삭제' })
  expect(screen.getByRole('button', { name: 'networks 삭제' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '과목 전체 삭제' })).toBeTruthy()
  expect(dbDel.closest('button.side-row')).toBeNull()

  fireEvent.click(done)
  expect(screen.queryByRole('button', { name: '데이터베이스 삭제' })).toBeNull()
  expect(screen.queryByRole('button', { name: '과목 전체 삭제' })).toBeNull()
})

test('deletes a single course, reloads list, and calls onHome only when deleting the open course', async () => {
  let summary = [
    { name: '영어 회화', lectures: [], materials: 0, exams: 0 },
    { name: 'networks', lectures: [], materials: 0, exams: 0 },
  ]
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      summary = summary.filter((item) => `/api/courses/${encodeURIComponent(item.name)}` !== url)
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    return Promise.resolve(new Response(JSON.stringify(summary)))
  })
  vi.stubGlobal('fetch', fetchMock)
  const onHome = vi.fn()
  const onDeleted = vi.fn()
  render(<Sidebar course="영어 회화" onHome={onHome} onOpenCourse={() => {}} onDeleted={onDeleted} />)

  await screen.findByRole('button', { name: /영어 회화/ })
  fireEvent.click(screen.getByRole('button', { name: '과목 삭제' }))

  fireEvent.click(screen.getByRole('button', { name: 'networks 삭제' }))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  })
  await waitFor(() => expect(screen.queryByRole('button', { name: /networks/ })).toBeNull())
  expect(fetchMock).toHaveBeenCalledWith('/api/courses/networks', { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(1)
  expect(onHome).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: '영어 회화 삭제' }))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  })
  await waitFor(() => expect(screen.getByText('내 과목 · 0')).toBeTruthy())
  expect(fetchMock).toHaveBeenCalledWith(`/api/courses/${encodeURIComponent('영어 회화')}`, { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(2)
  expect(onHome).toHaveBeenCalledTimes(1)
})

test('confirms before sending DELETE /api/courses and calls onHome only if a course is open', async () => {
  let summary = [
    { name: 'databases', lectures: [], materials: 0, exams: 0 },
    { name: 'networks', lectures: [], materials: 0, exams: 0 },
  ]
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/courses' && init?.method === 'DELETE') {
      summary = []
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    return Promise.resolve(new Response(JSON.stringify(summary)))
  })
  vi.stubGlobal('fetch', fetchMock)
  const onHome = vi.fn()
  const onDeleted = vi.fn()
  const { unmount } = render(<Sidebar course="databases" onHome={onHome} onOpenCourse={() => {}} onDeleted={onDeleted} />)

  await screen.findByRole('button', { name: /databases/ })
  fireEvent.click(screen.getByRole('button', { name: '과목 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '과목 전체 삭제' }))
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(0)
  expect(screen.getByText('과목 2개를 삭제할까요?')).toBeTruthy()

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  })
  await waitFor(() => expect(screen.getByText('내 과목 · 0')).toBeTruthy())
  expect(fetchMock).toHaveBeenCalledWith('/api/courses', { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(1)
  expect(onHome).toHaveBeenCalledTimes(1)

  unmount()
  summary = [{ name: 'databases', lectures: [], materials: 0, exams: 0 }]
  const onHomeAtHome = vi.fn()
  render(<Sidebar course="" onHome={onHomeAtHome} onOpenCourse={() => {}} onDeleted={onDeleted} />)
  await screen.findByRole('button', { name: /databases/ })
  fireEvent.click(screen.getByRole('button', { name: '과목 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '과목 전체 삭제' }))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  })
  await waitFor(() => expect(screen.getByText('내 과목 · 0')).toBeTruthy())
  expect(onHomeAtHome).not.toHaveBeenCalled()
})
