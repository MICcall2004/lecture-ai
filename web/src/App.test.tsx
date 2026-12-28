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

  fireEvent.click(screen.getByRole('button', { name: '과목' }))
  expect(await screen.findByRole('button', { name: 'ml' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '영어 회화' })).toBeNull()
})

test('opens lecture note and returns to lecture list on back', async () => {
  const lecturesUrl = `/api/courses/${encodeURIComponent('영어 회화')}/lectures`
  const examsUrl = `/api/courses/${encodeURIComponent('영어 회화')}/exams`
  const noteUrl = `${lecturesUrl}/2026-12-20-1/note`
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/courses') {
      return Promise.resolve(new Response(JSON.stringify(['ml', '영어 회화']), { status: 200 }))
    }
    if (url === lecturesUrl) {
      const lectures = [
        {
          id: '2026-12-20-1',
          date: '2026-12-20',
          title: '운영체제 개요',
          status: 'done',
          error: null,
        },
      ]
      return Promise.resolve(new Response(JSON.stringify(lectures), { status: 200 }))
    }
    if (url === examsUrl) {
      return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }))
    }
    if (url === noteUrl) {
      const note = {
        title: '운영체제 개요',
        markdown: '# 운영체제 개요\n\n프로세스는 실행 중인 프로그램이다.',
      }
      return Promise.resolve(new Response(JSON.stringify(note), { status: 200 }))
    }
    return Promise.resolve(new Response('', { status: 404 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  fireEvent.click(await screen.findByRole('button', { name: '영어 회화' }))
  fireEvent.click(await screen.findByRole('button', { name: '운영체제 개요' }))
  expect(await screen.findByRole('heading', { name: '운영체제 개요' })).toBeTruthy()
  expect(screen.getByText('프로세스는 실행 중인 프로그램이다.')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '영어 회화' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(await screen.findByRole('heading', { name: '영어 회화' })).toBeTruthy()
  expect(await screen.findByRole('button', { name: '운영체제 개요' })).toBeTruthy()
  expect(screen.queryByText('프로세스는 실행 중인 프로그램이다.')).toBeNull()
})

test('returns to exam tab from exam note and starts at lecture tab when course is reopened', async () => {
  const coursePrefix = `/api/courses/${encodeURIComponent('영어 회화')}`
  const lecturesUrl = `${coursePrefix}/lectures`
  const examsUrl = `${coursePrefix}/exams`
  const examUrl = `${examsUrl}/exam-2026-12-28`
  const fetchMock = vi.fn((url: string) => {
    if (url === '/api/courses') {
      return Promise.resolve(new Response(JSON.stringify(['ml', '영어 회화']), { status: 200 }))
    }
    if (url === lecturesUrl) {
      const lectures = [
        {
          id: '2026-12-20-1',
          date: '2026-12-20',
          title: '운영체제 개요',
          status: 'done',
          error: null,
        },
      ]
      return Promise.resolve(new Response(JSON.stringify(lectures), { status: 200 }))
    }
    if (url === examsUrl) {
      const exams = [{ name: 'exam-2026-12-28', status: 'done', error: null }]
      return Promise.resolve(new Response(JSON.stringify(exams), { status: 200 }))
    }
    if (url === examUrl) {
      const exam = {
        name: 'exam-2026-12-28',
        markdown: '# 중간고사 정리\n\n핵심 개념 요약.',
      }
      return Promise.resolve(new Response(JSON.stringify(exam), { status: 200 }))
    }
    return Promise.resolve(new Response('', { status: 404 }))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  fireEvent.click(await screen.findByRole('button', { name: '영어 회화' }))
  fireEvent.click(await screen.findByRole('button', { name: '시험' }))
  fireEvent.click(await screen.findByRole('button', { name: '12월 28일 시험자료' }))
  expect(await screen.findByRole('heading', { name: '중간고사 정리' })).toBeTruthy()
  expect(screen.getByText('핵심 개념 요약.')).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledWith(examUrl)
  expect(screen.queryByRole('heading', { name: '영어 회화' })).toBeNull()
  expect(screen.queryByRole('button', { name: '12월 28일 시험자료' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '뒤로' }))
  expect(await screen.findByRole('heading', { name: '영어 회화' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '시험' }).getAttribute('aria-pressed')).toBe('true')
  expect(await screen.findByRole('button', { name: '12월 28일 시험자료' })).toBeTruthy()
  expect(screen.queryByText('핵심 개념 요약.')).toBeNull()
  expect(screen.queryByRole('button', { name: '운영체제 개요' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '과목' }))
  fireEvent.click(await screen.findByRole('button', { name: '영어 회화' }))
  expect(await screen.findByRole('button', { name: '운영체제 개요' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '강의' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByRole('button', { name: '12월 28일 시험자료' })).toBeNull()
})
