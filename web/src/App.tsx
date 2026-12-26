import { useState } from 'react'
import CourseList from './CourseList.tsx'
import LectureList from './LectureList.tsx'

export default function App() {
  const [course, setCourse] = useState('')

  return (
    <main>
      <h1>lecture-ai</h1>
      {course === '' ? (
        <CourseList onSelect={setCourse} />
      ) : (
        <LectureList course={course} onBack={() => setCourse('')} />
      )}
    </main>
  )
}
