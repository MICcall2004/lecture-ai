import { expect, test } from 'vitest'
import { calendarMarks, classesOn, courseColor, courseLabel, inTerm, timetableError, type Entry, type Term } from './timetable.ts'

const valid: Entry = {
  course: 'operating-systems',
  title: '운영체제',
  slots: [{ day: 0, start: '09:00', end: '10:15' }],
}
const emptyTerm: Term = { start: '', end: '' }

test('courseLabel returns title when in timetable and course otherwise', () => {
  expect(courseLabel('operating-systems', [valid])).toBe('운영체제')
  expect(courseLabel('database-systems', [valid])).toBe('database-systems')
  expect(courseLabel('operating-systems', [])).toBe('operating-systems')
})

test('courseColor returns timetable position mod 8 and null when absent', () => {
  const entries: Entry[] = Array.from({ length: 9 }, (_, index) => ({
    course: `c-${index}`,
    title: `과목${index}`,
    slots: [],
  }))
  expect(entries.map((entry) => courseColor(entry.course, entries))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0])
  expect(courseColor('missing', entries)).toBeNull()
  expect(courseColor('c-0', [])).toBeNull()
})

test('returns empty string for empty list or valid entries', () => {
  expect(timetableError([], emptyTerm)).toBe('')
  expect(timetableError([valid], emptyTerm)).toBe('')
  expect(timetableError([valid], { start: '2026-09-01', end: '2026-12-19' })).toBe('')
  expect(timetableError([valid], { start: '2026-09-01', end: '2026-09-01' })).toBe('')
})

test('rejects partial term or end before start', () => {
  expect(timetableError([valid], { start: '2026-09-01', end: '' })).toBe('학기 시작일과 종료일을 모두 입력해 주세요')
  expect(timetableError([valid], { start: '', end: '2026-12-19' })).toBe('학기 시작일과 종료일을 모두 입력해 주세요')
  expect(timetableError([valid], { start: '2026-12-19', end: '2026-09-01' })).toBe('학기 종료일은 시작일보다 빠를 수 없어요')
})

test('rejects blank title', () => {
  expect(timetableError([{ ...valid, title: '   ' }], emptyTerm)).not.toBe('')
})

test('rejects invalid course folder name', () => {
  expect(timetableError([{ ...valid, course: '' }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, course: 'OS' }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, course: 'os_1' }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, course: 'os 1' }], emptyTerm)).not.toBe('')
})

test('rejects duplicate course folder name', () => {
  expect(timetableError([valid, { ...valid, title: '운영체제2' }], emptyTerm)).not.toBe('')
})

test('rejects missing time or end not after start', () => {
  expect(timetableError([{ ...valid, slots: [] }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '', end: '10:15' }] }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '09:00', end: '' }] }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '10:15', end: '10:15' }] }], emptyTerm)).not.toBe('')
  expect(timetableError([{ ...valid, slots: [{ day: 0, start: '10:15', end: '09:00' }] }], emptyTerm)).not.toBe('')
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

test('inTerm returns true when term is null and includes start and end dates', () => {
  const term: Term = { start: '2026-09-01', end: '2026-12-19' }
  expect(inTerm('2026-12-28', null)).toBe(true)
  expect(inTerm('2026-08-31', term)).toBe(false)
  expect(inTerm('2026-09-01', term)).toBe(true)
  expect(inTerm('2026-10-15', term)).toBe(true)
  expect(inTerm('2026-12-19', term)).toBe(true)
  expect(inTerm('2026-12-20', term)).toBe(false)
})

test('calendarMarks marks recorded days filled, class-only days in term empty, and skips empty dots outside term or when term is null', () => {
  const entries: Entry[] = [
    { course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
    { course: 'algo', title: '알고리즘', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
  ]
  const term: Term = { start: '2026-09-01', end: '2026-12-19' }
  const dates = ['2026-12-14', '2026-12-15', '2026-12-21']
  const lectures = [
    { course: 'os', date: '2026-12-14' },
    { course: 'os', date: '2026-12-21' },
    { course: 'ml', date: '2026-12-21' },
  ]

  expect(calendarMarks(entries, term, lectures, dates)).toEqual([
    { date: '2026-12-14', course: 'os', label: '운영체제', color: 0, recorded: true },
    { date: '2026-12-21', course: 'os', label: '운영체제', color: 0, recorded: true },
    { date: '2026-12-21', course: 'ml', label: 'ml', color: null, recorded: true },
    { date: '2026-12-14', course: 'algo', label: '알고리즘', color: 1, recorded: false },
  ])

  expect(calendarMarks(entries, null, lectures, dates)).toEqual([
    { date: '2026-12-14', course: 'os', label: '운영체제', color: 0, recorded: true },
    { date: '2026-12-21', course: 'os', label: '운영체제', color: 0, recorded: true },
    { date: '2026-12-21', course: 'ml', label: 'ml', color: null, recorded: true },
  ])
})

test('calendarMarks emits one mark per course per day for double slots or duplicate recordings', () => {
  const entries: Entry[] = [
    {
      course: 'os',
      title: '운영체제',
      slots: [
        { day: 0, start: '09:00', end: '10:15' },
        { day: 0, start: '15:00', end: '16:15' },
      ],
    },
  ]
  const term: Term = { start: '2026-09-01', end: '2026-12-19' }
  const dates = ['2026-12-07', '2026-12-14']
  const lectures = [
    { course: 'os', date: '2026-12-14' },
    { course: 'os', date: '2026-12-14' },
  ]

  expect(calendarMarks(entries, term, lectures, dates)).toEqual([
    { date: '2026-12-14', course: 'os', label: '운영체제', color: 0, recorded: true },
    { date: '2026-12-07', course: 'os', label: '운영체제', color: 0, recorded: false },
  ])
})
