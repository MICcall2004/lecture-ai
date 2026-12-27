import { useEffect, useState } from 'react'

type Exam = { name: string; status: string; error: string | null }

function createErrorMessage(status: number) {
  if (status === 400) return '노트가 없어서 만들 수 없어요'
  return '만들지 못했어요'
}

export default function ExamList({
  course,
  onOpen,
}: {
  course: string
  onOpen: (name: string) => void
}) {
  const initialExams: Exam[] = []
  const [exams, setExams] = useState(initialExams)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [reloadCount, setReloadCount] = useState(0)
  const examsUrl = `/api/courses/${encodeURIComponent(course)}/exams`

  useEffect(() => {
    let active = true
    async function loadExams() {
      try {
        const res = await fetch(examsUrl)
        if (!res.ok) throw new Error()
        const data: Exam[] = await res.json()
        if (active) {
          setExams(data)
          setLoaded(true)
          setLoadFailed(false)
        }
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    loadExams()
    const timer = setInterval(loadExams, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [examsUrl, reloadCount])

  async function createExam() {
    setCreating(true)
    setCreateError('')
    try {
      const res = await fetch(examsUrl, { method: 'POST' })
      if (res.status === 202) {
        setReloadCount((count) => count + 1)
      } else {
        setCreateError(createErrorMessage(res.status))
      }
    } catch {
      setCreateError('만들지 못했어요')
    } finally {
      setCreating(false)
    }
  }

  return (
    <section>
      <h3>시험자료</h3>
      <button type="button" className="pill" disabled={creating} onClick={createExam}>
        시험자료 만들기
      </button>
      {createError && (
        <p className="course-error" role="alert">
          {createError}
        </p>
      )}
      {loadFailed && (
        <p className="course-error" role="alert">
          시험자료를 불러오지 못했어요
        </p>
      )}
      {loaded && exams.length === 0 && <p className="course-status">아직 시험자료가 없어요</p>}
      {exams.length > 0 && (
        <ol className="lectures">
          {exams.map((exam) => (
            <li key={exam.name}>
              <div />
              <div>
                {exam.status === 'done' ? (
                  <button type="button" className="l-title" onClick={() => onOpen(exam.name)}>
                    {exam.name}
                  </button>
                ) : (
                  <div className="l-title">{exam.name}</div>
                )}
                {(exam.status === 'queued' || exam.status === 'writing_exam') && (
                  <div className="l-status run">만드는 중</div>
                )}
                {exam.status === 'failed' && <div className="l-status err">{exam.error}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
