import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Toolbar from './Toolbar.tsx'

afterEach(cleanup)

test('shows current location for home, course, lecture, and exam', () => {
  const handlers = { onToggleSide: vi.fn(), onToggleList: vi.fn(), onFocus: vi.fn() }
  const { container, rerender } = render(
    <Toolbar course="" path="" hideSide={false} hideList={false} {...handlers} />,
  )
  expect(container.querySelector('.crumb')?.textContent).toBe('달력 홈')
  expect((screen.getByRole('button', { name: '강의 목록' }) as HTMLButtonElement).disabled).toBe(true)

  rerender(<Toolbar course="os" path="" hideSide={false} hideList={false} {...handlers} />)
  expect(container.querySelector('.crumb')?.textContent).toBe('os')
  expect((screen.getByRole('button', { name: '강의 목록' }) as HTMLButtonElement).disabled).toBe(false)

  rerender(<Toolbar course="os" path="lectures/2026-12-21-1/note" hideSide={false} hideList={false} {...handlers} />)
  expect(container.querySelector('.crumb')?.textContent).toBe('os›강의노트')

  rerender(<Toolbar course="os" path="exams/exam-2026-12-28" hideSide={false} hideList={false} {...handlers} />)
  expect(container.querySelector('.crumb')?.textContent).toBe('os›12월 28일 시험자료')
})

test('reflects pressed state and invokes panel and focus callbacks', () => {
  const onToggleSide = vi.fn()
  const onToggleList = vi.fn()
  const onFocus = vi.fn()
  const { rerender } = render(
    <Toolbar
      course="os"
      path=""
      hideSide={false}
      hideList={false}
      onToggleSide={onToggleSide}
      onToggleList={onToggleList}
      onFocus={onFocus}
    />,
  )

  const sideBtn = screen.getByRole('button', { name: '과목 사이드바' })
  const listBtn = screen.getByRole('button', { name: '강의 목록' })
  const focusBtn = screen.getByRole('button', { name: '큰 화면' })
  expect(sideBtn.getAttribute('aria-pressed')).toBe('true')
  expect(listBtn.getAttribute('aria-pressed')).toBe('true')
  expect(focusBtn.getAttribute('aria-pressed')).toBe('false')

  fireEvent.click(sideBtn)
  fireEvent.click(listBtn)
  fireEvent.click(focusBtn)
  expect(onToggleSide).toHaveBeenCalledTimes(1)
  expect(onToggleList).toHaveBeenCalledTimes(1)
  expect(onFocus).toHaveBeenCalledTimes(1)

  rerender(
    <Toolbar
      course="os"
      path=""
      hideSide={true}
      hideList={true}
      onToggleSide={onToggleSide}
      onToggleList={onToggleList}
      onFocus={onFocus}
    />,
  )
  expect(sideBtn.getAttribute('aria-pressed')).toBe('false')
  expect(listBtn.getAttribute('aria-pressed')).toBe('false')
  const expandBtn = screen.getByRole('button', { name: '패널 펼치기' })
  expect(expandBtn.getAttribute('aria-pressed')).toBe('true')
})

test('shows label in breadcrumb when provided', () => {
  const handlers = { onToggleSide: vi.fn(), onToggleList: vi.fn(), onFocus: vi.fn() }
  const { container, rerender } = render(
    <Toolbar course="os" label="운영체제" path="" hideSide={false} hideList={false} {...handlers} />,
  )
  expect(container.querySelector('.crumb')?.textContent).toBe('운영체제')

  rerender(
    <Toolbar
      course="os"
      label="운영체제"
      path="lectures/2026-12-21-1/note"
      hideSide={false}
      hideList={false}
      {...handlers}
    />,
  )
  expect(container.querySelector('.crumb')?.textContent).toBe('운영체제›강의노트')
})
