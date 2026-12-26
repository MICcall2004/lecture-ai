import { useEffect, useState } from 'react'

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

export default function LectureList({ course, onBack }: { course: string; onBack: () => void }) {
  const initialLectures: Lecture[] = []
  const [lectures, setLectures] = useState(initialLectures)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [retryFailed, setRetryFailed] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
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
  }, [lecturesUrl, retryCount])

  async function retryLecture(id: string) {
    setRetryFailed(false)
    try {
      const res = await fetch(`${lecturesUrl}/${encodeURIComponent(id)}/retry`, { method: 'POST' })
      if (!res.ok) throw new Error()
      setRetryCount((count) => count + 1)
    } catch {
      setRetryFailed(true)
    }
  }

  return (
    <section>
      <button type="button" className="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> 뒤로
      </button>
      <h2 className="course-name">{course}</h2>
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
          {lectures.map((lecture) => (
            <li key={lecture.id}>
              <LectureDate date={lecture.date} />
              <div>
                <div className="l-title">{lectureTitle(lecture)}</div>
                {lecture.date === null && lectureTitle(lecture) !== lecture.id && (
                  <div className="l-status">{lecture.id}</div>
                )}
                <LectureStatus lecture={lecture} />
                {lecture.status === 'failed' && (
                  <button type="button" className="pill" onClick={() => retryLecture(lecture.id)}>
                    다시 시도
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
