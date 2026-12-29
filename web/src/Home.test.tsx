import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import Home from './Home.tsx'
import Sidebar from './Sidebar.tsx'

function jsonResponse(data: object) {
  return new Response(JSON.stringify(data), { status: 200 })
}

const sampleSummary = [
  {
    name: 'database-systems',
    lectures: [
      { id: '2026-12-21-1', date: '2026-12-21', title: 'B-Tree Index', status: 'done', error: null },
      { id: '2026-12-18-1', date: '2026-12-18', title: null, status: 'transcribing', error: null },
    ],
    materials: 4,
    exams: 0,
  },
  {
    name: 'operating-systems',
    lectures: [
      { id: '2026-12-21-1', date: '2026-12-21', title: 'Virtual Memory', status: 'done', error: null },
      { id: '2026-12-18-1', date: '2026-12-18', title: null, status: 'failed', error: '실패' },
    ],
    materials: 0,
    exams: 2,
  },
]

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('hides upload button before selecting a date and lists courses', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  const onOpenCourse = vi.fn()
  render(<Home onOpenCourse={onOpenCourse} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.queryByRole('button', { name: /녹음 올리기/ })).toBeNull()
  expect(screen.getByText('날짜를 누르면 그날 녹음을 올릴 수 있어요')).toBeTruthy()
  expect(screen.getByText('2026 가을학기')).toBeTruthy()
  expect(screen.getByText('강의 2개 · PDF 4개')).toBeTruthy()
  expect(screen.getByText('강의 2개 · 시험자료 2개')).toBeTruthy()
  expect(screen.getByText('처리 중')).toBeTruthy()
  expect(screen.getByText('실패')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: /^operating-systems/ }))
  expect(onOpenCourse).toHaveBeenCalledWith('operating-systems')
})

test('shows day lectures with course names, opens only done lectures, and opens UploadSheet', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(sampleSummary)))
  vi.stubGlobal('fetch', fetchMock)
  const onOpenLecture = vi.fn()
  render(<Home onOpenCourse={() => {}} onOpenLecture={onOpenLecture} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const day21 = screen.getByRole('button', { name: '21일 database-systems 녹음 있음, operating-systems 녹음 있음' })
  expect(Array.from(day21.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot', 'dot'])

  fireEvent.click(day21)
  expect(screen.getByRole('heading', { name: '12월 21일 월요일' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /Virtual Memory.*operating-systems/ })).toBeTruthy()
  expect(screen.getByRole('button', { name: /B-Tree Index.*database-systems/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Virtual Memory/ }))
  expect(onOpenLecture).toHaveBeenCalledWith('operating-systems', '2026-12-21-1')

  fireEvent.click(screen.getByRole('button', { name: '18일 database-systems 녹음 있음, operating-systems 녹음 있음' }))
  expect(screen.getByText('database-systems · 받아 적는 중…')).toBeTruthy()
  expect(screen.getByText('operating-systems · 처리에 실패했어요')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /12월 18일 강의/ })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '12월 18일 녹음 올리기' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByText('12월 18일 어느 과목인가요?')).toBeTruthy()
})

test('shows empty day message and reloads after upload', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
    .mockResolvedValueOnce(new Response('', { status: 201 }))
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
  vi.stubGlobal('fetch', fetchMock)
  render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  fireEvent.click(screen.getByRole('button', { name: '10' }))
  expect(screen.getByText('이 날은 강의가 없어요')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '12월 10일 녹음 올리기' }))
  const file = new File(['audio'], 'lecture.m4a')
  fireEvent.change(screen.getByLabelText('operating-systems'), { target: { files: [file] } })

  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/summary')
})

test('shows error message when loading summary fails and polls every 3 seconds', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
  vi.stubGlobal('fetch', fetchMock)
  const { unmount } = render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByRole('alert').textContent).toBe('목록을 불러오지 못했어요')

  await act(() => vi.advanceTimersByTimeAsync(3000))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText('operating-systems')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(2)

  unmount()
  await act(() => vi.advanceTimersByTimeAsync(9000))
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('formats spring term and previous-year fall term for January and February', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))

  vi.setSystemTime(new Date(2026, 2, 15, 12, 0))
  const first = render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('2026 봄학기')).toBeTruthy()
  first.unmount()

  vi.setSystemTime(new Date(2026, 1, 10, 12, 0))
  render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('2025 가을학기')).toBeTruthy()
})

test('derives term label from active term start and falls back when term is missing or ended', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))

  vi.setSystemTime(new Date(2026, 7, 26, 12, 0))
  const fall = render(<Home term={{ start: '2026-08-25', end: '2026-12-11' }} onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('2026 가을학기')).toBeTruthy()
  fall.unmount()

  vi.setSystemTime(new Date(2027, 2, 10, 12, 0))
  const spring = render(<Home term={{ start: '2027-03-02', end: '2027-06-18' }} onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('2027 봄학기')).toBeTruthy()
  spring.unmount()

  vi.setSystemTime(new Date(2026, 7, 26, 12, 0))
  const noTerm = render(<Home term={null} onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('2026 봄학기')).toBeTruthy()
  noTerm.unmount()

  vi.setSystemTime(new Date(2027, 2, 5, 12, 0))
  render(<Home term={{ start: '2026-08-25', end: '2026-12-11' }} onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('2027 봄학기')).toBeTruthy()
})

test('places timetable button outside courses section and calls onOpenTimetable with courses', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  const onOpenTimetable = vi.fn()
  render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} onOpenTimetable={onOpenTimetable} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const button = screen.getByRole('button', { name: '시간표' })
  expect(button.closest('.courses')).toBeNull()

  fireEvent.click(button)
  expect(onOpenTimetable).toHaveBeenCalledWith(['database-systems', 'operating-systems'])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('shows Korean course titles in course list, day lectures, and upload sheet while using folder names for actions', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const entries = [
    { course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
  ]
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
    .mockResolvedValueOnce(new Response('', { status: 201 }))
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
  vi.stubGlobal('fetch', fetchMock)
  const onOpenCourse = vi.fn()
  const onOpenLecture = vi.fn()
  render(<Home entries={entries} onOpenCourse={onOpenCourse} onOpenLecture={onOpenLecture} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const courseBtn = screen.getByRole('button', { name: /^운영체제/ })
  expect(courseBtn.querySelector('.sq')?.textContent).toBe('운')
  fireEvent.click(courseBtn)
  expect(onOpenCourse).toHaveBeenCalledWith('operating-systems')

  fireEvent.click(screen.getByRole('button', { name: '21일 database-systems 녹음 있음, 운영체제 녹음 있음' }))
  const lectureBtn = screen.getByRole('button', { name: /Virtual Memory.*운영체제/ })
  expect(lectureBtn.querySelector('.sq')?.textContent).toBe('운')
  fireEvent.click(lectureBtn)
  expect(onOpenLecture).toHaveBeenCalledWith('operating-systems', '2026-12-21-1')

  fireEvent.click(screen.getByRole('button', { name: '12월 21일 녹음 올리기' }))
  const file = new File(['audio'], 'lecture.m4a')
  const uploadInput = screen.getByLabelText('운영체제')
  expect(uploadInput.closest('li')?.querySelector('.sq')?.textContent).toBe('운')
  fireEvent.change(uploadInput, { target: { files: [file] } })

  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(fetchMock.mock.calls[1][0]).toBe('/api/courses/operating-systems/lectures')
})

test('shows unrecorded scheduled classes without duplicating recorded courses', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const entries = [
    { course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
    { course: 'algorithms', title: '알고리즘', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  render(<Home entries={entries} onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const day14 = screen.getByRole('button', { name: '14' })
  expect(day14.querySelectorAll('.dot')).toHaveLength(0)
  fireEvent.click(day14)
  expect(screen.queryByText('이 날은 강의가 없어요')).toBeNull()
  expect(screen.getByText('09:00–10:15 · 녹음 없음')).toBeTruthy()
  expect(screen.getByText('13:00–14:15 · 녹음 없음')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /녹음 없음/ })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '21일 database-systems 녹음 있음, 운영체제 녹음 있음' }))
  expect(screen.getByRole('button', { name: /Virtual Memory.*운영체제/ })).toBeTruthy()
  expect(screen.queryByText('09:00–10:15 · 녹음 없음')).toBeNull()
  expect(screen.getByText('13:00–14:15 · 녹음 없음')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '12월 21일 녹음 올리기' }))
  const sheetRows = screen.getByRole('dialog').querySelectorAll('li')
  expect(sheetRows[0].textContent).toContain('운영체제')
  expect(sheetRows[0].textContent).toContain('추천')
  expect(sheetRows[1].textContent).toContain('database-systems')
  expect(sheetRows[1].textContent).toContain('이날 수업 아님')
})

test('uses matching course color classes across sidebar, home icons, planned classes, upload sheet, and calendar dots', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const entries = [
    { course: 'algorithms', title: '알고리즘', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
    { course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
  ]
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  render(
    <>
      <Sidebar course="operating-systems" entries={entries} onHome={() => {}} onOpenCourse={() => {}} onDeleted={() => {}} />
      <Home entries={entries} onOpenCourse={() => {}} onOpenLecture={() => {}} />
    </>,
  )

  await act(() => vi.advanceTimersByTimeAsync(0))
  const sidebar = within(screen.getByRole('navigation', { name: '과목' }))
  const home = within(document.querySelector('.home') as HTMLElement)

  const sideOsClass = sidebar.getByRole('button', { name: /운영체제/ }).querySelector('.sq')?.className
  const homeOsClass = home.getByRole('button', { name: /^운영체제/ }).querySelector('.sq')?.className
  expect(sideOsClass).toBe('sq k1')
  expect(homeOsClass).toBe(sideOsClass)

  const sideDbClass = sidebar.getByRole('button', { name: /database-systems/ }).querySelector('.sq')?.className
  const homeDbClass = home.getByRole('button', { name: /^database-systems/ }).querySelector('.sq')?.className
  expect(sideDbClass).toBe('sq')
  expect(homeDbClass).toBe(sideDbClass)

  const day21 = home.getByRole('button', { name: '21일 database-systems 녹음 있음, 운영체제 녹음 있음' })
  expect(day21.querySelectorAll('.dot.k1')).toHaveLength(1)
  expect(Array.from(day21.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot', 'dot k1'])

  fireEvent.click(day21)
  expect(home.getByRole('button', { name: /Virtual Memory.*운영체제/ }).querySelector('.sq')?.className).toBe('sq k1')
  expect(home.getByRole('button', { name: /B-Tree Index.*database-systems/ }).querySelector('.sq')?.className).toBe('sq')
  expect(home.getByText('13:00–14:15 · 녹음 없음').closest('.row')?.querySelector('.sq')?.className).toBe('sq k0')

  fireEvent.click(home.getByRole('button', { name: '12월 21일 녹음 올리기' }))
  const sheet = within(screen.getByRole('dialog'))
  expect(sheet.getByLabelText('운영체제').closest('li')?.querySelector('.sq')?.className).toBe('sq k1')
  expect(sheet.getByLabelText('database-systems').closest('li')?.querySelector('.sq')?.className).toBe('sq')
})

test('hides empty dots, planned classes, and upload recommendations outside term while keeping recorded dots', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  const entries = [
    { course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
    { course: 'algorithms', title: '알고리즘', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
  ]
  const term = { start: '2026-09-01', end: '2026-12-19' }
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  render(<Home entries={entries} term={term} onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const day14 = screen.getByRole('button', { name: '14일 운영체제 수업만, 알고리즘 수업만' })
  expect(Array.from(day14.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot k0 plan', 'dot k1 plan'])
  fireEvent.click(day14)
  expect(screen.getByText('09:00–10:15 · 녹음 없음')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '12월 14일 녹음 올리기' }))
  expect(screen.getByText('추천')).toBeTruthy()
  expect(screen.getByText('이날 수업 아님')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '닫기' }))

  const day21 = screen.getByRole('button', { name: '21일 database-systems 녹음 있음, 운영체제 녹음 있음' })
  expect(Array.from(day21.querySelectorAll('.dot')).map((dot) => dot.className)).toEqual(['dot', 'dot k0'])
  fireEvent.click(day21)
  expect(screen.queryByText('13:00–14:15 · 녹음 없음')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '12월 21일 녹음 올리기' }))
  expect(screen.queryByText('추천')).toBeNull()
  expect(screen.queryByText('이날 수업 아님')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '닫기' }))

  const day28 = screen.getByRole('button', { name: '28' })
  expect(day28.querySelectorAll('.dot')).toHaveLength(0)
  fireEvent.click(day28)
  expect(screen.getByText('이 날은 강의가 없어요')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '12월 28일 녹음 올리기' }))
  expect(screen.queryByText('추천')).toBeNull()
  expect(screen.queryByText('이날 수업 아님')).toBeNull()
})

test('hides course delete icon when there are no courses', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse([]))))
  render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByText('아직 과목이 없어요')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '과목 삭제' })).toBeNull()
})

test('toggles delete mode in Home, hides tags and chevrons, and deletes a course or all courses', async () => {
  localStorage.setItem('calendar-view', 'month')
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  let list = sampleSummary.slice()
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url === '/api/courses' && init?.method === 'DELETE') {
      list = []
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    if (init?.method === 'DELETE') {
      list = list.filter((item) => `/api/courses/${encodeURIComponent(item.name)}` !== url)
      return Promise.resolve(new Response(null, { status: 204 }))
    }
    return Promise.resolve(jsonResponse(list))
  })
  vi.stubGlobal('fetch', fetchMock)
  const entries = [{ course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }]
  const onDeleted = vi.fn()
  render(<Home entries={entries} onOpenCourse={() => {}} onOpenLecture={() => {}} onDeleted={onDeleted} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const coursesCard = document.querySelector('.courses') as HTMLElement
  expect(screen.queryByRole('button', { name: '운영체제 삭제' })).toBeNull()
  expect(screen.queryByRole('button', { name: '과목 전체 삭제' })).toBeNull()
  expect(coursesCard.querySelectorAll('.tag').length).toBe(2)
  expect(coursesCard.querySelectorAll('.chev').length).toBe(2)

  fireEvent.click(screen.getByRole('button', { name: '과목 삭제' }))
  expect(screen.getByRole('button', { name: '완료' }).getAttribute('aria-pressed')).toBe('true')
  expect(coursesCard.querySelectorAll('.tag').length).toBe(0)
  expect(coursesCard.querySelectorAll('.chev').length).toBe(0)
  const osDel = screen.getByRole('button', { name: '운영체제 삭제' })
  expect(osDel.closest('button.row')).toBeNull()
  expect(screen.getByRole('button', { name: 'database-systems 삭제' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '과목 전체 삭제' }).closest('.card.del-all')).toBeTruthy()

  fireEvent.click(osDel)
  await act(() => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    return vi.advanceTimersByTimeAsync(0)
  })
  expect(fetchMock).toHaveBeenCalledWith('/api/courses/operating-systems', { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('운영체제')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '과목 전체 삭제' }))
  expect(fetchMock.mock.calls.filter(([url, init]) => url === '/api/courses' && init?.method === 'DELETE')).toHaveLength(0)
  expect(screen.getByText('과목 1개를 삭제할까요?')).toBeTruthy()

  await act(() => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
    return vi.advanceTimersByTimeAsync(0)
  })
  expect(fetchMock).toHaveBeenCalledWith('/api/courses', { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(2)
  expect(screen.getByText('아직 과목이 없어요')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '과목 삭제' })).toBeNull()
})

test('defaults to week view, switches to month calendar, and switches back to week', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  const monthBtn = screen.getByRole('button', { name: '달' })
  const weekBtn = screen.getByRole('button', { name: '주' })
  expect(weekBtn.getAttribute('aria-pressed')).toBe('true')
  expect(monthBtn.getAttribute('aria-pressed')).toBe('false')
  expect(document.querySelector('.week')).toBeTruthy()
  expect(document.querySelector('.calendar')).toBeNull()
  expect(screen.queryByText('날짜를 누르면 그날 녹음을 올릴 수 있어요')).toBeNull()
  expect(document.querySelector('.view-body')?.classList.contains('switched')).toBe(false)
  expect(screen.getByRole('heading', { name: '내 과목' })).toBeTruthy()

  fireEvent.click(monthBtn)
  expect(monthBtn.getAttribute('aria-pressed')).toBe('true')
  expect(weekBtn.getAttribute('aria-pressed')).toBe('false')
  expect(document.querySelector('.calendar')).toBeTruthy()
  expect(document.querySelector('.week')).toBeNull()
  expect(screen.getByText('날짜를 누르면 그날 녹음을 올릴 수 있어요')).toBeTruthy()
  expect(document.querySelector('.view-body')?.classList.contains('switched')).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: '10' }))
  expect(screen.getByRole('button', { name: '12월 10일 녹음 올리기' })).toBeTruthy()

  fireEvent.click(weekBtn)
  expect(weekBtn.getAttribute('aria-pressed')).toBe('true')
  expect(monthBtn.getAttribute('aria-pressed')).toBe('false')
  expect(document.querySelector('.week')).toBeTruthy()
  expect(document.querySelector('.calendar')).toBeNull()
  expect(screen.queryByRole('button', { name: '12월 10일 녹음 올리기' })).toBeNull()
  expect(screen.getByRole('heading', { name: '내 과목' })).toBeTruthy()
})

test('persists the chosen view in localStorage across remounts', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 28, 12, 0))
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse(sampleSummary))))
  const first = render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  fireEvent.click(screen.getByRole('button', { name: '달' }))
  expect(localStorage.getItem('calendar-view')).toBe('month')
  first.unmount()

  const second = render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByRole('button', { name: '달' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: '주' }).getAttribute('aria-pressed')).toBe('false')
  expect(document.querySelector('.calendar')).toBeTruthy()
  expect(document.querySelector('.week')).toBeNull()
  expect(document.querySelector('.view-body')?.classList.contains('switched')).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: '주' }))
  expect(localStorage.getItem('calendar-view')).toBe('week')
  second.unmount()

  render(<Home onOpenCourse={() => {}} onOpenLecture={() => {}} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.getByRole('button', { name: '주' }).getAttribute('aria-pressed')).toBe('true')
  expect(document.querySelector('.week')).toBeTruthy()
  expect(document.querySelector('.calendar')).toBeNull()
})

test('opens UploadSheet from week view with the clicked course recommended and reloads after upload', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 29, 12, 0))
  const entries = [
    { course: 'database-systems', title: '데이터베이스', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
    { course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
  ]
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
    .mockResolvedValueOnce(new Response('', { status: 201 }))
    .mockResolvedValueOnce(jsonResponse(sampleSummary))
  vi.stubGlobal('fetch', fetchMock)
  render(<Home entries={entries} onOpenCourse={() => {}} onOpenLecture={() => {}} />)

  await act(() => vi.advanceTimersByTimeAsync(0))
  fireEvent.click(screen.getByRole('button', { name: '운영체제 녹음 올리기' }))

  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(screen.getByText('12월 28일 어느 과목인가요?')).toBeTruthy()
  const sheetRows = screen.getByRole('dialog').querySelectorAll('li')
  expect(sheetRows[0].textContent).toContain('운영체제')
  expect(sheetRows[0].textContent).toContain('추천')
  expect(sheetRows[1].textContent).toContain('데이터베이스')
  expect(sheetRows[1].textContent).toContain('이날 수업 아님')

  const file = new File(['audio'], 'lecture.m4a')
  fireEvent.change(screen.getByLabelText('운영체제'), { target: { files: [file] } })

  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(3)
  expect(fetchMock.mock.calls[1][0]).toBe('/api/courses/operating-systems/lectures')
  expect((fetchMock.mock.calls[1][1].body as FormData).get('lecture_date')).toBe('2026-12-28')
  expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/summary')
})
