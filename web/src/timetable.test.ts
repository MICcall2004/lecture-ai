import { expect, test } from 'vitest'
import { courseLabel, timetableError, type Entry } from './timetable.ts'

const valid: Entry = {
  course: 'operating-systems',
  title: '운영체제',
  slots: [{ day: 0, start: '09:00', end: '10:15' }],
}

test('courseLabel returns title when in timetable and course otherwise', () => {
  expect(courseLabel('operating-systems', [valid])).toBe('운영체제')
  expect(courseLabel('database-systems', [valid])).toBe('database-systems')
  expect(courseLabel('operating-systems', [])).toBe('operating-systems')
})

test('returns empty string for empty list or valid entries', () => {
  expect(timetableError([])).toBe('')
  expect(timetableError([valid])).toBe('')
})

test('rejects blank title', () => {
  expect(timetableError([{ ...valid, title: '   ' }])).not.toBe('')
})

test('rejects invalid course folder name', () => {
  expect(timetableError([{ ...valid, course: '' }])).not.toBe('')
  expect(timetableError([{ ...valid, course: 'OS' }])).not.toBe('')
  expect(timetableError([{ ...valid, course: 'os_1' }])).not.toBe('')
  expect(timetableError([{ ...valid, course: 'os 1' }])).not.toBe('')
})

test('rejects duplicate course folder name', () => {
  expect(timetableError([valid, { ...valid, title: '운영체제2' }])).not.toBe('')
})

test('rejects missing time or end not after start', () => {
  expect(timetableError([{ ...valid, slots: [] }])).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '', end: '10:15' }] }])).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '09:00', end: '' }] }])).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '10:15', end: '10:15' }] }])).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '10:15', end: '09:00' }] }])).not.toBe('')
})
