import { useEffect, useState } from 'react'
import Calendar, { localDate } from './Calendar.tsx'
import DeleteButton from './DeleteButton.tsx'
import { classesOn, courseColor, courseLabel, inTerm, type Entry, type Term } from './timetable.ts'
import UploadSheet from './UploadSheet.tsx'
import WeekList from './WeekList.tsx'
import './home.css'

type Lecture = { id: string; date: string | null; title: string | null; status: string; error: string | null }
type CourseSummary = { name: string; lectures: Lecture[]; materials: number; exams: number }
const VIEW_KEY = 'calendar-view'
const trashIcon = <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>

function readView() {
  try { return localStorage.getItem(VIEW_KEY) === 'month' ? 'month' : 'week' } catch { return 'week' }
}

function termLabel(now: Date, term: Term | null): string {
  if (term && localDate(now) <= term.end) {
    const [year, month] = term.start.split('-').map(Number)
    return month <= 6 ? `${year} 봄학기` : `${year} 가을학기`
  }
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  return month >= 3 && month <= 8 ? `${year} 봄학기` : `${month <= 2 ? year - 1 : year} 가을학기`
}

function statusText(status: string) {
  if (status === 'queued') return '대기 중'
  if (status === 'transcribing') return '받아 적는 중…'
  if (status === 'writing_notes') return '노트 쓰는 중…'
  return status === 'failed' ? '처리에 실패했어요' : ''
}

function courseMeta(course: CourseSummary) {
  return [`강의 ${course.lectures.length}개`, course.materials && `PDF ${course.materials}개`, course.exams && `시험자료 ${course.exams}개`].filter(Boolean).join(' · ')
}

function courseTag(lectures: Lecture[]) {
  if (lectures.some((lecture) => lecture.status !== 'done' && lecture.status !== 'failed')) return <span className="tag b">처리 중</span>
  return lectures.some((lecture) => lecture.status === 'failed') ? <span className="tag r">실패</span> : null
}

export default function Home({ onOpenCourse, onOpenLecture, onOpenTimetable, onDeleted, entries = [], term = null }: {
  onOpenCourse: (course: string) => void
  onOpenLecture: (course: string, lectureId: string) => void
  onOpenTimetable?: (courses: string[]) => void
  onDeleted?: () => void
  entries?: Entry[]
  term?: Term | null
}) {
  const initialSummary: CourseSummary[] = []
  const [summary, setSummary] = useState(initialSummary)
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [view, setView] = useState(readView)
  const [switched, setSwitched] = useState(false)
  const [selected, setSelected] = useState('')
  const [uploadDate, setUploadDate] = useState('')
  const [uploadCourse, setUploadCourse] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    let active = true
    async function loadSummary() {
      try {
        const res = await fetch('/api/summary')
        if (!res.ok) throw new Error()
        const data: CourseSummary[] = await res.json()
        if (active) { setSummary(data); setLoaded(true); setLoadFailed(false); if (data.length === 0) setDeleting(false) }
      } catch {
        if (active) setLoadFailed(true)
      }
    }
    loadSummary()
    const timer = setInterval(loadSummary, 3000)
    return () => { active = false; clearInterval(timer) }
  }, [reloadCount])

  function switchView(next: string) {
    if (next === view) return
    setView(next)
    setSwitched(true)
    try { localStorage.setItem(VIEW_KEY, next) } catch {}
  }

  function handleDeleted(all = false) {
    if (all) setDeleting(false)
    setReloadCount((count) => count + 1)
    onDeleted?.()
  }

  const now = new Date()
  const today = localDate(now)
  const lectures = summary.flatMap((course) =>
    course.lectures.flatMap((lecture) =>
      lecture.date ? [{ course: course.name, id: lecture.id, date: lecture.date, title: lecture.title, status: lecture.status }] : [],
    ),
  )
  const dayLectures = summary.flatMap((course) => {
    const color = courseColor(course.name, entries)
    return course.lectures.filter((lecture) => selected && lecture.date === selected).map((lecture) => ({ course: course.name, color, lecture }))
  })
  const dayClasses = selected && inTerm(selected, term) ? classesOn(entries, selected, now) : []
  const uploadClasses = uploadDate && inTerm(uploadDate, term)
    ? classesOn(entries, uploadDate, now).filter((item) => !uploadCourse || item.course === uploadCourse)
    : []
  const recordedCourses = new Set(dayLectures.map(({ course }) => course))
  const planned = dayClasses.filter((item) => !recordedCourses.has(item.course))
  const [selYear, selMonth, selDay] = selected ? selected.split('-').map(Number) : [0, 0, 0]
  const weekday = selected ? '일월화수목금토'[new Date(selYear, selMonth - 1, selDay).getDay()] : ''

  return (
    <div className="home">
      <div className="intro">
        <p className="term">{termLabel(now, term)}</p>
        <h2 className="hero">수업 녹음만 올리면,<br />강의노트부터 시험 정리까지</h2>
      </div>
      {loadFailed && <p className="error" role="alert">목록을 불러오지 못했어요</p>}
      <div className="tt-bar">
        <div className="view-toggle" data-view={view}>
          <button type="button" aria-pressed={view === 'month'} onClick={() => switchView('month')}>달</button>
          <button type="button" aria-pressed={view === 'week'} onClick={() => switchView('week')}>주</button>
        </div>
        <button type="button" className="pill" onClick={() => onOpenTimetable?.(summary.map((course) => course.name))}>시간표</button>
      </div>
      <div key={view} className={switched ? 'view-body switched' : 'view-body'}>
        {view === 'week' ? (
          <WeekList today={today} entries={entries} term={term} lectures={lectures} onOpenLecture={onOpenLecture} onUpload={(date, course) => { setUploadDate(date); setUploadCourse(course) }} />
        ) : (
          <>
            <Calendar today={today} selected={selected} entries={entries} term={term} lectures={lectures} onSelect={setSelected} />
            {!selected ? (
              <p className="hint">날짜를 누르면 그날 녹음을 올릴 수 있어요</p>
            ) : (
              <section className="card">
                <div className="ch"><h3>{selMonth}월 {selDay}일 {weekday}요일</h3><small>강의 {dayLectures.length}개</small></div>
                {dayLectures.length === 0 && planned.length === 0 ? <p className="empty">이 날은 강의가 없어요</p> : (
                  <ul className="rows">
                    {dayLectures.map(({ course, color, lecture }) => {
                      const label = courseLabel(course, entries)
                      const done = lecture.status === 'done'
                      const title = done && lecture.title ? lecture.title : `${selMonth}월 ${selDay}일 강의`
                      const status = statusText(lecture.status)
                      const body = (
                        <>
                          <span className={color === null ? 'sq' : `sq k${color}`} aria-hidden="true">{label[0].toUpperCase()}</span>
                          <div><b>{title}</b><small>{status ? `${label} · ${status}` : label}</small></div>
                          {done && <span className="chev" aria-hidden="true">›</span>}
                        </>
                      )
                      return <li key={`${course}-${lecture.id}`}>{done ? <button type="button" className="row" onClick={() => onOpenLecture(course, lecture.id)}>{body}</button> : <div className="row">{body}</div>}</li>
                    })}
                    {planned.map((item, index) => {
                      const label = item.title || item.course
                      const color = courseColor(item.course, entries)
                      return (
                        <li key={`plan-${item.course}-${item.start}-${index}`}>
                          <div className="row planned">
                            <span className={color === null ? 'sq' : `sq k${color}`} aria-hidden="true">{label[0].toUpperCase()}</span>
                            <div><b>{label}</b><small>{`${item.start}–${item.end} · 녹음 없음`}</small></div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>
      <section className="card courses">
        <div className="ch">
          <h3>내 과목</h3>
          <div className="ch-end">
            <small>{summary.length}개</small>
            {summary.length > 0 && <button type="button" className="del-toggle" aria-label={deleting ? undefined : '과목 삭제'} aria-pressed={deleting} onClick={() => setDeleting((v) => !v)}>{deleting ? '완료' : trashIcon}</button>}
          </div>
        </div>
        {!loaded && !loadFailed && <p className="empty">불러오는 중…</p>}
        {loaded && summary.length === 0 && <p className="empty">아직 과목이 없어요</p>}
        {summary.length > 0 && (
          <ul className="rows">
            {summary.map((course) => {
              const label = courseLabel(course.name, entries)
              const color = courseColor(course.name, entries)
              return (
                <li key={course.name}>
                  <button type="button" className="row" onClick={() => onOpenCourse(course.name)}>
                    <span className={color === null ? 'sq' : `sq k${color}`} aria-hidden="true">{label[0].toUpperCase()}</span>
                    <div><b>{label}</b><small>{courseMeta(course)}</small></div>
                    {!deleting && courseTag(course.lectures)}
                    {!deleting && <span className="chev" aria-hidden="true">›</span>}
                  </button>
                  {deleting && <DeleteButton url={`/api/courses/${encodeURIComponent(course.name)}`} label={label} onDeleted={() => handleDeleted()} />}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {deleting && summary.length > 0 && (
        <div className="card del-all">
          <DeleteButton url="/api/courses" label="과목 전체" text="과목 전체 삭제" question={`과목 ${summary.length}개를 삭제할까요?`} onDeleted={() => handleDeleted(true)} />
        </div>
      )}
      {view === 'month' && selected && <div className="bar"><button type="button" className="cta" onClick={() => { setUploadDate(selected); setUploadCourse('') }}>{selMonth}월 {selDay}일 녹음 올리기</button></div>}
      {uploadDate && (
        <UploadSheet date={uploadDate} courses={summary.map((course) => course.name)} entries={entries} classes={uploadClasses} onClose={() => { setUploadDate(''); setUploadCourse('') }} onUploaded={() => { setUploadDate(''); setUploadCourse(''); setReloadCount((count) => count + 1) }} />
      )}
    </div>
  )
}
