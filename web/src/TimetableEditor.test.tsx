import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import TimetableEditor from './TimetableEditor.tsx'

function jsonResponse(data: object, status = 200) {
  return new Response(JSON.stringify(data), { status })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('adds a course manually and sends PUT body on save', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({ courses: [] }))
    .mockResolvedValueOnce(jsonResponse({ courses: [] }))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={['operating-systems', 'ml']} onSaved={onSaved} onClose={() => {}} />)

  const addButton = await screen.findByRole('button', { name: '＋ 과목 직접 추가' })
  expect((screen.getByRole('button', { name: '0과목 저장' }) as HTMLButtonElement).disabled).toBe(true)

  fireEvent.click(addButton)
  fireEvent.change(screen.getByLabelText('과목 이름'), { target: { value: '운영체제' } })
  fireEvent.change(screen.getByLabelText('폴더 이름'), { target: { value: 'operating-systems' } })
  fireEvent.change(screen.getByLabelText('요일'), { target: { value: '2' } })
  fireEvent.change(screen.getByLabelText('시작 시간'), { target: { value: '09:00' } })
  fireEvent.change(screen.getByLabelText('종료 시간'), { target: { value: '10:15' } })

  const options = Array.from(document.querySelectorAll('datalist option')).map((opt) => opt.getAttribute('value'))
  expect(options).toEqual(['operating-systems', 'ml'])

  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))

  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/timetable', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      courses: [{ course: 'operating-systems', title: '운영체제', slots: [{ day: 2, start: '09:00', end: '10:15' }] }],
    }),
  })
})

test('loads saved timetable and saves edited title', async () => {
  const saved = {
    courses: [{ course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse(saved))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  const titleInput = (await screen.findByLabelText('과목 이름')) as HTMLInputElement
  expect(titleInput.value).toBe('운영체제')
  fireEvent.change(titleInput, { target: { value: '운영체제론' } })
  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))

  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    courses: [{ course: 'operating-systems', title: '운영체제론', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  })
})

test('adds a second slot and removes a course', async () => {
  const saved = {
    courses: [
      { course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] },
      { course: 'db', title: '데이터베이스', slots: [{ day: 1, start: '13:00', end: '14:15' }] },
    ],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse(saved))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  await screen.findByDisplayValue('운영체제')
  expect(screen.queryByRole('button', { name: '시간 빼기' })).toBeNull()

  fireEvent.click(screen.getAllByRole('button', { name: '＋ 시간 추가' })[0])
  expect(screen.getAllByRole('button', { name: '시간 빼기' })).toHaveLength(2)

  fireEvent.change(screen.getAllByLabelText('요일')[1], { target: { value: '2' } })
  fireEvent.change(screen.getAllByLabelText('시작 시간')[1], { target: { value: '10:30' } })
  fireEvent.change(screen.getAllByLabelText('종료 시간')[1], { target: { value: '11:45' } })

  fireEvent.click(screen.getAllByRole('button', { name: '빼기' })[1])
  expect(screen.queryByDisplayValue('데이터베이스')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    courses: [
      {
        course: 'os',
        title: '운영체제',
        slots: [
          { day: 0, start: '09:00', end: '10:15' },
          { day: 2, start: '10:30', end: '11:45' },
        ],
      },
    ],
  })
})

test('disables save and shows reason for invalid folder name or end before start', async () => {
  const saved = {
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(saved)))
  render(<TimetableEditor courses={[]} onSaved={() => {}} onClose={() => {}} />)

  const folderInput = await screen.findByLabelText('폴더 이름')
  const saveButton = screen.getByRole('button', { name: '1과목 저장' }) as HTMLButtonElement

  fireEvent.change(folderInput, { target: { value: 'Bad Name' } })
  expect(saveButton.disabled).toBe(true)
  expect(screen.getByRole('alert').textContent).toContain('폴더 이름')

  fireEvent.change(folderInput, { target: { value: 'os' } })
  expect(saveButton.disabled).toBe(false)

  fireEvent.change(screen.getByLabelText('종료 시간'), { target: { value: '08:30' } })
  expect(saveButton.disabled).toBe(true)
  expect(screen.getByRole('alert').textContent).toContain('종료 시간')
})

test('disables save when loading fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('', { status: 500 })))
  render(<TimetableEditor courses={[]} onSaved={() => {}} onClose={() => {}} />)

  expect(await screen.findByRole('alert')).toBeTruthy()
  expect((screen.getByRole('button', { name: '0과목 저장' }) as HTMLButtonElement).disabled).toBe(true)
})

test('keeps inputs on save failure and closes only with close button', async () => {
  const saved = {
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  let resolvePut = () => {}
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePut = () => resolve(new Response('', { status: 422 }))
        }),
    )
  vi.stubGlobal('fetch', fetchMock)
  const onClose = vi.fn()
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={onClose} />)

  await screen.findByDisplayValue('운영체제')
  fireEvent.click(document.querySelector('.dim') as Element)
  expect(onClose).not.toHaveBeenCalled()

  const saveButton = screen.getByRole('button', { name: '1과목 저장' }) as HTMLButtonElement
  fireEvent.click(saveButton)
  expect(saveButton.disabled).toBe(true)

  resolvePut()
  expect((await screen.findByRole('alert')).textContent).toBe('저장하지 못했어요')
  expect((screen.getByLabelText('과목 이름') as HTMLInputElement).value).toBe('운영체제')
  expect(onSaved).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: '닫기' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})
