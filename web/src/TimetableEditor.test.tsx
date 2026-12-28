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
      term: null,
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
    term: null,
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
    term: null,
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

test('extracts courses from photo, replaces list without calling PUT, and resets file input', async () => {
  const saved = {
    courses: [{ course: 'old', title: '이전 과목', slots: [{ day: 0, start: '09:00', end: '10:00' }] }],
  }
  const extracted = {
    courses: [
      { course: 'os', title: '운영체제', slots: [{ day: 1, start: '10:30', end: '11:45' }] },
      { course: 'db', title: '데이터베이스', slots: [{ day: 3, start: '13:00', end: '14:15' }] },
    ],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse(extracted))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  await screen.findByDisplayValue('이전 과목')
  const fileInput = screen.getByLabelText('사진으로 불러오기') as HTMLInputElement
  expect(fileInput.accept).toBe('image/png,image/jpeg')

  const file = new File(['img'], 'timetable.png', { type: 'image/png' })
  fireEvent.change(fileInput, { target: { files: [file] } })

  expect(await screen.findByDisplayValue('운영체제')).toBeTruthy()
  expect(screen.getByDisplayValue('데이터베이스')).toBeTruthy()
  expect(screen.queryByDisplayValue('이전 과목')).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(2)
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/timetable/extract')
  expect(init.method).toBe('POST')
  expect(init.body.get('file')).toBe(file)
  expect(onSaved).not.toHaveBeenCalled()
  await waitFor(() => expect(fileInput.value).toBe(''))
})

test('disables save when extracted course has empty folder name and saves once filled', async () => {
  const extracted = {
    courses: [{ course: '', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({ courses: [] }))
    .mockResolvedValueOnce(jsonResponse(extracted))
    .mockResolvedValueOnce(jsonResponse(extracted))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  const fileInput = await screen.findByLabelText('사진으로 불러오기')
  const file = new File(['img'], 'timetable.jpg', { type: 'image/jpeg' })
  fireEvent.change(fileInput, { target: { files: [file] } })

  expect(await screen.findByDisplayValue('운영체제')).toBeTruthy()
  const saveButton = screen.getByRole('button', { name: '1과목 저장' }) as HTMLButtonElement
  expect(saveButton.disabled).toBe(true)

  fireEvent.change(screen.getByLabelText('폴더 이름'), { target: { value: 'operating-systems' } })
  expect(saveButton.disabled).toBe(false)

  fireEvent.click(saveButton)
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
    term: null,
    courses: [{ course: 'operating-systems', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  })
})

test('shows errors on 502, 400, 413, keeps existing list, and allows manual add', async () => {
  const saved = {
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(new Response('', { status: 502 }))
    .mockResolvedValueOnce(new Response('', { status: 400 }))
    .mockResolvedValueOnce(new Response('', { status: 413 }))
  vi.stubGlobal('fetch', fetchMock)
  render(<TimetableEditor courses={[]} onSaved={() => {}} onClose={() => {}} />)

  await screen.findByDisplayValue('운영체제')
  const fileInput = screen.getByLabelText('사진으로 불러오기')
  const file = new File(['img'], 'timetable.png', { type: 'image/png' })

  fireEvent.change(fileInput, { target: { files: [file] } })
  expect((await screen.findByRole('alert')).textContent).toBe('시간표를 읽지 못했어요')
  expect(screen.getByDisplayValue('운영체제')).toBeTruthy()

  fireEvent.change(fileInput, { target: { files: [file] } })
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('png, jpg 사진만 올릴 수 있어요'))

  fireEvent.change(fileInput, { target: { files: [file] } })
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('사진이 너무 커요(10MB까지)'))

  fireEvent.click(screen.getByRole('button', { name: '＋ 과목 직접 추가' }))
  expect(screen.getAllByLabelText('과목 이름')).toHaveLength(2)
})

test('keeps existing list and shows error when photo extraction returns empty courses', async () => {
  const saved = {
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse({ courses: [] }))
  vi.stubGlobal('fetch', fetchMock)
  render(<TimetableEditor courses={[]} onSaved={() => {}} onClose={() => {}} />)

  await screen.findByDisplayValue('운영체제')
  const fileInput = screen.getByLabelText('사진으로 불러오기')
  fireEvent.change(fileInput, { target: { files: [new File(['img'], 'empty.png', { type: 'image/png' })] } })

  expect((await screen.findByRole('alert')).textContent).toBe('시간표를 읽지 못했어요')
  expect(screen.getByDisplayValue('운영체제')).toBeTruthy()
})

test('disables file picker, form fields, and save button while reading timetable photo but keeps close enabled', async () => {
  const saved = {
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  let resolveExtract = () => {}
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveExtract = () => resolve(jsonResponse(saved))
        }),
    )
  vi.stubGlobal('fetch', fetchMock)
  const onClose = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={() => {}} onClose={onClose} />)

  await screen.findByDisplayValue('운영체제')
  const termStartInput = screen.getByLabelText('학기 시작일') as HTMLInputElement
  const termEndInput = screen.getByLabelText('학기 종료일') as HTMLInputElement
  const fileInput = screen.getByLabelText('사진으로 불러오기') as HTMLInputElement
  const saveButton = screen.getByRole('button', { name: '1과목 저장' }) as HTMLButtonElement
  const titleInput = screen.getByLabelText('과목 이름')
  const folderInput = screen.getByLabelText('폴더 이름')
  const daySelect = screen.getByLabelText('요일')
  const startInput = screen.getByLabelText('시작 시간')
  const endInput = screen.getByLabelText('종료 시간')
  const addSlotButton = screen.getByRole('button', { name: '＋ 시간 추가' })
  const removeButton = screen.getByRole('button', { name: '빼기' })
  const addCourseButton = screen.getByRole('button', { name: '＋ 과목 직접 추가' })
  const closeButton = screen.getByRole('button', { name: '닫기' }) as HTMLButtonElement
  expect(saveButton.disabled).toBe(false)

  fireEvent.change(fileInput, { target: { files: [new File(['img'], 'tt.png', { type: 'image/png' })] } })
  expect(screen.getByText('시간표를 읽는 중…')).toBeTruthy()
  expect(fileInput.disabled).toBe(true)
  expect(saveButton.disabled).toBe(true)
  for (const control of [termStartInput, termEndInput, titleInput, folderInput, daySelect, startInput, endInput, addSlotButton, removeButton, addCourseButton]) {
    expect(control.matches(':disabled')).toBe(true)
  }
  expect(closeButton.disabled).toBe(false)
  expect(closeButton.matches(':disabled')).toBe(false)
  fireEvent.click(closeButton)
  expect(onClose).toHaveBeenCalledTimes(1)

  resolveExtract()
  await waitFor(() => expect(saveButton.disabled).toBe(false))
  expect(fileInput.disabled).toBe(false)
  for (const control of [termStartInput, termEndInput, titleInput, folderInput, daySelect, startInput, endInput, addSlotButton, removeButton, addCourseButton]) {
    expect(control.matches(':disabled')).toBe(false)
  }
  expect(screen.queryByText('시간표를 읽는 중…')).toBeNull()
})

test('fills saved term into date inputs above photo upload and sends term in PUT body', async () => {
  const saved = {
    term: { start: '2026-09-01', end: '2026-12-19' },
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse(saved))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  const termStart = (await screen.findByLabelText('학기 시작일')) as HTMLInputElement
  const termEnd = screen.getByLabelText('학기 종료일') as HTMLInputElement
  const photoInput = screen.getByLabelText('사진으로 불러오기')
  expect(termStart.type).toBe('date')
  expect(termEnd.type).toBe('date')
  expect(termStart.value).toBe('2026-09-01')
  expect(termEnd.value).toBe('2026-12-19')
  expect(termStart.compareDocumentPosition(photoInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(termEnd.compareDocumentPosition(photoInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  fireEvent.change(termEnd, { target: { value: '2026-12-22' } })
  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))

  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    term: { start: '2026-09-01', end: '2026-12-22' },
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  })
})

test('sends term null when both term dates are cleared', async () => {
  const saved = {
    term: { start: '2026-09-01', end: '2026-12-19' },
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse({ term: null, courses: saved.courses }))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  const termStart = (await screen.findByLabelText('학기 시작일')) as HTMLInputElement
  const termEnd = screen.getByLabelText('학기 종료일') as HTMLInputElement
  fireEvent.change(termStart, { target: { value: '' } })
  fireEvent.change(termEnd, { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))

  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    term: null,
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  })
})

test('shows validation message and disables save when only one date is entered or end is before start', async () => {
  const saved = {
    term: null,
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 0, start: '09:00', end: '10:15' }] }],
  }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(jsonResponse(saved)))
  render(<TimetableEditor courses={[]} onSaved={() => {}} onClose={() => {}} />)

  const termStart = (await screen.findByLabelText('학기 시작일')) as HTMLInputElement
  const termEnd = screen.getByLabelText('학기 종료일') as HTMLInputElement
  const saveButton = screen.getByRole('button', { name: '1과목 저장' }) as HTMLButtonElement
  expect(termStart.value).toBe('')
  expect(termEnd.value).toBe('')
  expect(saveButton.disabled).toBe(false)

  fireEvent.change(termStart, { target: { value: '2026-09-01' } })
  expect(saveButton.disabled).toBe(true)
  expect(screen.getByRole('alert').textContent).toBe('학기 시작일과 종료일을 모두 입력해 주세요')

  fireEvent.change(termEnd, { target: { value: '2026-08-31' } })
  expect(saveButton.disabled).toBe(true)
  expect(screen.getByRole('alert').textContent).toBe('학기 종료일은 시작일보다 빠를 수 없어요')

  fireEvent.change(termEnd, { target: { value: '2026-09-01' } })
  expect(saveButton.disabled).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('keeps term values after extracting timetable from photo', async () => {
  const saved = {
    term: { start: '2026-09-01', end: '2026-12-19' },
    courses: [{ course: 'old', title: '이전 과목', slots: [{ day: 0, start: '09:00', end: '10:00' }] }],
  }
  const extracted = {
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 1, start: '10:30', end: '11:45' }] }],
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(saved))
    .mockResolvedValueOnce(jsonResponse(extracted))
    .mockResolvedValueOnce(jsonResponse({ term: saved.term, courses: extracted.courses }))
  vi.stubGlobal('fetch', fetchMock)
  const onSaved = vi.fn()
  render(<TimetableEditor courses={[]} onSaved={onSaved} onClose={() => {}} />)

  const termStart = (await screen.findByLabelText('학기 시작일')) as HTMLInputElement
  const termEnd = screen.getByLabelText('학기 종료일') as HTMLInputElement
  const fileInput = screen.getByLabelText('사진으로 불러오기')
  fireEvent.change(fileInput, { target: { files: [new File(['img'], 'tt.png', { type: 'image/png' })] } })

  expect(await screen.findByDisplayValue('운영체제')).toBeTruthy()
  expect(termStart.value).toBe('2026-09-01')
  expect(termEnd.value).toBe('2026-12-19')

  fireEvent.click(screen.getByRole('button', { name: '1과목 저장' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
    term: { start: '2026-09-01', end: '2026-12-19' },
    courses: [{ course: 'os', title: '운영체제', slots: [{ day: 1, start: '10:30', end: '11:45' }] }],
  })
})
