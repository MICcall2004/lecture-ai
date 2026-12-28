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
