import { useState } from 'react'
import FileUpload from './FileUpload.tsx'
import NewCourseForm from './NewCourseForm.tsx'
import { courseColor, courseLabel, type Entry } from './timetable.ts'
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
  classes = [],
  onClose,
  onUploaded,
}: {
  date: string
  courses: string[]
  entries?: Entry[]
  classes?: { course: string; title: string; start: string; end: string }[]
  onClose: () => void
  onUploaded: () => void
}) {
  const initialCreated: string[] = []
  const [created, setCreated] = useState(initialCreated)
  const names = [...new Set([...courses, ...created])].sort()
  const nameSet = new Set(names)
  const scheduled = classes.filter(
    (item, index, list) =>
      nameSet.has(item.course) &&
      list.findIndex((other) => other.course === item.course) === index,
  )
  const scheduledCourses = new Set(scheduled.map((item) => item.course))
  const rest = names.filter((course) => !scheduledCourses.has(course))
  const items = [
    ...scheduled.map((item, index) => ({
      course: item.course,
      title: item.title,
      meta: `${item.start}–${item.end}`,
      recommended: index === 0,
      other: false,
    })),
    ...rest.map((course) => ({
      course,
      title: '',
      meta: scheduled.length > 0 ? '이날 수업 아님' : '',
      recommended: false,
      other: scheduled.length > 0,
    })),
  ]
  const [, month, day] = date.split('-')

  return (
    <div className="sheet" role="dialog" aria-labelledby="sheet-title">
      <button type="button" className="dim" aria-label="닫기" onClick={onClose} />
      <section>
        <h3 id="sheet-title">
          {Number(month)}월 {Number(day)}일 어느 과목인가요?
        </h3>
        <ul className="rows">
          {items.map((item) => {
            const label = item.title || courseLabel(item.course, entries)
            const color = courseColor(item.course, entries)
            return (
              <li key={item.course} className={item.other ? 'other' : undefined}>
                <span className={color === null ? 'sq' : `sq k${color}`} aria-hidden="true">
                  {label[0].toUpperCase()}
                </span>
                <div>
                  <FileUpload
                    id={`sheet-upload-${item.course}`}
                    label={label}
                    accept=".m4a,.mp3,.wav,.aac,.webm"
                    url={`/api/courses/${encodeURIComponent(item.course)}/lectures`}
                    date={date}
                    errorMessage={uploadErrorMessage}
                    onUploaded={onUploaded}
                  />
                  {item.meta && <small>{item.meta}</small>}
                </div>
                {item.recommended && <span className="tag b">추천</span>}
              </li>
            )
          })}
        </ul>
        <NewCourseForm onCreated={(name) => setCreated((prev) => [...prev, name])} />
      </section>
    </div>
  )
}
