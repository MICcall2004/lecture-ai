import { useEffect, useState } from 'react'

type Exam = { name: string; status: string; error: string | null }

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
  }, [examsUrl])

  return (
    <section>
      <h3>시험자료</h3>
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
