import { useSyncExternalStore } from 'react'

export type Lecture = { id: string; date: string | null; title: string | null; status: string; error: string | null }
export type CourseSummary = { name: string; lectures: Lecture[]; materials: number; exams: number }
type SummaryState = { summary: CourseSummary[]; loaded: boolean; failed: boolean }

const emptyState: SummaryState = { summary: [], loaded: false, failed: false }
let state = emptyState
let listeners: (() => void)[] = []
let timer = 0
let generation = 0

function update(next: SummaryState) {
  state = next
  listeners.forEach((listener) => listener())
}

async function load() {
  const startedIn = generation
  try {
    const res = await fetch('/api/summary')
    if (!res.ok) throw new Error()
    const summary: CourseSummary[] = await res.json()
    if (startedIn === generation) update({ summary, loaded: true, failed: false })
  } catch {
    if (startedIn === generation) update({ ...state, failed: true })
  }
}

function stop() {
  generation += 1
  window.clearInterval(timer)
}

function reload() {
  if (listeners.length === 0) return
  stop()
  load()
  timer = window.setInterval(load, 3000)
}

function subscribe(listener: () => void) {
  listeners = [...listeners, listener]
  if (listeners.length === 1) reload()
  return () => {
    listeners = listeners.filter((item) => item !== listener)
    if (listeners.length > 0) return
    stop()
    state = emptyState
  }
}

export function statusText(status: string): string {
  if (status === 'queued') return '대기 중'
  if (status === 'transcribing') return '받아 적는 중…'
  if (status === 'writing_notes') return '노트 쓰는 중…'
  return status === 'failed' ? '처리에 실패했어요' : ''
}

export function useSummary(): { summary: CourseSummary[]; loaded: boolean; failed: boolean; reload: () => void } {
  return { ...useSyncExternalStore(subscribe, () => state), reload }
}
