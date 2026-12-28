import { useState } from 'react'
import FileUpload from './FileUpload.tsx'
import './sheet.css'

function uploadErrorMessage(status: number) {
  if (status === 400) return '지원하지 않는 파일 형식이에요'
  if (status === 413) return '파일이 너무 커요(500MB까지)'
  return '올리지 못했어요'
}

export default function UploadSheet({
  date,
  courses,
  onClose,
  onUploaded,
}: {
  date: string
  courses: string[]
  onClose: () => void
  onUploaded: () => void
}) {
  const initialCreated: string[] = []
  const [created, setCreated] = useState(initialCreated)
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [createError, setCreateError] = useState('')
  const names = [...new Set([...courses, ...created])].sort()
  const [, month, day] = date.split('-')

  async function createCourse() {
    setCreateError('')
    try {
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      if (res.status === 201) {
        setCreated((prev) => [...prev, name])
        setName('')
        setFormOpen(false)
      } else {
        setCreateError(
          res.status === 422 ? '영문 소문자, 숫자, -만 쓸 수 있어요' : '과목을 만들지 못했어요',
        )
      }
    } catch {
      setCreateError('과목을 만들지 못했어요')
    }
  }

  return (
    <div className="sheet" role="dialog" aria-labelledby="sheet-title">
      <button type="button" className="dim" aria-label="닫기" onClick={onClose} />
      <section>
        <h3 id="sheet-title">
          {Number(month)}월 {Number(day)}일 어느 과목인가요?
        </h3>
        <ul className="rows">
          {names.map((course, index) => (
            <li key={course}>
              <span className={`sq c${index % 3}`} aria-hidden="true">
                {course[0].toUpperCase()}
              </span>
              <div>
                <FileUpload
                  id={`sheet-upload-${course}`}
                  label={course}
                  accept=".m4a,.mp3,.wav,.aac,.webm"
                  url={`/api/courses/${encodeURIComponent(course)}/lectures`}
                  date={date}
                  errorMessage={uploadErrorMessage}
                  onUploaded={onUploaded}
                />
              </div>
            </li>
          ))}
        </ul>
        {formOpen ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              createCourse()
            }}
          >
            <label htmlFor="sheet-new-course">새 과목</label>
            <input
              id="sheet-new-course"
              className="input"
              type="text"
              autoCapitalize="none"
              placeholder="예: linear-algebra"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {createError && (
              <p className="course-error" role="alert">
                {createError}
              </p>
            )}
            <button type="submit" className="cta">
              만들기
            </button>
          </form>
        ) : (
          <button type="button" className="new-course" onClick={() => setFormOpen(true)}>
            + 새 과목 추가하기
          </button>
        )}
      </section>
    </div>
  )
}
