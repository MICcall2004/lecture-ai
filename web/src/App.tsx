import { useEffect, useState } from 'react'
import CoursePage from './CoursePage.tsx'
import ExamView from './ExamView.tsx'
import Home from './Home.tsx'
import NoteView from './NoteView.tsx'
import Sidebar from './Sidebar.tsx'
import { courseLabel, type Entry, type Term } from './timetable.ts'
import TimetableEditor from './TimetableEditor.tsx'
import Toolbar from './Toolbar.tsx'
import { useWide } from './useWide.ts'
import './shell.css'

export default function App() {
  const wide = useWide()
  const initialEntries: Entry[] = []
  const [entries, setEntries] = useState(initialEntries)
  const [term, setTerm] = useState(null as Term | null)
  const [timetableReload, setTimetableReload] = useState(0)
  const [timetableOpen, setTimetableOpen] = useState(false)
  const initialCourses: string[] = []
  const [timetableCourses, setTimetableCourses] = useState(initialCourses)
  const [course, setCourse] = useState('')
  const [tab, setTab] = useState('lectures')
  const [path, setPath] = useState('')
  const [hideSide, setHideSide] = useState(false)
  const [hideList, setHideList] = useState(false)
  const url = `/api/courses/${encodeURIComponent(course)}/${path}`
  const label = courseLabel(course, entries)

  useEffect(() => {
    let active = true
    fetch('/api/timetable')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data: { term?: Term | null; courses: Entry[] }) => {
        if (!active) return
        setEntries(Array.isArray(data.courses) ? data.courses : [])
        setTerm(data.term?.start && data.term?.end ? data.term : null)
      })
      .catch(() => {
        if (!active) return
        setEntries([])
        setTerm(null)
      })
    return () => { active = false }
  }, [timetableReload])

  function openCourse(name: string) {
    setCourse(name)
    setTab('lectures')
    setPath('')
    setHideList(false)
  }

  function toggleFocus() {
    const hide = !(hideSide && hideList)
    setHideSide(hide)
    setHideList(hide)
  }

  function openLecture(name: string, id: string) {
    openCourse(name)
    setPath(`lectures/${encodeURIComponent(id)}/note`)
  }

  function openTimetable(courses: string[]) {
    setTimetableCourses(courses)
    setTimetableOpen(true)
  }

  const reloadTimetable = () => setTimetableReload((count) => count + 1)
  const home = <Home entries={entries} term={term} onOpenCourse={openCourse} onOpenLecture={openLecture} onOpenTimetable={openTimetable} onDeleted={reloadTimetable} />
  const list = (
    <CoursePage
      key={course}
      course={course}
      label={label}
      tab={tab}
      onTab={setTab}
      onBack={() => setCourse('')}
      onOpen={setPath}
      openPath={path}
    />
  )
  const reader = path.startsWith('exams/') ? (
    <ExamView url={url} onBack={() => setPath('')} />
  ) : (
    <NoteView url={url} onBack={() => setPath('')} />
  )

  const shellClass = ['shell', hideSide && 'hide-side', hideList && 'hide-list'].filter(Boolean).join(' ')
  return (
    <>
      {wide ? (
        <main className={shellClass}>
          <Sidebar course={course} entries={entries} onHome={() => openCourse('')} onOpenCourse={openCourse} onDeleted={reloadTimetable} />
          {course !== '' && <div className="list">{list}</div>}
          <div className="doc">
            <Toolbar
              course={course}
              label={label}
              path={path}
              hideSide={hideSide}
              hideList={hideList}
              onToggleSide={() => setHideSide((v) => !v)}
              onToggleList={() => setHideList((v) => !v)}
              onFocus={toggleFocus}
            />
            <div className="doc-body" key={url}>
              {course === '' ? home : path === '' ? <p className="pick">강의나 시험자료를 고르세요</p> : reader}
            </div>
          </div>
        </main>
      ) : (
        <main>
          <h1>lecture-ai</h1>
          {course === '' ? home : path === '' ? list : reader}
        </main>
      )}
      {timetableOpen && (
        <TimetableEditor
          courses={timetableCourses}
          onClose={() => setTimetableOpen(false)}
          onSaved={() => { setTimetableOpen(false); setTimetableReload((count) => count + 1) }}
        />
      )}
    </>
  )
}
