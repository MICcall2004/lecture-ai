import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import UploadSheet from './UploadSheet.tsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function submitNewCourse(name: string) {
  fireEvent.click(screen.getByRole('button', { name: '+ 새 과목 추가하기' }))
  fireEvent.change(screen.getByLabelText('새 과목'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: '만들기' }))
}

test('uploads the picked file to the course with lecture_date', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
  const onUploaded = vi.fn()
  render(
    <UploadSheet date="2026-12-05" courses={['ml', 'os']} onClose={() => {}} onUploaded={onUploaded} />,
  )
  expect(screen.getByText('12월 5일 어느 과목인가요?')).toBeTruthy()

  const file = new File(['audio'], 'lecture.m4a')
  fireEvent.change(screen.getByLabelText('os'), { target: { files: [file] } })

  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/courses/os/lectures')
  expect(init.method).toBe('POST')
  expect(init.body.get('file')).toBe(file)
  expect(init.body.get('lecture_date')).toBe('2026-12-05')
})

test('adds a created course as one row even when courses also gains it', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
  const { rerender } = render(
    <UploadSheet date="2026-12-05" courses={['ml', 'os']} onClose={() => {}} onUploaded={() => {}} />,
  )
  submitNewCourse('ml-2')

  expect(await screen.findByLabelText('ml-2')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith('/api/courses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'ml-2' }),
  })
  rerender(
    <UploadSheet
      date="2026-12-05"
      courses={['ml', 'ml-2', 'os']}
      onClose={() => {}}
      onUploaded={() => {}}
    />,
  )
  expect(screen.getAllByLabelText('ml-2')).toHaveLength(1)
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
})

test('shows a naming hint on 422 and keeps the list', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 422 })))
  render(<UploadSheet date="2026-12-05" courses={['ml']} onClose={() => {}} onUploaded={() => {}} />)
  submitNewCourse('Bad Name')

  expect((await screen.findByRole('alert')).textContent).toBe('영문 소문자, 숫자, -만 쓸 수 있어요')
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
})

test('closes when the outside is pressed but not the inside', () => {
  const onClose = vi.fn()
  render(<UploadSheet date="2026-12-05" courses={['ml']} onClose={onClose} onUploaded={() => {}} />)
  fireEvent.click(screen.getByText('12월 5일 어느 과목인가요?'))
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '닫기' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('shows timetable label and icon while uploading to folder name URL', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
  const onUploaded = vi.fn()
  const entries = [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }]
  render(
    <UploadSheet
      date="2026-12-05"
      courses={['ml', 'os']}
      entries={entries}
      onClose={() => {}}
      onUploaded={onUploaded}
    />,
  )

  const input = screen.getByLabelText('운영체제')
  expect(input.closest('li')?.querySelector('.sq')?.textContent).toBe('운')
  const file = new File(['audio'], 'lecture.m4a')
  fireEvent.change(input, { target: { files: [file] } })

  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
  expect(fetchMock.mock.calls[0][0]).toBe('/api/courses/os/lectures')
})

test('lists scheduled courses first with recommendation, deduplicates slots, skips unknown courses, and uploads to course URL', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
  const onUploaded = vi.fn()
  const entries = [
    { course: 'algo', title: '알고리즘', slots: [] },
    { course: 'db', title: '데이터베이스', slots: [{ day: 0, start: '13:00', end: '14:15' }] },
    { course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
  ]
  const classes = [
    { course: 'ghost', title: '미등록과목', start: '08:00', end: '09:00' },
    { course: 'os', title: '운영체제', start: '09:00', end: '10:15' },
    { course: 'db', title: '데이터베이스', start: '13:00', end: '14:15' },
    { course: 'os', title: '운영체제', start: '15:00', end: '16:15' },
  ]
  render(
    <UploadSheet
      date="2026-12-21"
      courses={['algo', 'db', 'ml', 'os']}
      entries={entries}
      classes={classes}
      onClose={() => {}}
      onUploaded={onUploaded}
    />,
  )

  expect(screen.queryByText('미등록과목')).toBeNull()
  const rows = screen.getAllByRole('listitem')
  expect(rows).toHaveLength(4)
  expect(rows[0].textContent).toContain('운영체제')
  expect(rows[0].textContent).toContain('09:00–10:15')
  expect(rows[0].textContent).toContain('추천')
  expect(rows[0].querySelector('.sq')?.className).toBe('sq k2')
  expect(rows[1].textContent).toContain('데이터베이스')
  expect(rows[1].textContent).toContain('13:00–14:15')
  expect(rows[1].textContent).not.toContain('추천')
  expect(rows[1].querySelector('.sq')?.className).toBe('sq k1')
  expect(rows[2].textContent).toContain('알고리즘')
  expect(rows[2].textContent).toContain('이날 수업 아님')
  expect(rows[2].className).toBe('other')
  expect(rows[2].querySelector('.sq')?.className).toBe('sq k0')
  expect(rows[3].textContent).toContain('ml')
  expect(rows[3].textContent).toContain('이날 수업 아님')
  expect(rows[3].className).toBe('other')
  expect(rows[3].querySelector('.sq')?.className).toBe('sq')
  expect(screen.getAllByText('추천')).toHaveLength(1)

  const file = new File(['audio'], 'lecture.m4a')
  fireEvent.change(screen.getByLabelText('운영체제'), { target: { files: [file] } })

  await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1))
  expect(fetchMock.mock.calls[0][0]).toBe('/api/courses/os/lectures')
})

test('keeps existing order and shows no extra labels when classes is empty', () => {
  render(
    <UploadSheet
      date="2026-12-22"
      courses={['os', 'ml']}
      classes={[]}
      onClose={() => {}}
      onUploaded={() => {}}
    />,
  )

  const rows = screen.getAllByRole('listitem')
  expect(rows.map((row) => row.querySelector('label')?.textContent)).toEqual(['ml', 'os'])
  expect(screen.queryByText('추천')).toBeNull()
  expect(screen.queryByText('이날 수업 아님')).toBeNull()
})
