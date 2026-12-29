import { useEffect, useState } from 'react'
import DeleteButton from './DeleteButton.tsx'
import NewCourseForm from './NewCourseForm.tsx'
import { courseColor, courseLabel, type Entry } from './timetable.ts'

type CourseSummary = { name: string; lectures: { id: string }[]; materials: number }
const trashIcon = <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>

export default function Sidebar({ course, entries = [], onHome, onOpenCourse, onDeleted }: {
  course: string
  entries?: Entry[]
  onHome: () => void
  onOpenCourse: (name: string) => void
  onDeleted: () => void
}) {
  const initialSummary: CourseSummary[] = []
  const [summary, setSummary] = useState(initialSummary)
  const [loadFailed, setLoadFailed] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    let active = true
    async function loadSummary() {
      try {
        const res = await fetch('/api/summary')
        if (!res.ok) throw new Error()
        const data: CourseSummary[] = await res.json()
        if (active) { setSummary(data); setLoadFailed(false); if (data.length === 0) setDeleting(false) }
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    loadSummary()
    const timer = setInterval(loadSummary, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [course, reloadCount])

  function handleDeleted(deletedCourse?: string) {
    if (deletedCourse === undefined) setDeleting(false)
    setReloadCount((count) => count + 1)
    onDeleted()
    if (course !== '' && (deletedCourse === undefined || deletedCourse === course)) onHome()
  }

  return (
    <nav className="side" aria-label="과목">
      <h1>lecture-ai</h1>
      <button type="button" className="side-row" onClick={onHome}>달력 홈</button>
      <div className="side-head">
        <p className="side-label">내 과목 · {summary.length}</p>
        {summary.length > 0 && <button type="button" className="del-toggle" aria-label={deleting ? undefined : '과목 삭제'} aria-pressed={deleting} onClick={() => setDeleting((v) => !v)}>{deleting ? '완료' : trashIcon}</button>}
      </div>
      {loadFailed && <p className="course-error" role="alert">목록을 불러오지 못했어요</p>}
      {summary.map(({ name, lectures, materials }) => {
        const label = courseLabel(name, entries)
        const color = courseColor(name, entries)
        return (
          <div key={name} className="side-item">
            <button type="button" className="side-row" aria-current={name === course || undefined} onClick={() => onOpenCourse(name)}>
              <span className={color === null ? 'sq' : `sq k${color}`} aria-hidden="true">{label[0].toUpperCase()}</span>
              <span className="side-name">{label}<small>강의 {lectures.length}개 · PDF {materials}개</small></span>
            </button>
            {deleting && <DeleteButton url={`/api/courses/${encodeURIComponent(name)}`} label={label} onDeleted={() => handleDeleted(name)} />}
          </div>
        )
      })}
      {deleting && summary.length > 0 && <div className="side-del-all"><DeleteButton url="/api/courses" label="과목 전체" text="과목 전체 삭제" question={`과목 ${summary.length}개를 삭제할까요?`} onDeleted={() => handleDeleted()} /></div>}
      <div className="side-foot"><NewCourseForm onCreated={onOpenCourse} /></div>
    </nav>
  )
}
