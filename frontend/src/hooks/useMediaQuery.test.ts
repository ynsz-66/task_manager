import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMediaQuery } from './useMediaQuery'

afterEach(() => vi.unstubAllGlobals())

describe('useMediaQuery', () => {
  it('follows the query as it starts and stops matching', () => {
    let matches = true
    const listeners = new Set<() => void>()
    vi.stubGlobal('matchMedia', (media: string) => ({
      get matches() {
        return matches
      },
      media,
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    }))
    const { result, unmount } = renderHook(() => useMediaQuery('(min-width: 40rem)'))
    expect(result.current).toBe(true)
    act(() => {
      matches = false
      listeners.forEach((fn) => fn())
    })
    expect(result.current).toBe(false)
    unmount()
    expect(listeners.size).toBe(0)
  })
})
