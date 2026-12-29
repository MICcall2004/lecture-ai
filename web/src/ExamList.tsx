import { useEffect, useState } from 'react'
import DeleteButton from './DeleteButton.tsx'

type Exam = { name: string; status: string; error: string | null }

function parseExamName(name: string) {
  if (name === 'exam') return { label: '첫 시험자료', month: null, day: null }
  const match = /^exam-(\d{4})-(\d{2})-(\d{2})(?:-(\d+))?$/.exec(name)
  if (!match) return { label: name, month: null, day: null }
  const month = Number(match[2])
  const day = Number(match[3])
  const suffix = match[4] ? ` ${match[4]}` : ''
  return { label: `${month}월 ${day}일 시험자료${suffix}`, month, day }
}

export function documentLabel(url: string): { tag: string; name: string } {
  const exam = /\/exams\/([^/]+)$/.exec(url)
  if (exam) return { tag: '시험자료', name: parseExamName(decodeURIComponent(exam[1])).label }
  const note = /\/lectures\/([^/]+)\/note$/.exec(url)
  if (!note) return { tag: '', name: '' }
  const id = decodeURIComponent(note[1])
  const date = /^(\d{4})-(\d{2})-(\d{2})(?:-\d+)?$/.exec(id)
  const name = date ? `${date[1]}년 ${Number(date[2])}월 ${Number(date[3])}일` : id
  return { tag: '강의노트', name }
}

function ExamIcon({ month, day, status }: { month: number | null; day: number | null; status: string }) {
  if (month !== null && day !== null) {
    const cls = status === 'failed' ? 'date bad' : status === 'done' ? 'date' : 'date run'
    return <span className={cls}><small>{month}월</small><b>{day}</b></span>
  }
  return (
    <span className={status === 'failed' ? 'sq bad' : 'sq c0'} aria-hidden="true">
      <svg className="ic" viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM14 3v4h4" /></svg>
    </span>
  )
}

export default function ExamList({
  course,
  onOpen,
  openPath = '',
  editing = false,
}: {
  course: string
  onOpen: (name: string) => void
  openPath?: string
  editing?: boolean
}) {
  const initialExams: Exam[] = []
  const [exams, setExams] = useState(initialExams)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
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

  return (
    <section>
      {loadFailed && (
        <p className="course-error" role="alert">
          시험자료를 불러오지 못했어요
        </p>
      )}
      {loaded && exams.length === 0 && <p className="course-status">아직 시험자료가 없어요</p>}
      {exams.length > 0 && (
        <div className="card">
          <ul className="rows">
            {exams.map((exam) => {
              const info = parseExamName(exam.name)
              const path = `exams/${encodeURIComponent(exam.name)}`
              return (
                <li key={exam.name}>
                  <ExamIcon month={info.month} day={info.day} status={exam.status} />
                  <div>
                    {exam.status === 'done' ? (
                      <button
                        type="button"
                        className="row-btn"
                        aria-current={openPath === path || undefined}
                        onClick={() => onOpen(exam.name)}
                      >
                        {info.label}
                      </button>
                    ) : (
                      <b>{info.label}</b>
                    )}
                    {exam.status === 'done' && <small>만들기 완료</small>}
                    {(exam.status === 'queued' || exam.status === 'writing_exam') && <small className="run">만드는 중</small>}
                    {exam.status === 'failed' && <small className="bad">{exam.error || '만들기에 실패했어요'}</small>}
                  </div>
                  {editing && (
                    <DeleteButton
                      url={`${examsUrl}/${encodeURIComponent(exam.name)}`}
                      label={info.label}
                      onDeleted={() => { if (openPath === path) onOpen(''); setReloadCount((count) => count + 1) }}
                    />
                  )}
                  {!editing && exam.status === 'done' && (
                    <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
