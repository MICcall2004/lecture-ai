import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
  render(<Sidebar course="databases" onHome={onHome} onOpenCourse={onOpenCourse} />)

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
  render(<Sidebar course="" onHome={() => {}} onOpenCourse={() => {}} />)
  expect((await screen.findByRole('alert')).textContent).toBe('목록을 불러오지 못했어요')
})
