import { useState } from 'react'
import FileUpload from './FileUpload.tsx'
import NewCourseForm from './NewCourseForm.tsx'
import { courseLabel, type Entry } from './timetable.ts'
import './sheet.css'

function uploadErrorMessage(status: number) {
  if (status === 400) return '지원하지 않는 파일 형식이에요'
  if (status === 413) return '파일이 너무 커요(500MB까지)'
  return '올리지 못했어요'
}

export default function UploadSheet({
  date,
  courses,
  entries = [],
  onClose,
  onUploaded,
}: {
  date: string
  courses: string[]
  entries?: Entry[]
  onClose: () => void
  onUploaded: () => void
}) {
  const initialCreated: string[] = []
  const [created, setCreated] = useState(initialCreated)
  const names = [...new Set([...courses, ...created])].sort()
  const [, month, day] = date.split('-')

  return (
    <div className="sheet" role="dialog" aria-labelledby="sheet-title">
      <button type="button" className="dim" aria-label="닫기" onClick={onClose} />
      <section>
        <h3 id="sheet-title">
          {Number(month)}월 {Number(day)}일 어느 과목인가요?
        </h3>
        <ul className="rows">
          {names.map((course, index) => {
            const label = courseLabel(course, entries)
            return (
              <li key={course}>
                <span className={`sq c${index % 3}`} aria-hidden="true">
                  {label[0].toUpperCase()}
                </span>
                <div>
                  <FileUpload
                    id={`sheet-upload-${course}`}
                    label={label}
                    accept=".m4a,.mp3,.wav,.aac,.webm"
                    url={`/api/courses/${encodeURIComponent(course)}/lectures`}
                    date={date}
                    errorMessage={uploadErrorMessage}
                    onUploaded={onUploaded}
                  />
                </div>
              </li>
            )
          })}
        </ul>
        <NewCourseForm onCreated={(name) => setCreated((prev) => [...prev, name])} />
      </section>
    </div>
  )
}
