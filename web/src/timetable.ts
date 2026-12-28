export type Slot = { day: number; start: string; end: string }
export type Entry = { course: string; title: string; slots: Slot[] }
export type Term = { start: string; end: string }
export type Mark = { date: string; course: string; label: string; color: number | null; recorded: boolean }

export function inTerm(date: string, term: Term | null): boolean {
  return term === null || (date >= term.start && date <= term.end)
}

export function calendarMarks(
  entries: Entry[],
  term: Term | null,
  lectures: { course: string; date: string }[],
  dates: string[],
): Mark[] {
  const marks: Mark[] = []
  const add = (date: string, course: string, recorded: boolean) => {
    if (marks.some((mark) => mark.date === date && mark.course === course)) return
    marks.push({
      date,
      course,
      label: courseLabel(course, entries),
      color: courseColor(course, entries),
      recorded,
    })
  }
  for (const lecture of lectures) {
    if (dates.includes(lecture.date)) add(lecture.date, lecture.course, true)
  }
  if (term === null) return marks
  for (const date of dates) {
    if (!inTerm(date, term)) continue
    const [year, month, day] = date.split('-').map(Number)
    const weekday = (new Date(year, month - 1, day).getDay() + 6) % 7
    for (const entry of entries) {
      if (entry.slots.some((slot) => slot.day === weekday)) add(date, entry.course, false)
    }
  }
  return marks
}

export function courseLabel(course: string, entries: Entry[]): string {
  return entries.find((entry) => entry.course === course)?.title || course
}

export function courseColor(course: string, entries: Entry[]): number | null {
  const index = entries.findIndex((entry) => entry.course === course)
  return index < 0 ? null : index % 8
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function minutesAway(start: string, end: string, nowMinutes: number): number {
  const startMin = toMinutes(start)
  const endMin = toMinutes(end)
  if (nowMinutes >= startMin && nowMinutes <= endMin) return 0
  return Math.min(Math.abs(nowMinutes - startMin), Math.abs(nowMinutes - endMin))
}

export function classesOn(
  entries: Entry[],
  date: string,
  now: Date,
): { course: string; title: string; start: string; end: string }[] {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = (new Date(year, month - 1, day).getDay() + 6) % 7
  const isToday = now.getFullYear() === year && now.getMonth() + 1 === month && now.getDate() === day
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  return entries
    .flatMap((entry) =>
      entry.slots
        .filter((slot) => slot.day === weekday)
        .map((slot) => ({ course: entry.course, title: entry.title, start: slot.start, end: slot.end })),
    )
    .sort((a, b) => {
      if (isToday) {
        const diff = minutesAway(a.start, a.end, nowMinutes) - minutesAway(b.start, b.end, nowMinutes)
        if (diff !== 0) return diff
      }
      return toMinutes(a.start) - toMinutes(b.start)
    })
}

export function timetableError(entries: Entry[], term: Term): string {
  if (Boolean(term.start) !== Boolean(term.end)) return '학기 시작일과 종료일을 모두 입력해 주세요'
  if (term.start && term.end < term.start) return '학기 종료일은 시작일보다 빠를 수 없어요'
  const courses = entries.map((entry) => entry.course)
  for (const [index, entry] of entries.entries()) {
    if (!entry.title.trim()) return '과목 이름을 입력해 주세요'
    if (!/^[a-z0-9-]+$/.test(entry.course)) return '폴더 이름은 영문 소문자, 숫자, -만 쓸 수 있어요'
    if (courses.indexOf(entry.course) !== index) return '폴더 이름이 겹쳐요'
    if (entry.slots.length === 0) return '수업 시간을 모두 입력해 주세요'
    for (const slot of entry.slots) {
      if (!slot.start || !slot.end) return '수업 시간을 모두 입력해 주세요'
      if (slot.end <= slot.start) return '종료 시간은 시작 시간보다 늦어야 해요'
    }
  }
  return ''
}
