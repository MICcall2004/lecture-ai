import { expect, test } from 'vitest'
import { classesOn, courseLabel, timetableError, type Entry } from './timetable.ts'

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

test('classesOn returns only slots for that weekday sorted by start time', () => {
  const entries: Entry[] = [
    {
      course: 'database-systems',
      title: '데이터베이스',
      slots: [
        { day: 0, start: '13:00', end: '14:15' },
        { day: 6, start: '10:00', end: '11:00' },
      ],
    },
    {
      course: 'operating-systems',
      title: '운영체제',
      slots: [
        { day: 0, start: '09:00', end: '10:15' },
        { day: 2, start: '09:00', end: '10:15' },
      ],
    },
  ]
  const now = new Date(2026, 11, 28, 13, 30)
  expect(classesOn(entries, '2026-12-21', now)).toEqual([
    { course: 'operating-systems', title: '운영체제', start: '09:00', end: '10:15' },
    { course: 'database-systems', title: '데이터베이스', start: '13:00', end: '14:15' },
  ])
  expect(classesOn(entries, '2026-12-27', now)).toEqual([
    { course: 'database-systems', title: '데이터베이스', start: '10:00', end: '11:00' },
  ])
  expect(classesOn(entries, '2026-12-22', now)).toEqual([])
})

test('classesOn puts in-progress or closest class first on today', () => {
  const entries: Entry[] = [
    { course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
    { course: 'db', title: '데이터베이스', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
    { course: 'algo', title: '알고리즘', slots: [{ day: 0, start: '15:00', end: '16:15' }] },
  ]
  const duringDb = new Date(2026, 11, 28, 13, 30)
  expect(classesOn(entries, '2026-12-28', duringDb).map((item) => item.course)).toEqual([
    'db',
    'algo',
    'os',
  ])

  const rightAfterOs = new Date(2026, 11, 28, 10, 25)
  expect(classesOn(entries, '2026-12-28', rightAfterOs).map((item) => item.course)).toEqual([
    'os',
    'db',
    'algo',
  ])

  const beforeAlgo = new Date(2026, 11, 28, 14, 50)
  expect(classesOn(entries, '2026-12-28', beforeAlgo).map((item) => item.course)).toEqual([
    'algo',
    'db',
    'os',
  ])
})
