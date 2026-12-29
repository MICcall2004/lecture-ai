import { useEffect, useState } from 'react'
import DeleteButton from './DeleteButton.tsx'
import ExamList from './ExamList.tsx'
import LectureList from './LectureList.tsx'
import MaterialList from './MaterialList.tsx'
import './course.css'

type Summary = { name: string; lectures: { id: string }[]; materials: number; exams: number }

export default function CoursePage({
  course,
  label = course,
  tab,
  onTab,
  onBack,
  onOpen,
  openPath = '',
  onDeleted = () => {},
}: {
  course: string
  label?: string
  tab: string
  onTab: (tab: string) => void
  onBack: () => void
  onOpen: (path: string) => void
  openPath?: string
  onDeleted?: () => void
}) {
  const initialSummaries: Summary[] = []
  const [summaries, setSummaries] = useState(initialSummaries)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [createdCount, setCreatedCount] = useState(0)
  const [editing, setEditing] = useState(false)
  const summary = summaries.find((item) => item.name === course)
  const tabs = [
    { id: 'lectures', label: '강의', count: summary?.lectures.length },
    { id: 'materials', label: '자료', count: summary?.materials },
    { id: 'exams', label: '시험', count: summary?.exams },
  ]

  useEffect(() => {
    let active = true
    async function loadSummaries() {
      try {
        const res = await fetch('/api/summary')
        if (!res.ok) throw new Error()
        const data: Summary[] = await res.json()
        if (active) setSummaries(data)
      } catch {
        if (active) setSummaries([])
      }
    }
    loadSummaries()
    const timer = setInterval(loadSummaries, 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [createdCount])

  async function createExam() {
    setCreating(true)
    setCreateError('')
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(course)}/exams`, { method: 'POST' })
      if (res.status === 202) {
        setCreatedCount((count) => count + 1)
        onTab('exams')
      } else {
        setCreateError(res.status === 400 ? '노트가 없어서 만들 수 없어요' : '만들지 못했어요')
      }
    } catch {
      setCreateError('만들지 못했어요')
    } finally {
      setCreating(false)
    }
  }

  const createButton = (className: string) => (
    <button type="button" className={className} disabled={creating} onClick={createExam}>
      시험자료 만들기
    </button>
  )

  return (
    <section className="course-page">
      <div className="top">
        <button type="button" className="back" onClick={onBack}>
          <span aria-hidden="true">‹</span> 과목
        </button>
        <div className="top-actions">
          <button type="button" className={editing ? 'pill' : 'mini'} aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
            {editing ? '완료' : '편집'}
          </button>
          {tab !== 'exams' && createButton('pill')}
        </div>
      </div>
      <h2>{label}</h2>
      {summary && (
        <p className="meta">
          강의 {summary.lectures.length}개 · PDF {summary.materials}개 · 시험자료 {summary.exams}개
        </p>
      )}
      <div className="seg">
        {tabs.map(({ id, label, count }) => (
          <button
            key={id}
            type="button"
            className={tab === id ? 'sel' : ''}
            aria-pressed={tab === id}
            onClick={() => onTab(id)}
          >
            {count === undefined ? label : `${label} ${count}`}
          </button>
        ))}
      </div>
      {createError && (
        <p className="course-error" role="alert">
          {createError}
        </p>
      )}
      {tab === 'lectures' && (
        <LectureList
          course={course}
          onOpen={(id) => onOpen(id ? `lectures/${encodeURIComponent(id)}/note` : '')}
          openPath={openPath}
          editing={editing}
        />
      )}
      {tab === 'materials' && <MaterialList course={course} editing={editing} />}
      {tab === 'exams' && (
        <ExamList
          key={createdCount}
          course={course}
          onOpen={(name) => onOpen(name ? `exams/${encodeURIComponent(name)}` : '')}
          openPath={openPath}
          editing={editing}
        />
      )}
      {tab === 'exams' && createButton('cta')}
      {editing && (
        <div className="course-del">
          <span>이 과목</span>
          <DeleteButton url={`/api/courses/${encodeURIComponent(course)}`} label="과목" onDeleted={onDeleted} />
        </div>
      )}
    </section>
  )
}
