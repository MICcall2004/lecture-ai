import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import MaterialList from './MaterialList.tsx'

function jsonResponse(data: object) {
  return new Response(JSON.stringify(data), { status: 200 })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('shows fetched material filenames with row styling', async () => {
  const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(['week1.pdf', 'week2.pdf'])))
  vi.stubGlobal('fetch', fetchMock)
  render(<MaterialList course="영어" />)

  expect(await screen.findByText('week1.pdf')).toBeTruthy()
  expect(screen.getByText('week2.pdf')).toBeTruthy()
  expect(screen.getAllByText('강의자료')).toHaveLength(2)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock).toHaveBeenCalledWith(`/api/courses/${encodeURIComponent('영어')}/materials`)
})

test('uploads pdf as FormData, reloads list on 201, and clears input value', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'week1.pdf' }), { status: 201 }))
    .mockResolvedValueOnce(jsonResponse(['week1.pdf']))
  vi.stubGlobal('fetch', fetchMock)
  render(<MaterialList course="영어" />)
  await screen.findByText('아직 강의자료가 없어요')

  const input = screen.getByLabelText('PDF 올리기')
  Object.defineProperty(input, 'value', {
    value: 'C:\\fakepath\\week1.pdf',
    writable: true,
    configurable: true,
  })
  const file = new File(['pdf'], 'week1.pdf', { type: 'application/pdf' })
  fireEvent.change(input, { target: { files: [file] } })

  expect(await screen.findByText('week1.pdf')).toBeTruthy()
  const materialsUrl = `/api/courses/${encodeURIComponent('영어')}/materials`
  expect(fetchMock).toHaveBeenCalledTimes(3)
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe(materialsUrl)
  expect(init.method).toBe('POST')
  expect(init.body).toBeInstanceOf(FormData)
  expect(init.body.get('file')).toBe(file)
  expect(fetchMock).toHaveBeenNthCalledWith(3, materialsUrl)
  expect(input).toHaveProperty('value', '')
})

test('shows uploading text and disables input while POST is pending', async () => {
  let resolveUpload: (res: Response) => void = () => {}
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve
        }),
    )
    .mockResolvedValueOnce(jsonResponse(['week1.pdf']))
  vi.stubGlobal('fetch', fetchMock)
  render(<MaterialList course="ml" />)
  await screen.findByText('아직 강의자료가 없어요')

  const input = screen.getByLabelText('PDF 올리기')
  fireEvent.change(input, { target: { files: [new File(['a'], 'week1.pdf')] } })

  expect(screen.getByText('올리는 중…')).toBeTruthy()
  expect(input).toHaveProperty('disabled', true)

  await act(async () => {
    resolveUpload(new Response(JSON.stringify({ name: 'week1.pdf' }), { status: 201 }))
  })
  expect(await screen.findByText('week1.pdf')).toBeTruthy()
  expect(screen.queryByText('올리는 중…')).toBeNull()
  expect(input).toHaveProperty('disabled', false)
})

test('shows upload error messages for 409, 400, 413, and other failures', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse([]))
    .mockResolvedValueOnce(new Response('', { status: 409 }))
    .mockResolvedValueOnce(new Response('', { status: 400 }))
    .mockResolvedValueOnce(new Response('', { status: 413 }))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockRejectedValueOnce(new Error('network'))
  vi.stubGlobal('fetch', fetchMock)
  render(<MaterialList course="ml" />)
  await screen.findByText('아직 강의자료가 없어요')

  const input = screen.getByLabelText('PDF 올리기')
  fireEvent.change(input, { target: { files: [new File(['a'], 'dup.pdf')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('같은 이름의 파일이 이미 있어요')

  fireEvent.change(input, { target: { files: [new File(['a'], 'bad.txt')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('PDF 파일만 올릴 수 있어요')

  fireEvent.change(input, { target: { files: [new File(['a'], 'big.pdf')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('파일이 너무 커요(500MB까지)')

  fireEvent.change(input, { target: { files: [new File(['a'], 'fail.pdf')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('올리지 못했어요')

  fireEvent.change(input, { target: { files: [new File(['a'], 'net.pdf')] } })
  expect((await screen.findByRole('alert')).textContent).toBe('올리지 못했어요')
  expect(fetchMock).toHaveBeenCalledTimes(6)
})

test('shows load error message when GET fails', async () => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 500 }))))
  render(<MaterialList course="ml" />)
  expect((await screen.findByRole('alert')).textContent).toBe('강의자료를 불러오지 못했어요')
})

test('deletes material when editing and reloads list', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(['week 1.pdf']))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<MaterialList course="영어" editing />)

  fireEvent.click(await screen.findByRole('button', { name: 'week 1.pdf 삭제' }))
  expect(fetchMock).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: '정말 삭제' }))
  expect(await screen.findByText('아직 강의자료가 없어요')).toBeTruthy()
  const materialsUrl = `/api/courses/${encodeURIComponent('영어')}/materials`
  expect(fetchMock).toHaveBeenNthCalledWith(2, `${materialsUrl}/week%201.pdf`, { method: 'DELETE' })
  expect(fetchMock).toHaveBeenNthCalledWith(3, materialsUrl)
})
