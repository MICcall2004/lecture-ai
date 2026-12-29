import { useEffect, useState } from 'react'
import DeleteButton from './DeleteButton.tsx'
import FileUpload from './FileUpload.tsx'

type Lecture = { id: string; date: string | null; title: string | null; status: string; error: string | null }

function dateParts(date: string | null) {
  if (date === null) return null
  const [, month, day] = date.split('-')
  return { month: Number(month), day: Number(day) }
}

function lectureTitle(lecture: Lecture) {
  if (lecture.status === 'done') return lecture.title ?? lecture.id
  const parts = dateParts(lecture.date)
  return parts ? `${parts.month}월 ${parts.day}일 강의` : lecture.id
}

function runningInfo(status: string) {
  if (status === 'queued') return { text: '대기 중', step: 1 }
  if (status === 'transcribing') return { text: '받아 적는 중', step: 2 }
  return { text: '노트 생성 중', step: 3 }
}

function uploadErrorMessage(status: number) {
  if (status === 400) return '지원하지 않는 파일 형식이에요'
  if (status === 413) return '파일이 너무 커요(500MB까지)'
  return '올리지 못했어요'
}

function LectureDate({ date, status }: { date: string | null; status: string }) {
  const parts = dateParts(date)
  const cls = status === 'done' ? 'date' : status === 'failed' ? 'date bad' : 'date run'
  return (
    <span className={cls} aria-hidden={parts === null || undefined}>
      {parts && <><small>{parts.month}월</small><b>{parts.day}</b></>}
    </span>
  )
}

function LectureStatus({ lecture }: { lecture: Lecture }) {
  if (lecture.status === 'done') return <small>노트 완료</small>
  if (lecture.status === 'failed') return <small className="bad">{lecture.error || '처리에 실패했어요'}</small>
  const { text, step } = runningInfo(lecture.status)
  return (
    <>
      <small className="run">{text}</small>
      <div className="prog" role="progressbar" aria-label="대기 · 받아 적기 · 노트" aria-valuenow={step} aria-valuemin={1} aria-valuemax={3}>
        {[1, 2, 3].map((n) => <i key={n} className={n <= step ? 'on' : ''} />)}
      </div>
    </>
  )
}

export default function LectureList({
  course,
  onOpen,
  openPath = '',
  editing = false,
}: {
  course: string
  onOpen: (lectureId: string) => void
  openPath?: string
  editing?: boolean
}) {
  const initialLectures: Lecture[] = []
  const initialRetrying: string[] = []
  const [lectures, setLectures] = useState(initialLectures)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [retryFailed, setRetryFailed] = useState(false)
  const [retryingIds, setRetryingIds] = useState(initialRetrying)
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
        <div className="card">
          <ul className="rows">
            {lectures.map((lecture) => {
              const title = lectureTitle(lecture)
              const path = `lectures/${encodeURIComponent(lecture.id)}/note`
              return (
                <li key={lecture.id}>
                  <LectureDate date={lecture.date} status={lecture.status} />
                  <div>
                    {lecture.status === 'done' ? (
                      <button
                        type="button"
                        className="row-btn"
                        aria-current={openPath === path || undefined}
                        onClick={() => onOpen(lecture.id)}
                      >
                        {title}
                      </button>
                    ) : (
                      <b>{title}</b>
                    )}
                    <LectureStatus lecture={lecture} />
                  </div>
                  {editing && (
                    <DeleteButton
                      url={`${lecturesUrl}/${encodeURIComponent(lecture.id)}`}
                      label={title}
                      onDeleted={() => { if (openPath === path) onOpen(''); setReloadCount((count) => count + 1) }}
                    />
                  )}
                  {!editing && lecture.status === 'done' && (
                    <>
                      <span className="tag g">완료</span>
                      <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                    </>
                  )}
                  {!editing && lecture.status === 'failed' && (
                    <button type="button" className="mini" disabled={retryingIds.includes(lecture.id)} onClick={() => retryLecture(lecture.id)}>
                      다시 시도
                    </button>
                  )}
                  {!editing && lecture.status !== 'done' && lecture.status !== 'failed' && <span className="tag b">처리 중</span>}
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <FileUpload id="lecture-upload" label="수업 녹음 올리기" accept=".m4a,.mp3,.wav,.aac,.webm" url={lecturesUrl} errorMessage={uploadErrorMessage} onUploaded={() => setReloadCount((count) => count + 1)} />
    </section>
  )
}
