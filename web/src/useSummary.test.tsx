import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useSummary } from './useSummary.ts'

function jsonResponse(names: string[]) {
  return new Response(JSON.stringify(names.map((name) => ({ name, lectures: [], materials: 0, exams: 0 }))))
}

function Probe({ id }: { id: string }) {
  const { summary, loaded, failed, reload } = useSummary()
  return (
    <button type="button" data-testid={id} onClick={reload}>
      {`${summary.map(({ name }) => name).join(',')}|loaded=${loaded}|failed=${failed}`}
    </button>
  )
}

const text = (id: string) => screen.getByTestId(id).textContent
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('shares one request at first and one every 3 seconds between two components', async () => {
  const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(['ml'])))
  vi.stubGlobal('fetch', fetchMock)
  render(<><Probe id="a" /><Probe id="b" /></>)

  await advance(0)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(text('a')).toBe('ml|loaded=true|failed=false')
  expect(text('b')).toBe('ml|loaded=true|failed=false')

  await advance(2999)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  await advance(1)
  expect(fetchMock).toHaveBeenCalledTimes(2)
  await advance(3000)
  expect(fetchMock).toHaveBeenCalledTimes(3)
})

test('reload updates both components and ignores an older response', async () => {
  let resolveOld = (_: Response) => {}
  const fetchMock = vi
    .fn()
    .mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve }))
    .mockResolvedValueOnce(jsonResponse(['new']))
  vi.stubGlobal('fetch', fetchMock)
  render(<><Probe id="a" /><Probe id="b" /></>)

  fireEvent.click(screen.getByTestId('a'))
  await advance(0)
  resolveOld(jsonResponse(['old']))
  await advance(0)

  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(text('a')).toBe('new|loaded=true|failed=false')
  expect(text('b')).toBe('new|loaded=true|failed=false')
})

test('keeps polling for the remaining component and stops when all are gone', async () => {
  const fetchMock = vi.fn(() => Promise.resolve(jsonResponse(['ml'])))
  vi.stubGlobal('fetch', fetchMock)
  let lateReload = () => {}
  function Capture() {
    lateReload = useSummary().reload
    return null
  }
  const first = render(<Probe id="a" />)
  const second = render(<Capture />)
  await advance(0)

  first.unmount()
  await advance(3000)
  expect(fetchMock).toHaveBeenCalledTimes(2)

  second.unmount()
  lateReload()
  await advance(9000)
  expect(fetchMock).toHaveBeenCalledTimes(2)

  fetchMock.mockReturnValueOnce(new Promise(() => {}))
  render(<Probe id="c" />)
  expect(text('c')).toBe('|loaded=false|failed=false')
})

test('keeps the previous list and sets failed when a request fails', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(['ml']))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
  vi.stubGlobal('fetch', fetchMock)
  render(<Probe id="a" />)
  await advance(0)

  await advance(3000)
  expect(text('a')).toBe('ml|loaded=true|failed=true')
})
