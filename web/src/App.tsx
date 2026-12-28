import { useState } from 'react'
import CourseList from './CourseList.tsx'
import CoursePage from './CoursePage.tsx'
import NoteView from './NoteView.tsx'

export default function App() {
  const [course, setCourse] = useState('')
  const [tab, setTab] = useState('lectures')
  const [noteUrl, setNoteUrl] = useState('')
  const courseUrl = `/api/courses/${encodeURIComponent(course)}`

  function openCourse(name: string) {
    setCourse(name)
    setTab('lectures')
  }

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? (
        <CourseList onSelect={openCourse} />
      ) : noteUrl !== '' ? (
        <NoteView url={noteUrl} onBack={() => setNoteUrl('')} />
      ) : (
        <CoursePage
          course={course}
          tab={tab}
          onTab={setTab}
          onBack={() => setCourse('')}
          onOpen={(path) => setNoteUrl(`${courseUrl}/${path}`)}
        />
      )}
    </main>
  )
}
