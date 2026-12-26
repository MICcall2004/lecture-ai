import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import CourseList from './CourseList.tsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('shows fetched courses', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(['ml', 'os']), { status: 200 }))),
  )
  render(<CourseList onSelect={() => {}} />)
  expect(await screen.findByText('ml')).toBeTruthy()
  expect(screen.getByText('os')).toBeTruthy()
})

test('shows empty message when no courses', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify([]), { status: 200 }))),
  )
  render(<CourseList onSelect={() => {}} />)
  expect(await screen.findByText('아직 과목이 없어요')).toBeTruthy()
})

test('shows error message on 500', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response('', { status: 500 }))),
  )
  render(<CourseList onSelect={() => {}} />)
  expect(await screen.findByText('과목을 불러오지 못했어요')).toBeTruthy()
})

test('creates course, keeps sorted order, and clears input', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(['ml', 'os']), { status: 200 }))
    .mockResolvedValueOnce(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)

  render(<CourseList onSelect={() => {}} />)
  expect(await screen.findByText('ml')).toBeTruthy()

  const input = screen.getByLabelText('새 과목')
  fireEvent.change(input, { target: { value: 'ml-2' } })
  fireEvent.click(screen.getByRole('button', { name: '만들기' }))

  expect(await screen.findByText('ml-2')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith('/api/courses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'ml-2' }),
  })
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'ml',
    'ml-2',
    'os',
  ])
  await waitFor(() => {
    expect(input).toHaveProperty('value', '')
  })
})

test('shows validation error on 422 without changing list', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(['ml', 'os']), { status: 200 }))
    .mockResolvedValueOnce(new Response('', { status: 422 }))
  vi.stubGlobal('fetch', fetchMock)

  render(<CourseList onSelect={() => {}} />)
  expect(await screen.findByText('ml')).toBeTruthy()

  fireEvent.change(screen.getByLabelText('새 과목'), { target: { value: 'Bad Name' } })
  fireEvent.click(screen.getByRole('button', { name: '만들기' }))

  expect(await screen.findByText('영문 소문자, 숫자, -만 쓸 수 있어요')).toBeTruthy()
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['ml', 'os'])
})

test('keeps load error when creating course after GET 500', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 500 }))
    .mockResolvedValueOnce(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)

  render(<CourseList onSelect={() => {}} />)
  expect(await screen.findByText('과목을 불러오지 못했어요')).toBeTruthy()

  const input = screen.getByLabelText('새 과목')
  fireEvent.change(input, { target: { value: 'ml-2' } })
  fireEvent.click(screen.getByRole('button', { name: '만들기' }))

  await waitFor(() => {
    expect(input).toHaveProperty('value', '')
  })
  expect(screen.getByText('과목을 불러오지 못했어요')).toBeTruthy()
  expect(screen.queryByRole('list')).toBeNull()
})
