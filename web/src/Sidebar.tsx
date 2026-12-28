import { useEffect, useState } from 'react'
import NewCourseForm from './NewCourseForm.tsx'
import { courseColor, courseLabel, type Entry } from './timetable.ts'

type CourseSummary = { name: string; lectures: { id: string }[]; materials: number }

export default function Sidebar({ course, entries = [], onHome, onOpenCourse }: {
  course: string
  entries?: Entry[]
  onHome: () => void
  onOpenCourse: (name: string) => void
}) {
  const initialSummary: CourseSummary[] = []
  const [summary, setSummary] = useState(initialSummary)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let active = true
    async function loadSummary() {
      try {
        const res = await fetch('/api/summary')
        if (!res.ok) throw new Error()
        const data: CourseSummary[] = await res.json()
        if (active) { setSummary(data); setLoadFailed(false) }
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    loadSummary()
    const timer = setInterval(loadSummary, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [course])

  return (
    <nav className="side" aria-label="과목">
      <h1>lecture-ai</h1>
      <button type="button" className="side-row" onClick={onHome}>달력 홈</button>
      <p className="side-label">내 과목 · {summary.length}</p>
      {loadFailed && <p className="course-error" role="alert">목록을 불러오지 못했어요</p>}
      {summary.map(({ name, lectures, materials }) => {
        const label = courseLabel(name, entries)
        const color = courseColor(name, entries)
        return (
          <button key={name} type="button" className="side-row" aria-current={name === course || undefined} onClick={() => onOpenCourse(name)}>
            <span className={color === null ? 'sq' : `sq k${color}`} aria-hidden="true">{label[0].toUpperCase()}</span>
            <span className="side-name">{label}<small>강의 {lectures.length}개 · PDF {materials}개</small></span>
          </button>
        )
      })}
      <div className="side-foot"><NewCourseForm onCreated={onOpenCourse} /></div>
    </nav>
  )
}
