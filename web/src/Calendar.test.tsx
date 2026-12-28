import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Calendar, { localDate } from './Calendar.tsx'

const today = '2026-12-28'

afterEach(cleanup)

test('puts 2026-12-01 in the Tuesday column', () => {
  render(<Calendar today={today} selected="" onSelect={() => {}} />)
  const firstDay = screen.getByRole('button', { name: '1' })
  const cells = Array.from(firstDay.parentElement!.children)
  expect(cells[2].textContent).toBe('화')
  expect(cells.indexOf(firstDay) % 7).toBe(2)
  expect(localDate(new Date(2026, 11, 1))).toBe('2026-12-01')
})

test('shows two dots for two marks on the same day', () => {
  const entries = [
    { course: 'os', title: '운영체제', slots: [] },
    { course: 'algo', title: '알고리즘', slots: [] },
    { course: 'db', title: '데이터베이스', slots: [] },
  ]
  const lectures = [
    { course: 'os', date: '2026-12-21' },
    { course: 'db', date: '2026-12-21' },
    { course: 'ml', date: '2026-12-22' },
  ]
  render(<Calendar today={today} selected="" entries={entries} term={null} lectures={lectures} onSelect={() => {}} />)
  const day = screen.getByRole('button', { name: '21일 운영체제 녹음 있음, 데이터베이스 녹음 있음' })
  expect(day.querySelectorAll('.dot')).toHaveLength(2)
  expect(day.querySelectorAll('.dot.k0')).toHaveLength(1)
  expect(day.querySelectorAll('.dot.k2')).toHaveLength(1)
  const grayDay = screen.getByRole('button', { name: '22일 ml 녹음 있음' })
  expect(Array.from(grayDay.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot'])
  expect(document.querySelectorAll('.dot')).toHaveLength(3)
})

test('shows filled dots for recorded classes, empty dots for class-only days in term, one dot for double slots, and legend', () => {
  const entries = [
    {
      course: 'os',
      title: '운영체제',
      slots: [
        { day: 0, start: '09:00', end: '10:15' },
        { day: 0, start: '15:00', end: '16:15' },
      ],
    },
    { course: 'algo', title: '알고리즘', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
  ]
  const term = { start: '2026-09-01', end: '2026-12-19' }
  const lectures = [{ course: 'os', date: '2026-12-14' }]
  render(<Calendar today={today} selected="" entries={entries} term={term} lectures={lectures} onSelect={() => {}} />)

  const day7 = screen.getByRole('button', { name: '7일 운영체제 수업만, 알고리즘 수업만' })
  expect(Array.from(day7.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot k0 plan', 'dot k1 plan'])

  const day14 = screen.getByRole('button', { name: '14일 운영체제 녹음 있음, 알고리즘 수업만' })
  expect(Array.from(day14.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot k0', 'dot k1 plan'])

  const day21 = screen.getByRole('button', { name: '21' })
  expect(day21.querySelectorAll('.dot')).toHaveLength(0)

  expect(screen.getByText('녹음 있음')).toBeTruthy()
  expect(screen.getByText('수업만')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '이전 달' }))
  const nov30 = screen.getByRole('button', { name: '30일 운영체제 수업만, 알고리즘 수업만' })
  expect(Array.from(nov30.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot k0 plan', 'dot k1 plan'])
})

test('calls onSelect with the clicked date and marks only the selected day', () => {
  const onSelect = vi.fn()
  render(<Calendar today={today} selected="2026-12-14" onSelect={onSelect} />)
  fireEvent.click(screen.getByRole('button', { name: '21' }))
  expect(onSelect).toHaveBeenCalledWith('2026-12-21')
  expect(screen.getAllByRole('button', { pressed: true })).toEqual([
    screen.getByRole('button', { name: '14' }),
  ])
})

test('disables dates after today', () => {
  render(<Calendar today={today} selected="" onSelect={() => {}} />)
  expect(screen.getByRole('button', { name: '28' })).toHaveProperty('disabled', false)
  expect(screen.getByRole('button', { name: '29' })).toHaveProperty('disabled', true)
})

test('goes to the previous month and back to the month of today', () => {
  render(<Calendar today={today} selected="" onSelect={() => {}} />)
  expect(screen.getByRole('button', { name: '다음 달' })).toHaveProperty('disabled', true)

  fireEvent.click(screen.getByRole('button', { name: '이전 달' }))
  expect(screen.getByRole('heading', { name: '2026년 11월' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '30' })).toHaveProperty('disabled', false)

  fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
  expect(screen.getByRole('heading', { name: '2026년 12월' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '다음 달' })).toHaveProperty('disabled', true)
})
