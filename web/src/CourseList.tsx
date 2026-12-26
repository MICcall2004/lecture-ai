import { useEffect, useState } from 'react'

type CoursesResponse = string[]

export default function CourseList({ onSelect }: { onSelect: (course: string) => void }) {
  const initialCourses: CoursesResponse = []
  const [courses, setCourses] = useState(initialCourses)
  const [status, setStatus] = useState('loading')
  const [name, setName] = useState('')
  const [submitError, setSubmitError] = useState('')

  useEffect(() => {
    let active = true
    async function loadCourses() {
      try {
        const res = await fetch('/api/courses')
        if (!res.ok) {
          if (active) setStatus('error')
          return
        }
        const data: CoursesResponse = await res.json()
        if (active) {
          setCourses(data)
          setStatus('ready')
        }
      } catch {
        if (active) setStatus('error')
      }
    }
    loadCourses()
    return () => {
      active = false
    }
  }, [])

  async function createCourse() {
    const target = name
    setSubmitError('')
    try {
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: target }),
      })
      if (res.status === 201) {
        setCourses((prev) => (prev.includes(target) ? prev : [...prev, target].sort()))
        setName('')
        return
      }
      if (res.status === 422) {
        setSubmitError('영문 소문자, 숫자, -만 쓸 수 있어요')
        return
      }
      setSubmitError('과목을 만들지 못했어요')
    } catch {
      setSubmitError('과목을 만들지 못했어요')
    }
  }

  return (
    <section>
      {status === 'loading' && <p className="course-status">불러오는 중…</p>}
      {status === 'error' && (
        <p className="course-error" role="alert">
          과목을 불러오지 못했어요
        </p>
      )}
      {status === 'ready' && courses.length === 0 && (
        <p className="course-status">아직 과목이 없어요</p>
      )}
      {status === 'ready' && courses.length > 0 && (
        <ul className="course-list">
          {courses.map((course) => (
            <li key={course}>
              <button type="button" onClick={() => onSelect(course)}>
                {course}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="course-form"
        onSubmit={(event) => {
          event.preventDefault()
          createCourse()
        }}
      >
        <label htmlFor="new-course">새 과목</label>
        <div className="course-input-row">
          <input
            id="new-course"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit">만들기</button>
        </div>
        {submitError && (
          <p className="course-error" role="alert">
            {submitError}
          </p>
        )}
      </form>
    </section>
  )
}
