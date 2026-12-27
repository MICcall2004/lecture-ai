import { useState } from 'react'
import CourseList from './CourseList.tsx'
import ExamList from './ExamList.tsx'
import LectureList from './LectureList.tsx'
import NoteView from './NoteView.tsx'

export default function App() {
  const [course, setCourse] = useState('')
  const [noteUrl, setNoteUrl] = useState('')
  const courseUrl = `/api/courses/${encodeURIComponent(course)}`

  function goCourses() {
    setCourse('')
    setNoteUrl('')
  }

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? (
        <CourseList onSelect={setCourse} />
      ) : noteUrl !== '' ? (
        <NoteView url={noteUrl} onBack={() => setNoteUrl('')} />
      ) : (
        <>
          <LectureList
            course={course}
            onBack={goCourses}
            onOpen={(id) => setNoteUrl(`${courseUrl}/lectures/${encodeURIComponent(id)}/note`)}
          />
          <ExamList
            course={course}
            onOpen={(name) => setNoteUrl(`${courseUrl}/exams/${encodeURIComponent(name)}`)}
          />
        </>
      )}
    </main>
  )
}
