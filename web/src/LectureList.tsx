import { useEffect, useState } from 'react'
import MaterialList from './MaterialList.tsx'

type Lecture = { id: string; date: string | null; title: string | null; status: string; error: string | null }

function lectureTitle(lecture: Lecture) {
  if (lecture.status === 'done') return lecture.title ?? lecture.id
  if (lecture.status === 'failed') return '처리 실패'
  return '처리 중'
}

function runningText(status: string) {
  if (status === 'queued') return '대기 중'
  if (status === 'transcribing') return '전사 중'
  return '노트 생성 중'
}

function uploadErrorMessage(status: number) {
  if (status === 400) return '지원하지 않는 파일 형식이에요'
  if (status === 413) return '파일이 너무 커요(500MB까지)'
  return '올리지 못했어요'
}

function LectureDate({ date }: { date: string | null }) {
  if (date === null) return <div />
  const [, month, day] = date.split('-')
  return (
    <div>
      <div className="d-num">{Number(day)}</div>
      <div className="d-mon">{Number(month)}월</div>
    </div>
  )
}

function LectureStatus({ lecture }: { lecture: Lecture }) {
  if (lecture.status === 'done') return <div className="l-status">노트 완료</div>
  if (lecture.status === 'failed') return <div className="l-status err">{lecture.error}</div>
  return <div className="l-status run">{runningText(lecture.status)}</div>
}

export default function LectureList({
  course,
  onBack,
  onOpen,
}: {
  course: string
  onBack: () => void
  onOpen: (lectureId: string) => void
}) {
  const initialLectures: Lecture[] = []
  const initialRetrying: string[] = []
  const [lectures, setLectures] = useState(initialLectures)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [retryFailed, setRetryFailed] = useState(false)
  const [retryingIds, setRetryingIds] = useState(initialRetrying)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [reloadCount, setReloadCount] = useState(0)
  const lecturesUrl = `/api/courses/${encodeURIComponent(course)}/lectures`

  useEffect(() => {
    let active = true
    async function loadLectures() {
      try {
        const res = await fetch(lecturesUrl)
        if (!res.ok) throw new Error()
        const data: Lecture[] = await res.json()
        if (active) {
          setLectures(data)
          setLoaded(true)
          setLoadFailed(false)
        }
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    loadLectures()
    const timer = setInterval(loadLectures, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [lecturesUrl, reloadCount])

  async function uploadLecture(file: File) {
    setUploading(true)
    setUploadError('')
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(lecturesUrl, { method: 'POST', body: formData })
      if (res.status === 201) {
        setReloadCount((count) => count + 1)
      } else {
        setUploadError(uploadErrorMessage(res.status))
      }
    } catch {
      setUploadError('올리지 못했어요')
    } finally {
      setUploading(false)
    }
  }

  async function retryLecture(id: string) {
    setRetryingIds((ids) => [...ids, id])
    setRetryFailed(false)
    try {
      const res = await fetch(`${lecturesUrl}/${encodeURIComponent(id)}/retry`, { method: 'POST' })
      if (!res.ok) throw new Error()
      setReloadCount((count) => count + 1)
    } catch {
      setRetryFailed(true)
    } finally {
      setRetryingIds((ids) => ids.filter((item) => item !== id))
    }
  }

  return (
    <section>
      <button type="button" className="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> 뒤로
      </button>
      <h2 className="course-name">{course}</h2>
      <div className="upload">
        <label htmlFor="lecture-upload">녹음 올리기</label>
        <input
          id="lecture-upload"
          type="file"
          accept=".m4a,.mp3,.wav,.aac,.webm"
          disabled={uploading}
          onChange={async (event) => {
            const input = event.target
            const file = input.files?.[0]
            if (!file) return
            await uploadLecture(file)
            input.value = ''
          }}
        />
      </div>
      {uploading && <p className="course-status">올리는 중…</p>}
      {uploadError && (
        <p className="course-error" role="alert">
          {uploadError}
        </p>
      )}
      {loadFailed && (
        <p className="course-error" role="alert">
          강의를 불러오지 못했어요
        </p>
      )}
      {retryFailed && (
        <p className="course-error" role="alert">
          다시 시도하지 못했어요
        </p>
      )}
      {!loaded && !loadFailed && <p className="course-status">불러오는 중…</p>}
      {loaded && lectures.length === 0 && <p className="course-status">아직 강의가 없어요</p>}
      {lectures.length > 0 && (
        <ol className="lectures">
          {lectures.map((lecture) => {
            const title = lectureTitle(lecture)
            return (
              <li key={lecture.id}>
                <LectureDate date={lecture.date} />
                <div>
                  {lecture.status === 'done' ? (
                    <button
                      type="button"
                      className="l-title"
                      onClick={() => onOpen(lecture.id)}
                    >
                      {title}
                    </button>
                  ) : (
                    <div className="l-title">{title}</div>
                  )}
                  {title !== lecture.id && (lecture.date === null || lecture.title === null) && (
                    <div className="l-status">{lecture.id}</div>
                  )}
                  <LectureStatus lecture={lecture} />
                  {lecture.status === 'failed' && (
                    <button
                      type="button"
                      className="pill"
                      disabled={retryingIds.includes(lecture.id)}
                      onClick={() => retryLecture(lecture.id)}
                    >
                      다시 시도
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <MaterialList course={course} />
    </section>
  )
}
