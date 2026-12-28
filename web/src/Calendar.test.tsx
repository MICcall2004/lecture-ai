import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Calendar, { localDate } from './Calendar.tsx'

const today = '2026-12-28'

afterEach(cleanup)

test('puts 2026-12-01 in the Tuesday column', () => {
  render(<Calendar today={today} selected="" marks={[]} onSelect={() => {}} />)
  const firstDay = screen.getByRole('button', { name: '1' })
  const cells = Array.from(firstDay.parentElement!.children)
  expect(cells[2].textContent).toBe('화')
  expect(cells.indexOf(firstDay) % 7).toBe(2)
  expect(localDate(new Date(2026, 11, 1))).toBe('2026-12-01')
})

test('shows two dots for two marks on the same day', () => {
  const marks = [
    { date: '2026-12-21', color: 0 },
    { date: '2026-12-21', color: 2 },
    { date: '2026-12-22', color: null },
  ]
  render(<Calendar today={today} selected="" marks={marks} onSelect={() => {}} />)
  const day = screen.getByRole('button', { name: '21' })
  expect(day.querySelectorAll('.dot')).toHaveLength(2)
  expect(day.querySelectorAll('.dot.k0')).toHaveLength(1)
  expect(day.querySelectorAll('.dot.k2')).toHaveLength(1)
  const grayDay = screen.getByRole('button', { name: '22' })
  expect(Array.from(grayDay.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot'])
  expect(document.querySelectorAll('.dot')).toHaveLength(3)
})

test('calls onSelect with the clicked date and marks only the selected day', () => {
  const onSelect = vi.fn()
  render(<Calendar today={today} selected="2026-12-14" marks={[]} onSelect={onSelect} />)
  fireEvent.click(screen.getByRole('button', { name: '21' }))
  expect(onSelect).toHaveBeenCalledWith('2026-12-21')
  expect(screen.getAllByRole('button', { pressed: true })).toEqual([
    screen.getByRole('button', { name: '14' }),
  ])
})

test('disables dates after today', () => {
  render(<Calendar today={today} selected="" marks={[]} onSelect={() => {}} />)
  expect(screen.getByRole('button', { name: '28' })).toHaveProperty('disabled', false)
  expect(screen.getByRole('button', { name: '29' })).toHaveProperty('disabled', true)
})

test('goes to the previous month and back to the month of today', () => {
  render(<Calendar today={today} selected="" marks={[]} onSelect={() => {}} />)
  expect(screen.getByRole('button', { name: '다음 달' })).toHaveProperty('disabled', true)

  fireEvent.click(screen.getByRole('button', { name: '이전 달' }))
  expect(screen.getByRole('heading', { name: '2026년 11월' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '30' })).toHaveProperty('disabled', false)

  fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
  expect(screen.getByRole('heading', { name: '2026년 12월' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '다음 달' })).toHaveProperty('disabled', true)
})
