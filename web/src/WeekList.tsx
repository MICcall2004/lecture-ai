import { useState } from 'react'
import { localDate } from './Calendar.tsx'
import { classesOn, courseColor, courseLabel, inTerm, type Entry, type Term } from './timetable.ts'
import './week.css'

type Lecture = { course: string; id: string; date: string; title: string | null; status: string }
type Row = { course: string; start: string; end: string; lecture: Lecture | null }

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

export function weekDates(date: string): string[] {
  const [year, month, day] = date.split('-').map(Number)
  const offset = (new Date(year, month - 1, day).getDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => localDate(new Date(year, month - 1, day - offset + i)))
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  return localDate(new Date(year, month - 1, day + days))
}

function weekTitle(first: string, last: string): string {
  const [, m1, d1] = first.split('-').map(Number)
  const [, m2, d2] = last.split('-').map(Number)
  return m1 === m2 ? `${m1}월 ${d1}일 – ${d2}일` : `${m1}월 ${d1}일 – ${m2}월 ${d2}일`
}

function statusText(status: string): string {
  if (status === 'queued') return '대기 중'
  if (status === 'transcribing') return '받아 적는 중…'
  if (status === 'writing_notes') return '노트 쓰는 중…'
  return status === 'failed' ? '처리에 실패했어요' : ''
}

function barClass(color: number | null, plan: boolean): string {
  return ['w-bar', color !== null && `k${color}`, plan && 'plan'].filter(Boolean).join(' ')
}

function dayRows(date: string, entries: Entry[], term: Term | null, lectures: Lecture[], now: Date): Row[] {
  const classes = inTerm(date, term) ? classesOn(entries, date, now) : []
  const dayLectures = lectures.filter((lecture) => lecture.date === date)
  const rows: Row[] = []
  const placed: string[] = []
  for (const item of classes) {
    const matched = dayLectures.filter((lecture) => lecture.course === item.course)
    if (matched.length > 0) {
      if (!placed.includes(item.course)) {
        placed.push(item.course)
        for (const lecture of matched) rows.push({ course: lecture.course, start: item.start, end: '', lecture })
      }
    } else {
      rows.push({ course: item.course, start: item.start, end: item.end, lecture: null })
    }
  }
  for (const lecture of dayLectures) {
    if (!placed.includes(lecture.course)) rows.push({ course: lecture.course, start: '', end: '', lecture })
  }
  return rows
}

export default function WeekList({ today, entries, term, lectures, onOpenLecture, onUpload }: {
  today: string; entries: Entry[]; term: Term | null; lectures: Lecture[]
  onOpenLecture: (course: string, lectureId: string) => void; onUpload: (date: string, course: string) => void
}) {
  const [picked, setPicked] = useState('')
  const base = picked || (term && term.end && today > term.end ? term.end : today)
  const dates = weekDates(base)
  const [ty, tm, td] = today.split('-').map(Number)
  const now = new Date(ty, tm - 1, td)
  const days = dates
    .map((date, index) => ({ date, index, rows: dayRows(date, entries, term, lectures, now) }))
    .filter((day) => day.index < 5 || day.rows.length > 0)
  const isLatest = dates[6] >= today

  return (
    <section className="card week">
      <div className="w-head">
        <button type="button" aria-label="이전 주" onClick={() => setPicked(addDays(dates[0], -7))}><span aria-hidden="true">‹</span></button>
        <h3>{weekTitle(days[0].date, days[days.length - 1].date)}</h3>
        <button type="button" aria-label="다음 주" disabled={isLatest} onClick={() => setPicked(addDays(dates[0], 7))}><span aria-hidden="true">›</span></button>
      </div>
      <ol className="w-days">
        {days.map(({ date, index, rows }) => {
          const [, month, dayNum] = date.split('-').map(Number)
          return (
            <li key={date} className="w-day">
              <div className={date === today ? 'w-date today' : 'w-date'}>
                <span>{WEEKDAYS[index]}</span>
                <b>{dayNum}</b>
              </div>
              {rows.length === 0 ? <p className="w-empty">수업 없음</p> : (
                <ul className="w-list">
                  {rows.map((row, rowIndex) => {
                    const label = courseLabel(row.course, entries)
                    const color = courseColor(row.course, entries)
                    if (!row.lecture) {
                      return (
                        <li key={`plan-${row.course}-${row.start}-${row.end}-${rowIndex}`} className="w-row">
                          <span className={barClass(color, true)} aria-hidden="true" />
                          <span className="w-body"><b className="plan">{label}</b><small>{`${row.start}–${row.end}`}</small></span>
                          {date <= today && <button type="button" className="w-up" aria-label={`${label} 녹음 올리기`} onClick={() => onUpload(date, row.course)}>녹음 올리기</button>}
                        </li>
                      )
                    }
                    const { lecture } = row
                    const done = lecture.status === 'done'
                    const title = done && lecture.title ? lecture.title : `${month}월 ${dayNum}일 강의`
                    const meta = [label, row.start].filter(Boolean).join(' · ')
                    const body = (
                      <>
                        <span className={barClass(color, false)} aria-hidden="true" />
                        <span className="w-body"><b>{title}</b><small>{meta}</small></span>
                        {done ? <span className="w-act">노트</span> : <span className={lecture.status === 'failed' ? 'w-st err' : 'w-st'}>{statusText(lecture.status)}</span>}
                      </>
                    )
                    return <li key={`${row.course}-${lecture.id}`}>{done ? <button type="button" className="w-row" onClick={() => onOpenLecture(lecture.course, lecture.id)}>{body}</button> : <div className="w-row">{body}</div>}</li>
                  })}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
