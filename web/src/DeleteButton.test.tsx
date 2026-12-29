import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import DeleteButton from './DeleteButton.tsx'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('asks for confirmation before sending DELETE and lets user cancel', async () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
  vi.stubGlobal('fetch', fetchMock)
  const onDeleted = vi.fn()
  render(<DeleteButton url="/api/courses/ml" label="기계학습" onDeleted={onDeleted} />)

  fireEvent.click(screen.getByRole('button', { name: '기계학습 삭제' }))
  expect(fetchMock).not.toHaveBeenCalled()
  expect(screen.getAllByRole('button').map((btn) => btn.textContent)).toEqual(['삭제', '취소'])

  fireEvent.click(screen.getByRole('button', { name: '취소' }))
  expect(fetchMock).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: '기계학습 삭제' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '기계학습 삭제' }))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  })
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock).toHaveBeenCalledWith('/api/courses/ml', { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(1)
})

test('supports custom initial button text and confirmation question', async () => {
  const fetchMock = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
  vi.stubGlobal('fetch', fetchMock)
  const onDeleted = vi.fn()
  render(
    <DeleteButton
      url="/api/courses"
      label="과목 전체"
      text="과목 전체 삭제"
      question="과목 2개를 삭제할까요?"
      onDeleted={onDeleted}
    />,
  )

  const initialBtn = screen.getByRole('button', { name: '과목 전체 삭제' })
  expect(initialBtn.textContent).toBe('과목 전체 삭제')

  fireEvent.click(initialBtn)
  expect(fetchMock).not.toHaveBeenCalled()
  expect(screen.getByText('과목 2개를 삭제할까요?')).toBeTruthy()
  expect(screen.getAllByRole('button').map((btn) => btn.textContent)).toEqual(['삭제', '취소'])

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  })
  expect(fetchMock).toHaveBeenCalledWith('/api/courses', { method: 'DELETE' })
  expect(onDeleted).toHaveBeenCalledTimes(1)
})

test('shows 409 busy message and generic failure message on alert', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 409 }))
    .mockResolvedValueOnce(new Response('', { status: 404 }))
    .mockRejectedValueOnce(new Error('network'))
  vi.stubGlobal('fetch', fetchMock)
  const onDeleted = vi.fn()
  render(<DeleteButton url="/api/courses/ml/lectures/1" label="1강" onDeleted={onDeleted} />)

  fireEvent.click(screen.getByRole('button', { name: '1강 삭제' }))
  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect((await screen.findByRole('alert')).textContent).toBe('처리 중이라 지울 수 없어요')

  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect((await screen.findByRole('alert')).textContent).toBe('지우지 못했어요')

  fireEvent.click(screen.getByRole('button', { name: '삭제' }))
  expect((await screen.findByRole('alert')).textContent).toBe('지우지 못했어요')
  expect(onDeleted).not.toHaveBeenCalled()
})
