import { useState } from 'react'
import CoursePage from './CoursePage.tsx'
import ExamView from './ExamView.tsx'
import Home from './Home.tsx'
import NoteView from './NoteView.tsx'
import Sidebar from './Sidebar.tsx'
import { useWide } from './useWide.ts'
import './shell.css'

export default function App() {
  const wide = useWide()
  const [course, setCourse] = useState('')
  const [tab, setTab] = useState('lectures')
  const [path, setPath] = useState('')
  const url = `/api/courses/${encodeURIComponent(course)}/${path}`

  function openCourse(name: string) {
    setCourse(name)
    setTab('lectures')
    setPath('')
  }

  function openLecture(name: string, id: string) {
    openCourse(name)
    setPath(`lectures/${encodeURIComponent(id)}/note`)
  }

  const home = <Home onOpenCourse={openCourse} onOpenLecture={openLecture} />
  const list = (
    <CoursePage
      key={course}
      course={course}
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

  if (wide) {
    return (
      <main className="shell">
        <Sidebar course={course} onHome={() => openCourse('')} onOpenCourse={openCourse} />
        {course !== '' && <div className="list">{list}</div>}
        <div className="doc" key={url}>
          {course === '' ? home : path === '' ? <p className="pick">강의나 시험자료를 고르세요</p> : reader}
        </div>
      </main>
    )
  }

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? home : path === '' ? list : reader}
    </main>
  )
}
