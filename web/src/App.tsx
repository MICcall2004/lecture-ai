import { useState } from 'react'
import CourseList from './CourseList.tsx'
import LectureList from './LectureList.tsx'
import NoteView from './NoteView.tsx'

export default function App() {
  const [course, setCourse] = useState('')
  const [lecture, setLecture] = useState('')

  function goCourses() {
    setCourse('')
    setLecture('')
  }

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? (
        <CourseList onSelect={setCourse} />
      ) : lecture === '' ? (
        <LectureList course={course} onBack={goCourses} onOpen={setLecture} />
      ) : (
        <NoteView course={course} lectureId={lecture} onBack={() => setLecture('')} />
      )}
    </main>
  )
}
