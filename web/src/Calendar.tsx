import { useState } from 'react'
import './calendar.css'

export function localDate(day: Date): string {
  const month = String(day.getMonth() + 1).padStart(2, '0')
  const date = String(day.getDate()).padStart(2, '0')
  return `${day.getFullYear()}-${month}-${date}`
}

export default function Calendar({
  today,
  selected,
  marks,
  onSelect,
}: {
  today: string
  selected: string
  marks: { date: string; color: number | null }[]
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
        {dates.map((date, index) => (
          <button
            key={date}
            type="button"
            className="day"
            aria-pressed={date === selected}
            disabled={date > today}
            onClick={() => onSelect(date)}
          >
            <b>{index + 1}</b>
            <span className="dots">
              {marks
                .filter((mark) => mark.date === date)
                .map((mark, markIndex) => (
                  <i key={markIndex} className={mark.color === null ? 'dot' : `dot k${mark.color}`} />
                ))}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
