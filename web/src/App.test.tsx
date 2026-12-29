import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App.tsx'

const lecture = { id: '2026-12-21-1', date: '2026-12-21', title: '운영체제 개요', status: 'done', error: null }
const courseUrl = `/api/courses/${encodeURIComponent('영어 회화')}`
const noteUrl = `${courseUrl}/lectures/2026-12-21-1/note`
const examUrl = `${courseUrl}/exams/exam-2026-12-28`
const examMarkdown = [
  '## 핵심 개념 요약\n\n핵심 개념 설명.',
  '## 용어 정리표\n\n| 용어 | 영어 원문 | 설명 |\n| --- | --- | --- |\n| 페이지 | page | 블록 |',
  '## 예상 문제와 답\n\n### 문제 1\n이유는?\n\n**모범 답안**: 캐시',
].join('\n\n')

const responses = new Map<string, object>([
  [
    '/api/summary',
    [
      { name: 'ml', lectures: [], materials: 0, exams: 0 },
      { name: '영어 회화', lectures: [lecture], materials: 0, exams: 1 },
    ],
  ],
  [`${courseUrl}/lectures`, [lecture]],
  [`${courseUrl}/exams`, [{ name: 'exam-2026-12-28', status: 'done', error: null }]],
  [noteUrl, { title: '운영체제 개요', markdown: '# 운영체제 개요\n\n프로세스는 실행 중인 프로그램이다.' }],
  [examUrl, { name: 'exam-2026-12-28', markdown: examMarkdown }],
])

const fetchMock = vi.fn((url: string) => {
  const data = responses.get(url)
  return Promise.resolve(new Response(JSON.stringify(data ?? {}), { status: data ? 200 : 404 }))
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  fetchMock.mockClear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('opens note from home through course and goes back step by step', async () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'lecture-ai' })).toBeTruthy()

  fireEvent.click(await screen.findByRole('button', { name: /^영어 회화/ }))
  expect(await screen.findByRole('heading', { name: '영어 회화' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '내 과목' })).toBeNull()

  fireEvent.click(await screen.findByRole('button', { name: /운영체제 개요/ }))
  expect(await screen.findByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith(noteUrl)
  expect(screen.queryByRole('heading', { name: '영어 회화' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(await screen.findByRole('heading', { name: '영어 회화' })).toBeTruthy()
  expect(await screen.findByRole('button', { name: /운영체제 개요/ })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '과목' }))
  expect(await screen.findByRole('heading', { name: '내 과목' })).toBeTruthy()
})

test('opens exam in ExamView, returns to exam tab, and reopens course at lecture tab', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^영어 회화/ }))
  fireEvent.click(await screen.findByRole('button', { name: '시험 1' }))
  fireEvent.click(await screen.findByRole('button', { name: '12월 28일 시험자료' }))

  fireEvent.click(await screen.findByRole('button', { name: '문제 1' }))
  expect(screen.getByRole('button', { name: '답 보기' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith(examUrl)

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(await screen.findByRole('button', { name: '12월 28일 시험자료' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /운영체제 개요/ })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '과목' }))
  fireEvent.click(await screen.findByRole('button', { name: /^영어 회화/ }))
  expect(await screen.findByRole('button', { name: /운영체제 개요/ })).toBeTruthy()
})

test('opens lecture from home and goes back to its course', async () => {
  localStorage.setItem('calendar-view', 'month')
  render(<App />)
  await screen.findByRole('button', { name: /^영어 회화/ })
  fireEvent.click(screen.getByRole('button', { name: '21일 영어 회화 녹음 있음' }))
  fireEvent.click(screen.getByRole('button', { name: /운영체제 개요/ }))
  expect(await screen.findByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith(noteUrl)

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(await screen.findByRole('heading', { name: '영어 회화' })).toBeTruthy()
  expect(await screen.findByRole('button', { name: /운영체제 개요/ })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '내 과목' })).toBeNull()
})

function renderWide() {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }))
  render(<App />)
  return within(screen.getByRole('navigation', { name: '과목' }))
}

test('wide first screen shows sidebar and calendar without the list pane', async () => {
  localStorage.setItem('calendar-view', 'month')
  const sidebar = renderWide()
  expect(await sidebar.findByRole('button', { name: /영어 회화/ })).toBeTruthy()
  expect(sidebar.getByRole('button', { name: '달력 홈' })).toBeTruthy()
  expect(await screen.findByRole('button', { name: '21일 영어 회화 녹음 있음' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '강의 1' })).toBeNull()
  expect(document.querySelector('.list')).toBeNull()
})

test('wide screen keeps the lecture list while a note is open and returns home', async () => {
  localStorage.setItem('calendar-view', 'month')
  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  fireEvent.click(await screen.findByRole('button', { name: '운영체제 개요' }))
  expect(await screen.findByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(screen.getByRole('button', { name: '운영체제 개요' })).toBeTruthy()

  fireEvent.click(sidebar.getByRole('button', { name: '달력 홈' }))
  expect(await screen.findByRole('button', { name: '21일 영어 회화 녹음 있음' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '운영체제 개요' })).toBeNull()
})

test('wide screen closes the note when another course is picked', async () => {
  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  fireEvent.click(await screen.findByRole('button', { name: '운영체제 개요' }))
  await screen.findByText('프로세스는 실행 중인 프로그램이다.')

  fireEvent.click(sidebar.getByRole('button', { name: /ml/ }))
  expect(await screen.findByRole('heading', { name: 'ml' })).toBeTruthy()
  expect(screen.getByText('강의나 시험자료를 고르세요')).toBeTruthy()
  expect(screen.queryByText('프로세스는 실행 중인 프로그램이다.')).toBeNull()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/courses/ml/lectures'))
  expect(fetchMock).not.toHaveBeenCalledWith('/api/courses/ml/lectures/2026-12-21-1/note')
})

test('wide screen opens the course created in the sidebar', async () => {
  vi.stubGlobal('fetch', (url: string) =>
    url === '/api/courses' ? Promise.resolve(new Response('', { status: 201 })) : fetchMock(url),
  )
  const sidebar = renderWide()
  fireEvent.click(sidebar.getByRole('button', { name: '+ 새 과목 추가하기' }))
  fireEvent.change(sidebar.getByLabelText('새 과목'), { target: { value: 'ml-2' } })
  fireEvent.click(sidebar.getByRole('button', { name: '만들기' }))
  expect(await screen.findByRole('heading', { name: 'ml-2' })).toBeTruthy()
  expect(screen.getByText('강의나 시험자료를 고르세요')).toBeTruthy()
})

test('wide screen marks the open lecture or exam row with aria-current', async () => {
  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))

  const lectureButton = await screen.findByRole('button', { name: '운영체제 개요' })
  expect(lectureButton.hasAttribute('aria-current')).toBe(false)

  fireEvent.click(lectureButton)
  expect(await screen.findByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(lectureButton.getAttribute('aria-current')).toBe('true')

  fireEvent.click(screen.getByRole('button', { name: '시험 1' }))
  const examButton = await screen.findByRole('button', { name: '12월 28일 시험자료' })
  expect(examButton.hasAttribute('aria-current')).toBe(false)

  fireEvent.click(examButton)
  expect(await screen.findByRole('button', { name: '문제 1' })).toBeTruthy()
  expect(examButton.getAttribute('aria-current')).toBe('true')
})

test('wide focus button toggles hide-side and hide-list on main and swaps label', () => {
  renderWide()
  const main = screen.getByRole('main')
  const focusBtn = screen.getByRole('button', { name: '큰 화면' })
  expect(main.classList.contains('hide-side')).toBe(false)
  expect(main.classList.contains('hide-list')).toBe(false)

  fireEvent.click(focusBtn)
  expect(main.classList.contains('hide-side')).toBe(true)
  expect(main.classList.contains('hide-list')).toBe(true)
  const expandBtn = screen.getByRole('button', { name: '패널 펼치기' })
  expect(expandBtn.getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(expandBtn)
  expect(main.classList.contains('hide-side')).toBe(false)
  expect(main.classList.contains('hide-list')).toBe(false)
  expect(screen.getByRole('button', { name: '큰 화면' }).getAttribute('aria-pressed')).toBe('false')
})

test('wide side and list toggle buttons update only their own class and aria-pressed', async () => {
  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  const main = screen.getByRole('main')
  const sideBtn = screen.getByRole('button', { name: '과목 사이드바' })
  const listBtn = screen.getByRole('button', { name: '강의 목록' })

  expect(sideBtn.getAttribute('aria-pressed')).toBe('true')
  expect(listBtn.getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(sideBtn)
  expect(main.classList.contains('hide-side')).toBe(true)
  expect(main.classList.contains('hide-list')).toBe(false)
  expect(sideBtn.getAttribute('aria-pressed')).toBe('false')
  expect(listBtn.getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(listBtn)
  expect(main.classList.contains('hide-side')).toBe(true)
  expect(main.classList.contains('hide-list')).toBe(true)
  expect(listBtn.getAttribute('aria-pressed')).toBe('false')
  expect(screen.getByRole('button', { name: '패널 펼치기' })).toBeTruthy()

  fireEvent.click(sideBtn)
  expect(main.classList.contains('hide-side')).toBe(false)
  expect(main.classList.contains('hide-list')).toBe(true)
  expect(sideBtn.getAttribute('aria-pressed')).toBe('true')
  expect(listBtn.getAttribute('aria-pressed')).toBe('false')
})

test('picking a course in the sidebar shows the list again when list is hidden', async () => {
  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  const main = screen.getByRole('main')
  const listBtn = screen.getByRole('button', { name: '강의 목록' })

  fireEvent.click(listBtn)
  expect(main.classList.contains('hide-list')).toBe(true)
  expect(listBtn.getAttribute('aria-pressed')).toBe('false')

  fireEvent.click(sidebar.getByRole('button', { name: /ml/ }))
  expect(await screen.findByRole('heading', { name: 'ml' })).toBeTruthy()
  expect(main.classList.contains('hide-list')).toBe(false)
  expect(listBtn.getAttribute('aria-pressed')).toBe('true')
})

test('wide toolbar shows current location across home, lecture, and exam', async () => {
  const sidebar = renderWide()
  const crumb = () => document.querySelector('.crumb')?.textContent
  expect(crumb()).toBe('달력 홈')
  expect((screen.getByRole('button', { name: '강의 목록' }) as HTMLButtonElement).disabled).toBe(true)

  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  expect(crumb()).toBe('영어 회화')

  fireEvent.click(await screen.findByRole('button', { name: '운영체제 개요' }))
  expect(await screen.findByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(crumb()).toContain('영어 회화')
  expect(crumb()).toContain('강의노트')

  fireEvent.click(screen.getByRole('button', { name: '시험 1' }))
  fireEvent.click(await screen.findByRole('button', { name: '12월 28일 시험자료' }))
  expect(await screen.findByRole('button', { name: '문제 1' })).toBeTruthy()
  expect(crumb()).toContain('영어 회화')
  expect(crumb()).toContain('12월 28일 시험자료')
})

test('narrow screen omits the toolbar', async () => {
  render(<App />)
  await screen.findByRole('button', { name: /^영어 회화/ })
  expect(document.querySelector('.main-bar')).toBeNull()
  expect(screen.queryByRole('button', { name: '과목 사이드바' })).toBeNull()
  expect(screen.queryByRole('button', { name: '강의 목록' })).toBeNull()
  expect(screen.queryByRole('button', { name: '큰 화면' })).toBeNull()
})

test('sidebar, course heading, and toolbar crumb show the same Korean title', async () => {
  const timetable = {
    courses: [{ course: 'ml', title: '기계학습', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const customFetch = vi.fn((url: string) => {
    if (url === '/api/timetable') return Promise.resolve(new Response(JSON.stringify(timetable), { status: 200 }))
    if (url === '/api/courses/ml/lectures') return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }))
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  const sidebar = renderWide()
  const sideBtn = await sidebar.findByRole('button', { name: /기계학습/ })
  expect(sideBtn.querySelector('.sq')?.textContent).toBe('기')

  fireEvent.click(sideBtn)
  expect(await screen.findByRole('heading', { name: '기계학습' })).toBeTruthy()
  expect(document.querySelector('.crumb')?.textContent).toBe('기계학습')
  await waitFor(() => expect(customFetch).toHaveBeenCalledWith('/api/courses/ml/lectures'))
})

test('home course list and upload sheet show Korean title and upload to folder name URL', async () => {
  localStorage.setItem('calendar-view', 'month')
  const timetable = {
    courses: [{ course: 'ml', title: '기계학습', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const customFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/timetable') return Promise.resolve(new Response(JSON.stringify(timetable), { status: 200 }))
    if (url === '/api/courses/ml/lectures' && init?.method === 'POST') {
      return Promise.resolve(new Response('', { status: 201 }))
    }
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  render(<App />)
  const courseBtn = await screen.findByRole('button', { name: /기계학습/ })
  expect(courseBtn.querySelector('.sq')?.textContent).toBe('기')

  fireEvent.click(screen.getByRole('button', { name: '21일 영어 회화 녹음 있음' }))
  fireEvent.click(screen.getByRole('button', { name: '12월 21일 녹음 올리기' }))
  const input = screen.getByLabelText('기계학습')
  expect(input.closest('li')?.querySelector('.sq')?.textContent).toBe('기')

  const file = new File(['audio'], 'lecture.m4a')
  fireEvent.change(input, { target: { files: [file] } })

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(customFetch).toHaveBeenCalledWith('/api/courses/ml/lectures', expect.objectContaining({ method: 'POST' }))
})

test('saving timetable from home updates displayed course names without reload', async () => {
  localStorage.setItem('calendar-view', 'month')
  let timetable = {
    courses: [{ course: 'ml', title: '기계학습', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const customFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/timetable' && init?.method === 'PUT') {
      timetable = JSON.parse(String(init.body))
      return Promise.resolve(new Response(JSON.stringify(timetable), { status: 200 }))
    }
    if (url === '/api/timetable') return Promise.resolve(new Response(JSON.stringify(timetable), { status: 200 }))
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  const sidebar = renderWide()
  expect(await sidebar.findByRole('button', { name: /기계학습/ })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /기계학습/ }).length).toBe(2)

  fireEvent.click(screen.getByRole('button', { name: '시간표' }))
  const titleInput = await screen.findByDisplayValue('기계학습')
  fireEvent.change(titleInput, { target: { value: '머신러닝' } })
  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await sidebar.findByRole('button', { name: /머신러닝/ })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /머신러닝/ }).length).toBe(2)
  expect(sidebar.getByRole('button', { name: /머신러닝/ }).querySelector('.sq')?.textContent).toBe('머')
})

test('falls back to folder names when loading timetable fails', async () => {
  const customFetch = vi.fn((url: string) => {
    if (url === '/api/timetable') return Promise.reject(new Error('network'))
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  const sidebar = renderWide()
  const sideBtn = await sidebar.findByRole('button', { name: /ml/ })
  expect(sideBtn.querySelector('.sq')?.textContent).toBe('M')

  fireEvent.click(sideBtn)
  expect(await screen.findByRole('heading', { name: 'ml' })).toBeTruthy()
  expect(document.querySelector('.crumb')?.textContent).toBe('ml')
})

test('timetable button sits outside courses section and opens TimetableEditor with course options', async () => {
  const customFetch = vi.fn((url: string) => {
    if (url === '/api/timetable') return Promise.resolve(new Response(JSON.stringify({ courses: [] }), { status: 200 }))
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  renderWide()
  await waitFor(() => expect(screen.getAllByRole('button', { name: /^영어 회화/ })).toHaveLength(2))
  const button = screen.getByRole('button', { name: '시간표' })
  expect(button.closest('.courses')).toBeNull()

  fireEvent.click(button)
  expect(screen.getByRole('dialog')).toBeTruthy()
  await screen.findByRole('button', { name: '＋ 과목 직접 추가' })
  const options = Array.from(document.querySelectorAll('datalist option')).map((opt) => opt.getAttribute('value'))
  expect(options).toEqual(['ml', '영어 회화'])
})

test('keeps TimetableEditor inputs when switching between narrow and wide layouts', async () => {
  let matches = false
  const listeners: (() => void)[] = []
  vi.stubGlobal('matchMedia', () => ({
    get matches() { return matches },
    addEventListener: (_: string, fn: () => void) => { listeners.push(fn) },
    removeEventListener: (_: string, fn: () => void) => {
      const idx = listeners.indexOf(fn)
      if (idx >= 0) listeners.splice(idx, 1)
    },
  }))
  const customFetch = vi.fn((url: string) => {
    if (url === '/api/timetable') return Promise.resolve(new Response(JSON.stringify({ courses: [] }), { status: 200 }))
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  render(<App />)
  expect(screen.getByRole('heading', { name: 'lecture-ai' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '시간표' }))
  fireEvent.click(await screen.findByRole('button', { name: '＋ 과목 직접 추가' }))
  fireEvent.change(screen.getByLabelText('과목 이름'), { target: { value: '운영체제' } })
  fireEvent.change(screen.getByLabelText('폴더 이름'), { target: { value: 'operating-systems' } })

  act(() => {
    matches = true
    listeners.slice().forEach((fn) => fn())
  })
  expect(screen.getByRole('navigation', { name: '과목' })).toBeTruthy()
  expect((screen.getByLabelText('과목 이름') as HTMLInputElement).value).toBe('운영체제')
  expect((screen.getByLabelText('폴더 이름') as HTMLInputElement).value).toBe('operating-systems')

  act(() => {
    matches = false
    listeners.slice().forEach((fn) => fn())
  })
  expect(screen.queryByRole('navigation', { name: '과목' })).toBeNull()
  expect((screen.getByLabelText('과목 이름') as HTMLInputElement).value).toBe('운영체제')
  expect((screen.getByLabelText('폴더 이름') as HTMLInputElement).value).toBe('operating-systems')
})

test('passes loaded term to home and clears both entries and term when reload fails', async () => {
  localStorage.setItem('calendar-view', 'month')
  let timetable = {
    term: { start: '2026-09-01', end: '2026-12-19' },
    courses: [{ course: 'ml', title: '기계학습', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  let failReload = false
  const customFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/timetable' && init?.method === 'PUT') {
      timetable = JSON.parse(String(init.body))
      failReload = true
      return Promise.resolve(new Response(JSON.stringify(timetable), { status: 200 }))
    }
    if (url === '/api/timetable') {
      return failReload
        ? Promise.reject(new Error('network'))
        : Promise.resolve(new Response(JSON.stringify(timetable), { status: 200 }))
    }
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  render(<App />)
  const day14 = await screen.findByRole('button', { name: '14일 기계학습 수업만' })
  expect(Array.from(day14.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot k0 plan'])

  fireEvent.click(screen.getByRole('button', { name: '21일 영어 회화 녹음 있음' }))
  fireEvent.click(screen.getByRole('button', { name: '12월 21일 녹음 올리기' }))
  expect(screen.queryByText('추천')).toBeNull()
  expect(screen.queryByText('이날 수업 아님')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '닫기' }))

  fireEvent.click(screen.getByRole('button', { name: '시간표' }))
  await screen.findByDisplayValue('기계학습')
  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await screen.findByRole('button', { name: '14' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '14' }).querySelectorAll('.dot')).toHaveLength(0)
  expect(screen.getByRole('button', { name: /ml/ })).toBeTruthy()
})

test('deleting an open course from sidebar returns home, clears open path, and reloads courses and timetable', async () => {
  let deleted = false
  let timetableCalls = 0
  const customFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === courseUrl && init?.method === 'DELETE') {
      deleted = true
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    if (url === '/api/timetable') {
      timetableCalls += 1
      const courses = deleted
        ? []
        : [{ course: '영어 회화', title: '영어 회화', slots: [{ day: 0, start: '09:00', end: '10:15' }] }]
      return Promise.resolve(new Response(JSON.stringify({ courses }), { status: 200 }))
    }
    if (url === '/api/summary') {
      const list = deleted
        ? [{ name: 'ml', lectures: [], materials: 0, exams: 0 }]
        : [
            { name: 'ml', lectures: [], materials: 0, exams: 0 },
            { name: '영어 회화', lectures: [lecture], materials: 0, exams: 1 },
          ]
      return Promise.resolve(new Response(JSON.stringify(list), { status: 200 }))
    }
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  fireEvent.click(await screen.findByRole('button', { name: '운영체제 개요' }))
  await screen.findByText('프로세스는 실행 중인 프로그램이다.')
  expect(timetableCalls).toBe(1)

  fireEvent.click(sidebar.getByRole('button', { name: '과목 삭제' }))
  fireEvent.click(sidebar.getByRole('button', { name: '영어 회화 삭제' }))
  fireEvent.click(sidebar.getByRole('button', { name: '삭제' }))

  expect(await screen.findByRole('button', { name: '시간표' })).toBeTruthy()
  expect(screen.queryByText('프로세스는 실행 중인 프로그램이다.')).toBeNull()
  expect(document.querySelector('.list')).toBeNull()
  await waitFor(() => expect(sidebar.queryByRole('button', { name: /영어 회화/ })).toBeNull())
  await waitFor(() => expect(timetableCalls).toBe(2))
  expect(customFetch).toHaveBeenCalledWith(courseUrl, { method: 'DELETE' })
})

test('deleting all courses from sidebar while a course is open returns home and reloads timetable', async () => {
  let cleared = false
  let timetableCalls = 0
  const customFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/courses' && init?.method === 'DELETE') {
      cleared = true
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    if (url === '/api/timetable') {
      timetableCalls += 1
      return Promise.resolve(new Response(JSON.stringify({ courses: [] }), { status: 200 }))
    }
    if (url === '/api/summary') {
      const list = cleared
        ? []
        : [
            { name: 'ml', lectures: [], materials: 0, exams: 0 },
            { name: '영어 회화', lectures: [lecture], materials: 0, exams: 1 },
          ]
      return Promise.resolve(new Response(JSON.stringify(list), { status: 200 }))
    }
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  const sidebar = renderWide()
  fireEvent.click(await sidebar.findByRole('button', { name: /영어 회화/ }))
  await screen.findByRole('heading', { name: '영어 회화' })
  expect(timetableCalls).toBe(1)

  fireEvent.click(sidebar.getByRole('button', { name: '과목 삭제' }))
  fireEvent.click(sidebar.getByRole('button', { name: '과목 전체 삭제' }))
  expect(customFetch).not.toHaveBeenCalledWith('/api/courses', { method: 'DELETE' })
  fireEvent.click(sidebar.getByRole('button', { name: '삭제' }))

  expect(await screen.findByRole('button', { name: '시간표' })).toBeTruthy()
  expect(document.querySelector('.list')).toBeNull()
  await waitFor(() => expect(sidebar.getByText('내 과목 · 0')).toBeTruthy())
  await waitFor(() => expect(timetableCalls).toBe(2))
  expect(customFetch).toHaveBeenCalledWith('/api/courses', { method: 'DELETE' })
})

test('deleting all courses from Home on narrow screen reloads courses and timetable', async () => {
  let cleared = false
  let timetableCalls = 0
  const customFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/courses' && init?.method === 'DELETE') {
      cleared = true
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    if (url === '/api/timetable') {
      timetableCalls += 1
      return Promise.resolve(new Response(JSON.stringify({ courses: [] }), { status: 200 }))
    }
    if (url === '/api/summary') {
      const list = cleared ? [] : [{ name: 'ml', lectures: [], materials: 0, exams: 0 }]
      return Promise.resolve(new Response(JSON.stringify(list), { status: 200 }))
    }
    return fetchMock(url)
  })
  vi.stubGlobal('fetch', customFetch)

  render(<App />)
  await screen.findByRole('button', { name: /^ml/ })
  expect(timetableCalls).toBe(1)

  fireEvent.click(screen.getByRole('button', { name: '과목 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '과목 전체 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))

  expect(await screen.findByText('아직 과목이 없어요')).toBeTruthy()
  await waitFor(() => expect(timetableCalls).toBe(2))
  expect(customFetch).toHaveBeenCalledWith('/api/courses', { method: 'DELETE' })
})
