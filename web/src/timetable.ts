export type Slot = { day: number; start: string; end: string }
export type Entry = { course: string; title: string; slots: Slot[] }

export function courseLabel(course: string, entries: Entry[]): string {
  return entries.find((entry) => entry.course === course)?.title || course
}

export function timetableError(entries: Entry[]): string {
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
