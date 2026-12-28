import { useState } from 'react'
import CoursePage from './CoursePage.tsx'
import ExamView from './ExamView.tsx'
import Home from './Home.tsx'
import NoteView from './NoteView.tsx'

export default function App() {
  const [course, setCourse] = useState('')
  const [tab, setTab] = useState('lectures')
  const [path, setPath] = useState('')
  const url = `/api/courses/${encodeURIComponent(course)}/${path}`

  function openCourse(name: string) {
    setCourse(name)
    setTab('lectures')
  }

  function openLecture(name: string, id: string) {
    openCourse(name)
    setPath(`lectures/${encodeURIComponent(id)}/note`)
  }

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? (
        <Home onOpenCourse={openCourse} onOpenLecture={openLecture} />
      ) : path === '' ? (
        <CoursePage
          course={course}
          tab={tab}
          onTab={setTab}
          onBack={() => setCourse('')}
          onOpen={setPath}
        />
      ) : path.startsWith('exams/') ? (
        <ExamView url={url} onBack={() => setPath('')} />
      ) : (
        <NoteView url={url} onBack={() => setPath('')} />
      )}
    </main>
  )
}
