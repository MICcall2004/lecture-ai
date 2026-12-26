import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App.tsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('renders lecture-ai heading', () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  render(<App />)
  expect(screen.getByRole('heading', { name: 'lecture-ai' })).toBeTruthy()
})

test('opens lectures of selected course and goes back', async () => {
  const fetchMock = vi.fn((url: string) => {
    const data = url === '/api/courses' ? ['ml', '영어 회화'] : []
    return Promise.resolve(new Response(JSON.stringify(data), { status: 200 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  fireEvent.click(await screen.findByRole('button', { name: '영어 회화' }))
  expect(await screen.findByRole('heading', { name: '영어 회화' })).toBeTruthy()
  expect(await screen.findByText('아직 강의가 없어요')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'ml' })).toBeNull()
  expect(fetchMock).toHaveBeenCalledWith(
    `/api/courses/${encodeURIComponent('영어 회화')}/lectures`,
  )

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(await screen.findByRole('button', { name: 'ml' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '영어 회화' })).toBeNull()
})
