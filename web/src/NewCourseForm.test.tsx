import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import NewCourseForm from './NewCourseForm.tsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function submitNewCourse(name: string) {
  fireEvent.click(screen.getByRole('button', { name: '+ 새 과목 추가하기' }))
  fireEvent.change(screen.getByLabelText('새 과목'), { target: { value: name } })
  fireEvent.click(screen.getByRole('button', { name: '만들기' }))
}

test('calls onCreated and closes the form on 201', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 201 }))
  vi.stubGlobal('fetch', fetchMock)
  const onCreated = vi.fn()
  render(<NewCourseForm onCreated={onCreated} />)
  submitNewCourse('ml-2')

  await waitFor(() => expect(onCreated).toHaveBeenCalledWith('ml-2'))
  expect(fetchMock).toHaveBeenCalledWith('/api/courses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'ml-2' }),
  })
  expect(screen.queryByLabelText('새 과목')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '+ 새 과목 추가하기' }))
  expect(screen.getByLabelText('새 과목')).toHaveProperty('value', '')
})

test('shows a naming hint and skips onCreated on 422', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 422 })))
  const onCreated = vi.fn()
  render(<NewCourseForm onCreated={onCreated} />)
  submitNewCourse('Bad Name')

  expect((await screen.findByRole('alert')).textContent).toBe('영문 소문자, 숫자, -만 쓸 수 있어요')
  expect(onCreated).not.toHaveBeenCalled()
})
