import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import WeekList, { weekDates } from './WeekList.tsx'

afterEach(cleanup)

const entries = [
  { course: 'os', title: '운영체제', slots: [{ day: 0, start: '10:00', end: '12:50' }] },
  { course: 'algo', title: '알고리즘', slots: [{ day: 0, start: '14:00', end: '15:15' }, { day: 2, start: '10:00', end: '11:15' }] },
]
const term = { start: '2026-09-01', end: '2026-12-19' }

test('weekDates returns Monday through Sunday including across months', () => {
  expect(weekDates('2026-12-13')).toEqual([
    '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
  ])
  expect(weekDates('2026-12-30')).toEqual([
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ])
})

test('opens lecture when clicking a recorded done class and keeps non-done lectures unclickable', () => {
  const onOpenLecture = vi.fn()
  const lectures = [
    { course: 'algo', id: 'l1', date: '2026-12-07', title: '동적 계획법', status: 'done' },
    { course: 'ml', id: 'l2', date: '2026-12-07', title: null, status: 'done' },
    { course: 'os', id: 'l3', date: '2026-12-08', title: null, status: 'queued' },
    { course: 'os', id: 'l4', date: '2026-12-09', title: null, status: 'transcribing' },
    { course: 'os', id: 'l5', date: '2026-12-10', title: null, status: 'writing_notes' },
    { course: 'os', id: 'l6', date: '2026-12-11', title: null, status: 'failed' },
  ]
  const { container } = render(
    <WeekList today="2026-12-11" entries={entries} term={term} lectures={lectures} onOpenLecture={onOpenLecture} onUpload={() => {}} />,
  )

  expect(container.firstElementChild?.classList.contains('courses')).toBe(false)
  expect(screen.getByRole('heading', { name: '12월 7일 – 11일' })).toBeTruthy()

  const mondayRows = Array.from(container.querySelectorAll('.w-day')[0].querySelectorAll('.w-list > li'))
  expect(mondayRows.map((item) => item.querySelector('b')?.textContent)).toEqual(['운영체제', '동적 계획법', '12월 7일 강의'])
  expect(mondayRows[0].querySelector('.w-bar')?.className).toBe('w-bar k0 plan')
  expect(mondayRows[1].querySelector('.w-bar')?.className).toBe('w-bar k1')
  expect(mondayRows[2].querySelector('.w-bar')?.className).toBe('w-bar')
  expect(mondayRows[1].querySelector('small')?.textContent).toBe('알고리즘 · 14:00')
  expect(mondayRows[2].querySelector('small')?.textContent).toBe('ml')

  fireEvent.click(screen.getByRole('button', { name: /동적 계획법/ }))
  expect(onOpenLecture).toHaveBeenCalledWith('algo', 'l1')
  fireEvent.click(screen.getByRole('button', { name: /12월 7일 강의/ }))
  expect(onOpenLecture).toHaveBeenCalledWith('ml', 'l2')

  expect(screen.getByText('대기 중').closest('button')).toBeNull()
  expect(screen.getByText('받아 적는 중…').closest('button')).toBeNull()
  expect(screen.getByText('노트 쓰는 중…').closest('button')).toBeNull()
  expect(screen.getByText('처리에 실패했어요').closest('button')).toBeNull()
})

test('shows upload button for past classes and hides it for future classes', () => {
  const onUpload = vi.fn()
  render(
    <WeekList today="2026-12-08" entries={entries} term={term} lectures={[]} onOpenLecture={() => {}} onUpload={onUpload} />,
  )

  const osUpload = screen.getByRole('button', { name: '운영체제 녹음 올리기' })
  expect(screen.getByText('10:00–12:50')).toBeTruthy()
  fireEvent.click(osUpload)
  expect(onUpload).toHaveBeenCalledWith('2026-12-07', 'os')

  expect(screen.getAllByRole('button', { name: '알고리즘 녹음 올리기' })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: '알고리즘 녹음 올리기' }))
  expect(onUpload).toHaveBeenCalledWith('2026-12-07', 'algo')
})

test('shows only recordings on out-of-term days and hides empty weekend days', () => {
  const lectures = [
    { course: 'os', id: 'l1', date: '2026-12-21', title: '보강 강의', status: 'done' },
    { course: 'algo', id: 'l2', date: '2026-12-26', title: '주말 특강', status: 'done' },
  ]
  render(
    <WeekList today="2026-12-26" entries={entries} term={term} lectures={lectures} onOpenLecture={() => {}} onUpload={() => {}} />,
  )
  fireEvent.click(screen.getByRole('button', { name: '다음 주' }))

  expect(screen.getByRole('heading', { name: '12월 21일 – 26일' })).toBeTruthy()
  expect(screen.getByText('보강 강의')).toBeTruthy()
  expect(screen.getByText('주말 특강')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /녹음 올리기/ })).toBeNull()
  expect(screen.getAllByText('수업 없음')).toHaveLength(4)
  expect(screen.queryByText('일')).toBeNull()
})

test('navigates weeks with prev and next buttons and disables next on current week', () => {
  render(
    <WeekList today="2026-12-30" entries={entries} term={null} lectures={[]} onOpenLecture={() => {}} onUpload={() => {}} />,
  )

  expect(screen.getByRole('heading', { name: '12월 28일 – 1월 1일' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '다음 주' })).toHaveProperty('disabled', true)

  fireEvent.click(screen.getByRole('button', { name: '이전 주' }))
  expect(screen.getByRole('heading', { name: '12월 21일 – 25일' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '다음 주' })).toHaveProperty('disabled', false)

  fireEvent.click(screen.getByRole('button', { name: '다음 주' }))
  expect(screen.getByRole('heading', { name: '12월 28일 – 1월 1일' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '다음 주' })).toHaveProperty('disabled', true)
})

test('opens the last week of the term after term ends even when term arrives late, without overwriting navigation', () => {
  const { rerender } = render(
    <WeekList today="2026-12-28" entries={entries} term={null} lectures={[]} onOpenLecture={() => {}} onUpload={() => {}} />,
  )
  expect(screen.getByRole('heading', { name: '12월 28일 – 1월 1일' })).toBeTruthy()

  rerender(
    <WeekList today="2026-12-28" entries={entries} term={term} lectures={[]} onOpenLecture={() => {}} onUpload={() => {}} />,
  )
  expect(screen.getByRole('heading', { name: '12월 14일 – 18일' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '다음 주' })).toHaveProperty('disabled', false)

  cleanup()
  const second = render(
    <WeekList today="2026-12-28" entries={entries} term={null} lectures={[]} onOpenLecture={() => {}} onUpload={() => {}} />,
  )
  fireEvent.click(screen.getByRole('button', { name: '이전 주' }))
  expect(screen.getByRole('heading', { name: '12월 21일 – 25일' })).toBeTruthy()

  second.rerender(
    <WeekList today="2026-12-28" entries={entries} term={term} lectures={[]} onOpenLecture={() => {}} onUpload={() => {}} />,
  )
  expect(screen.getByRole('heading', { name: '12월 21일 – 25일' })).toBeTruthy()
})
