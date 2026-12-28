import { useState } from 'react'
import { calendarMarks, type Entry, type Mark, type Term } from './timetable.ts'
import './calendar.css'

export function localDate(day: Date): string {
  const month = String(day.getMonth() + 1).padStart(2, '0')
  const date = String(day.getDate()).padStart(2, '0')
  return `${day.getFullYear()}-${month}-${date}`
}

function dotClass(mark: Mark): string {
  return ['dot', mark.color !== null && `k${mark.color}`, !mark.recorded && 'plan'].filter(Boolean).join(' ')
}

function dayLabel(day: number, marks: Mark[]): string | undefined {
  if (marks.length === 0) return undefined
  const detail = marks.map((mark) => `${mark.label} ${mark.recorded ? '녹음 있음' : '수업만'}`).join(', ')
  return `${day}일 ${detail}`
}

export default function Calendar({
  today,
  selected,
  entries = [],
  term = null,
  lectures = [],
  onSelect,
}: {
  today: string
  selected: string
  entries?: Entry[]
  term?: Term | null
  lectures?: { course: string; date: string }[]
  onSelect: (date: string) => void
}) {
  const [todayYear, todayMonth] = today.split('-').map(Number)
  const [firstDay, setFirstDay] = useState(new Date(todayYear, todayMonth - 1, 1))
  const year = firstDay.getFullYear()
  const month = firstDay.getMonth()
  const blanks = Array.from({ length: firstDay.getDay() }, (_, index) => index)
  const dayCount = new Date(year, month + 1, 0).getDate()
  const dates = Array.from({ length: dayCount }, (_, index) =>
    localDate(new Date(year, month, index + 1)),
  )
  const marks = calendarMarks(entries, term, lectures, dates)

  return (
    <section className="card calendar">
      <div className="ch">
        <h3>
          {year}년 {month + 1}월
        </h3>
        <div className="arrows">
          <button
            type="button"
            aria-label="이전 달"
            onClick={() => setFirstDay(new Date(year, month - 1, 1))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="다음 달"
            disabled={dates.includes(today)}
            onClick={() => setFirstDay(new Date(year, month + 1, 1))}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
      <div className="grid">
        {['일', '월', '화', '수', '목', '금', '토'].map((weekday) => (
          <span key={weekday} className="weekday">
            {weekday}
          </span>
        ))}
        {blanks.map((blank) => (
          <span key={blank} />
        ))}
        {dates.map((date, index) => {
          const dayMarks = marks.filter((mark) => mark.date === date)
          return (
            <button
              key={date}
              type="button"
              className="day"
              aria-label={dayLabel(index + 1, dayMarks)}
              aria-pressed={date === selected}
              disabled={date > today}
              onClick={() => onSelect(date)}
            >
              <b>{index + 1}</b>
              <span className="dots" aria-hidden="true">
                {dayMarks.map((mark) => <i key={mark.course} className={dotClass(mark)} />)}
              </span>
            </button>
          )
        })}
      </div>
      <div className="legend">
        <span><i aria-hidden="true" />녹음 있음</span>
        <span><i className="plan" aria-hidden="true" />수업만</span>
      </div>
    </section>
  )
}
