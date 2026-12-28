import { useSyncExternalStore } from 'react'

const wideQuery = () => window.matchMedia?.('(min-width: 1100px)')

function subscribe(onChange: () => void) {
  const query = wideQuery()
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

export function useWide(): boolean {
  return useSyncExternalStore(subscribe, () => wideQuery()?.matches ?? false)
}
