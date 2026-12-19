import { createRef } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { Sidebar } from './Sidebar'

const NOW = new Date(2026, 11, 16, 12)
const inHours = (h: number) => new Date(NOW.getTime() + h * 3600_000).toISOString()
const task = (id: string, category: string, extra: Partial<Task> = {}): Task => ({ id, title: id, category, done: false, parent: null, position: 0, ...extra })
const categories = [
  { id: 'rag', name: 'RAG' },
  { id: 'ocya', name: 'OCYA-DOCS' },
  { id: 'jarvis', name: 'Jarvis' },
]
const tasks = [
  task('late', 'rag', { dueDate: inHours(-2) }),
  task('tonight', 'ocya', { dueDate: inHours(6) }),
  task('r-done', 'rag', { done: true }),
  task('r-open', 'rag'),
  task('o-done', 'ocya', { done: true }),
]

function setup(extra: Partial<Parameters<typeof Sidebar>[0]> = {}) {
  const props = {
    tasks,
    categories,
    showDashboard: true,
    onToggleDashboard: vi.fn(),
    onFocus: vi.fn(),
    currentId: 'rag',
    pinnedId: null,
    onPin: vi.fn(),
    onAddCategory: vi.fn(async () => true),
    inputRef: createRef<HTMLInputElement>(),
    theme: 'light' as const,
    onToggleTheme: vi.fn(),
    onRequestHelp: vi.fn(),
    onHide: vi.fn(),
    ...extra,
  }
  render(<Sidebar {...props} />)
  return props
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const rows = () => within(screen.getByRole('list')).getAllByRole('listitem')

describe('Sidebar', () => {
  it('lists OCYA first, then the board order', () => {
    setup()
    expect(rows().map((li) => li.querySelector('.name')?.textContent)).toEqual(['OCYA-DOCS', 'RAG', 'Jarvis'])
  })

  it('shows open count, overdue mark, progress and the current project', () => {
    setup()
    const rag = rows()[1]
    expect(rag.className).toContain('current')
    expect(rag.querySelector('.side-count')?.textContent).toBe('2')
    expect(rag.querySelector('.side-late')).not.toBeNull()
    expect(within(rag).getByRole('button', { name: /^RAG/ }).textContent).toContain('2 open, overdue, 1 of 3 done, current project')
    expect(rows()[0].querySelector('.side-late')).toBeNull()
    // No task: no progress bar.
    expect(rows()[2].querySelector('.side-progress')).toBeNull()
  })

  it('counts what is due today on the Today button, red when something is overdue', () => {
    const props = setup()
    const today = screen.getByRole('button', { name: /^Today/ })
    expect(today.getAttribute('aria-pressed')).toBe('true')
    expect(today.querySelector('.side-badge.overdue')?.textContent).toBe('2 due, 1 overdue')
    fireEvent.click(today)
    expect(props.onToggleDashboard).toHaveBeenCalled()
  })

  it('focuses a project on click and pins / unpins it', () => {
    const props = setup({ pinnedId: 'jarvis' })
    fireEvent.click(within(rows()[1]).getByRole('button', { name: /^RAG/ }))
    expect(props.onFocus).toHaveBeenCalledWith('rag')
    fireEvent.click(screen.getByRole('button', { name: 'Pin RAG as the current project' }))
    expect(props.onPin).toHaveBeenCalledWith('rag')
    const jarvisPin = screen.getByRole('button', { name: 'Pin Jarvis as the current project' })
    expect(jarvisPin.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(jarvisPin)
    expect(props.onPin).toHaveBeenLastCalledWith(null)
  })

  it('adds a category from its field', () => {
    const props = setup()
    fireEvent.change(screen.getByRole('textbox', { name: 'New category' }), { target: { value: 'Verity' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(props.onAddCategory).toHaveBeenCalledWith('Verity')
    expect(props.inputRef.current).toBe(screen.getByRole('textbox', { name: 'New category' }))
  })
})
