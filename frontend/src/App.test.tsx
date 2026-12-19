import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Category, Task } from './types'
import App from './App'

// App shell only: useBoard and the stats call are fakes (covered by their own tests).
const categories: Category[] = [
  { id: 'rag', name: 'RAG' },
  { id: 'ocya', name: 'OCYA-DOCS' },
]
const tasks: Task[] = [{ id: 't1', title: 'one', category: 'rag', done: false, parent: null, position: 0 }]

vi.mock('./hooks/useBoard', async (importActual) => ({
  ...(await importActual<typeof import('./hooks/useBoard')>()),
  useBoard: () => ({ tasks, categories, error: null, freshId: null, editingId: null, leavingIds: [], deletedTask: null, addCategory: vi.fn() }),
}))
vi.mock('./services/taskStorage', () => ({ taskStorage: { getStats: () => new Promise(() => {}) } }))

beforeAll(() => {
  // A wide screen: the sidebar's room (min-width query); no reduced motion.
  window.matchMedia = ((query: string) => ({ matches: query.includes('min-width'), media: query, addEventListener() {}, removeEventListener() {} })) as never
})
beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('App', () => {
  it('shows the sidebar and the dashboard, toggles the sidebar with [', () => {
    render(<App />)
    expect(screen.getByRole('navigation', { name: 'Sidebar' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Dashboard' })).toBeTruthy()
    fireEvent.keyDown(document.body, { key: '[' })
    expect(screen.queryByRole('navigation', { name: 'Sidebar' })).toBeNull()
    expect(localStorage.getItem('sidebar')).toBe('hidden')
  })

  it('hides the sidebar and the dashboard in focus mode, without changing the preferences', () => {
    localStorage.setItem('focus', 'rag')
    render(<App />)
    expect(screen.queryByRole('navigation', { name: 'Sidebar' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Dashboard' })).toBeNull()
    expect(localStorage.getItem('sidebar')).toBeNull()
    expect(localStorage.getItem('dashboard')).toBeNull()
  })

  it('ignores a focus on a deleted category', () => {
    localStorage.setItem('focus', 'gone')
    render(<App />)
    expect(screen.getByRole('navigation', { name: 'Sidebar' })).toBeTruthy()
  })
})
