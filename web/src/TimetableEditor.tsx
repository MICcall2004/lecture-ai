import { useEffect, useId, useState } from 'react'
import { timetableError, type Entry, type Slot } from './timetable.ts'
import './sheet.css'
import './timetable.css'

const DAYS = ['월', '화', '수', '목', '금', '토', '일']
const emptySlot = (): Slot => ({ day: 0, start: '', end: '' })

export default function TimetableEditor({ courses, onSaved, onClose }: {
  courses: string[]; onSaved: () => void; onClose: () => void
}) {
  const listId = useId()
  const initialEntries: Entry[] = []
  const [entries, setEntries] = useState(initialEntries)
  const [loadState, setLoadState] = useState('loading')
  const [hadSaved, setHadSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true
    fetch('/api/timetable')
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data: { courses: Entry[] }) => {
        if (active) { setEntries(data.courses); setHadSaved(data.courses.length > 0); setLoadState('ready') }
      })
      .catch(() => { if (active) setLoadState('error') })
    return () => { active = false }
  }, [])

  function updateEntry(index: number, next: Entry) {
    setSaveError('')
    setEntries((prev) => prev.map((item, i) => (i === index ? next : item)))
  }

  function updateSlot(entryIndex: number, slotIndex: number, next: Slot) {
    const entry = entries[entryIndex]
    updateEntry(entryIndex, { ...entry, slots: entry.slots.map((slot, j) => (j === slotIndex ? next : slot)) })
  }

  async function save() {
    setSaving(true); setSaveError('')
    try {
      const res = await fetch('/api/timetable', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courses: entries }),
      })
      if (!res.ok) throw new Error()
      onSaved()
    } catch {
      setSaveError('저장하지 못했어요')
    } finally {
      setSaving(false)
    }
  }

  const error = loadState === 'ready' ? timetableError(entries) : ''
  const alert = loadState === 'error' ? '시간표를 불러오지 못했어요' : error || saveError
  const disabled = loadState !== 'ready' || saving || Boolean(error) || (entries.length === 0 && !hadSaved)

  return (
    <div className="sheet tt-sheet" role="dialog" aria-labelledby="tt-title">
      <div className="dim" aria-hidden="true" />
      <section>
        <div className="tt-head">
          <h3 id="tt-title">시간표</h3>
          <button type="button" className="mini" onClick={onClose}>닫기</button>
        </div>
        <div className="tt-body">
          {loadState === 'loading' && <p className="tt-msg">불러오는 중…</p>}
          {loadState === 'ready' && (
            <>
              {entries.map((entry, index) => (
                <div key={index} className="tt-card">
                  <label className="tt-field"><span>과목 이름</span><input className="input" type="text" placeholder="예: 운영체제" value={entry.title} onChange={(e) => updateEntry(index, { ...entry, title: e.target.value })} /></label>
                  <label className="tt-field"><span>폴더 이름</span><input className="input" type="text" list={listId} autoCapitalize="none" placeholder="예: operating-systems" value={entry.course} onChange={(e) => updateEntry(index, { ...entry, course: e.target.value })} /></label>
                  {entry.slots.map((slot, slotIndex) => (
                    <div key={slotIndex} className="tt-slot">
                      <select aria-label="요일" value={slot.day} onChange={(e) => updateSlot(index, slotIndex, { ...slot, day: Number(e.target.value) })}>{DAYS.map((label, day) => <option key={day} value={day}>{label}</option>)}</select>
                      <input type="time" aria-label="시작 시간" value={slot.start} onChange={(e) => updateSlot(index, slotIndex, { ...slot, start: e.target.value })} />
                      <input type="time" aria-label="종료 시간" value={slot.end} onChange={(e) => updateSlot(index, slotIndex, { ...slot, end: e.target.value })} />
                      {entry.slots.length > 1 && <button type="button" className="tt-x" aria-label="시간 빼기" onClick={() => updateEntry(index, { ...entry, slots: entry.slots.filter((_, j) => j !== slotIndex) })}>×</button>}
                    </div>
                  ))}
                  <div className="tt-actions">
                    <button type="button" className="tt-add-slot" onClick={() => updateEntry(index, { ...entry, slots: [...entry.slots, emptySlot()] })}>＋ 시간 추가</button>
                    <button type="button" className="tt-remove" onClick={() => { setSaveError(''); setEntries((prev) => prev.filter((_, i) => i !== index)) }}>빼기</button>
                  </div>
                </div>
              ))}
              <button type="button" className="new-course" onClick={() => { setSaveError(''); setEntries((prev) => [...prev, { course: '', title: '', slots: [emptySlot()] }]) }}>＋ 과목 직접 추가</button>
            </>
          )}
        </div>
        <datalist id={listId}>{courses.map((name) => <option key={name} value={name} />)}</datalist>
        {alert && <p className="course-error" role="alert">{alert}</p>}
        <button type="button" className="cta" disabled={disabled} onClick={save}>{entries.length}과목 저장</button>
      </section>
    </div>
  )
}
