import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { localDay, weekSpan } from '../dueDate'
import { Dashboard } from './Dashboard'

const storage = vi.hoisted(() => ({ getStats: vi.fn() }))
vi.mock('../services/taskStorage', () => ({ taskStorage: storage }))

describe('Dashboard', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const categories = [
    { id: 'c1', name: 'dev' },
    { id: 'c2', name: 'Empty' },
  ]
  const hour = 60 * 60 * 1000
  const inHours = (h: number) => new Date(Date.now() + h * hour).toISOString()
  const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, category: 'c1', done: false, parent: null, position: 0, ...extra })
  const noStats = { donePerDay: [], doneByCategory: [], overdue: 0, dueSoon: 0 }

  it('lists the open tasks overdue or due today, soonest first, and nothing later', async () => {
    // Noon: "tonight" is still ahead and still today, whenever the suite runs.
    const noon = new Date()
    noon.setHours(12, 0, 0, 0)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(noon)
    storage.getStats.mockResolvedValue(noStats)
    const onSelectTask = vi.fn()
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    tomorrow.setHours(12)
    const tonight = new Date()
    tonight.setHours(23, 59, 0, 0)
    const tasks = [
      task('tomorrow', { dueDate: tomorrow.toISOString() }),
      task('late', { dueDate: new Date(noon.getTime() - 2 * hour).toISOString() }),
      task('tonight', { dueDate: tonight.toISOString() }),
      task('finished', { done: true, dueDate: inHours(-5) }),
    ]
    render(<Dashboard tasks={tasks} categories={categories} onSelectTask={onSelectTask} onFocus={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/^Today /)
    expect(screen.getByText('1 overdue · 1 due today')).toBeTruthy()
    const titles = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('button').map((b) => b.querySelector('.title')?.textContent)
    expect(titles('Overdue')).toEqual(['late'])
    expect(titles('Due today')).toEqual(['tonight'])
    expect(screen.getAllByText('dev').length).toBeGreaterThan(0)
    expect(screen.queryByRole('list', { name: 'This week' })).toBeNull()
    expect(document.querySelector('.dash-agenda')?.textContent).not.toMatch(/tomorrow|finished/)
    fireEvent.click(screen.getByText('late'))
    expect(onSelectTask).toHaveBeenCalledWith('late')
    await screen.findByRole('img', { name: 'No task done in 18 weeks' })
  })

  it('says when nothing is due', async () => {
    storage.getStats.mockResolvedValue(noStats)
    render(<Dashboard tasks={[]} categories={[]} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    expect(screen.getByText('Nothing due today.')).toBeTruthy()
    await screen.findByRole('img')
  })

  it('loads a year in the browser timezone, shows 18 weeks, opens the year and goes back', async () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    storage.getStats.mockResolvedValue({ ...noStats, donePerDay: [{ date: localDay(new Date()), count: 4 }, { date: localDay(yesterday), count: 1 }] })
    render(<Dashboard tasks={[]} categories={[]} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    expect(await screen.findByText('done in 18 weeks', { exact: false })).toBeTruthy()
    expect(storage.getStats).toHaveBeenCalledWith(weekSpan(52) + 1, Intl.DateTimeFormat().resolvedOptions().timeZone)
    let cells = [...document.querySelectorAll('.heatmap-scroll rect')]
    expect(cells).toHaveLength(weekSpan(18))
    expect(cells[0].textContent).toMatch(/^Mon /)
    expect(cells.at(-1)?.getAttribute('class')).toBe('cell lvl-4')
    expect(cells.at(-2)?.getAttribute('class')).toBe('cell lvl-1')

    fireEvent.click(screen.getByRole('button', { name: 'Year' }))
    // The card keeps its title: the figcaptions say the span.
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeTruthy()
    expect(screen.getByText('done in the last year', { exact: false })).toBeTruthy()
    expect(screen.getByText('done in the last 12 weeks', { exact: false })).toBeTruthy()
    cells = [...document.querySelectorAll('.heatmap-scroll rect')]
    expect(cells).toHaveLength(weekSpan(52))
    expect(cells.filter((c) => c.getAttribute('class') !== 'cell lvl-0')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: '18 weeks' }))
    expect(document.querySelectorAll('.heatmap-scroll rect')).toHaveLength(weekSpan(18))
  })

  it('reloads the stats when a task is ticked', async () => {
    storage.getStats.mockClear().mockResolvedValue(noStats)
    const { rerender } = render(<Dashboard tasks={[task('a')]} categories={categories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    await screen.findByRole('img')
    rerender(<Dashboard tasks={[task('a', { title: 'renamed' })]} categories={categories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    expect(storage.getStats).toHaveBeenCalledTimes(1)
    rerender(<Dashboard tasks={[task('a', { done: true })]} categories={categories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    expect(storage.getStats).toHaveBeenCalledTimes(2)
  })

  it('says so when loading fails, and still shows the agenda', async () => {
    storage.getStats.mockRejectedValue(new Error('down'))
    render(<Dashboard tasks={[task('late', { dueDate: inHours(-2) })]} categories={categories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    expect(await screen.findByText(/couldn’t be loaded/)).toBeTruthy()
    expect(screen.getByText('late')).toBeTruthy()
    storage.getStats.mockResolvedValue(noStats)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('img', { name: 'No task done in 18 weeks' })).toBeTruthy()
  })

  it('shows 6 due rows, then expands the rest and folds them back', async () => {
    storage.getStats.mockResolvedValue(noStats)
    const tasks = Array.from({ length: 9 }, (_, i) => task(`t${i}`, { dueDate: inHours(i - 12) }))
    render(<Dashboard tasks={tasks} categories={categories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
    const rows = () => [...document.querySelectorAll('.dash-agenda .dash-row .title')].map((t) => t.textContent)
    expect(rows()).toEqual(['t0', 't1', 't2', 't3', 't4', 't5'])
    fireEvent.click(screen.getByRole('button', { name: 'Show 3 more' }))
    expect(rows()).toHaveLength(9)
    // Expanded: the side column stops stretching (CSS on data-expanded).
    expect(screen.getByRole('region', { name: 'Dashboard' }).dataset.expanded).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }))
    expect(rows()).toHaveLength(6)
    await screen.findByRole('img')
  })

  describe('planning', () => {
    const planCategories = [
      { id: 'rag', name: 'RAG' },
      { id: 'mai', name: 'MuslimAI' },
      { id: 'tm', name: 'task_manager' },
    ]
    const days = (d: number) => inHours(24 * d)

    it('draws one row per dated category by start, and focuses a category from its name', async () => {
      storage.getStats.mockResolvedValue(noStats)
      const onFocus = vi.fn()
      const tasks = [
        task('jarvis later', { category: 'mai', dueDate: days(10) }),
        task('index', { category: 'rag', dueDate: days(2) }),
        task('stats', { category: 'rag', dueDate: days(3), parent: 'index' }),
        task('maintain', { category: 'tm' }),
      ]
      render(<Dashboard tasks={tasks} categories={planCategories} onSelectTask={vi.fn()} onFocus={onFocus} />)
      const card = screen.getByRole('region', { name: 'Planning' })
      expect(within(card).getAllByRole('button').map((b) => b.textContent)).toEqual(['RAG', 'MuslimAI'])
      // The chart only: no task list, no notes.
      expect(within(card).queryByRole('list')).toBeNull()
      expect(within(card).queryByText(/No date/)).toBeNull()
      expect(card.querySelector('.plan-bar[title*="index"]')?.getAttribute('title')).toMatch(/index\n.*stats/)
      expect(card.querySelectorAll('.plan-bar.overlap')).toHaveLength(0)
      fireEvent.click(within(card).getByRole('button', { name: 'MuslimAI' }))
      expect(onFocus).toHaveBeenCalledWith('mai')
      await screen.findByRole('img')
    })

    it('edges overlapping side projects in red, and marks an overdue bar', async () => {
      storage.getStats.mockResolvedValue(noStats)
      const tasks = [
        task('a', { category: 'rag', dueDate: days(-1) }),
        task('b', { category: 'rag', dueDate: days(5) }),
        task('c', { category: 'mai', dueDate: days(3) }),
      ]
      render(<Dashboard tasks={tasks} categories={planCategories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
      const card = screen.getByRole('region', { name: 'Planning' })
      expect(within(card).queryByText(/overlap/)).toBeNull()
      const overlap = [...card.querySelectorAll('.plan-bar.overlap')]
      expect(overlap).toHaveLength(2)
      expect(overlap.map((b) => b.getAttribute('title')?.split('\n').at(-1))).toEqual(['Overlaps MuslimAI', 'Overlaps RAG'])
      // Also as text for screen readers.
      expect(overlap[0].querySelector('.sr-only')?.textContent).toMatch(/b, Overlaps MuslimAI$/)
      expect(card.querySelectorAll('.plan-bar.overdue')).toHaveLength(1)
      await screen.findByRole('img')
    })

    it('says when nothing is scheduled', async () => {
      storage.getStats.mockResolvedValue(noStats)
      render(<Dashboard tasks={[]} categories={planCategories} onSelectTask={vi.fn()} onFocus={vi.fn()} />)
      expect(within(screen.getByRole('region', { name: 'Planning' })).getByText('Nothing scheduled.')).toBeTruthy()
      await screen.findByRole('img')
    })
  })
})
