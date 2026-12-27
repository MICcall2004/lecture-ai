import { useState } from 'react'
import CourseList from './CourseList.tsx'
import ExamList from './ExamList.tsx'
import LectureList from './LectureList.tsx'
import NoteView from './NoteView.tsx'

export default function App() {
  const [course, setCourse] = useState('')
  const [lecture, setLecture] = useState('')
  const [exam, setExam] = useState('')

  function goCourses() {
    setCourse('')
    setLecture('')
    setExam('')
  }

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? (
        <CourseList onSelect={setCourse} />
      ) : lecture !== '' ? (
        <NoteView
          url={`/api/courses/${encodeURIComponent(course)}/lectures/${encodeURIComponent(lecture)}/note`}
          onBack={() => setLecture('')}
        />
      ) : exam !== '' ? (
        <NoteView
          url={`/api/courses/${encodeURIComponent(course)}/exams/${encodeURIComponent(exam)}`}
          onBack={() => setExam('')}
        />
      ) : (
        <>
          <LectureList course={course} onBack={goCourses} onOpen={setLecture} />
          <ExamList course={course} onOpen={setExam} />
        </>
      )}
    </main>
  )
}
