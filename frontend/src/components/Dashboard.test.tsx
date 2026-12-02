import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../types'
import { localDay, weekSpan } from '../dueDate'
import { Dashboard } from './Dashboard'

const storage = vi.hoisted(() => ({ getStats: vi.fn() }))
vi.mock('../services/taskStorage', () => ({ taskStorage: storage }))

describe('Dashboard', () => {
  afterEach(cleanup)

  const categories = [
    { id: 'c1', name: 'dev' },
    { id: 'c2', name: 'Empty' },
  ]
  const hour = 60 * 60 * 1000
  const inHours = (h: number) => new Date(Date.now() + h * hour).toISOString()
  const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: id, category: 'c1', done: false, parent: null, position: 0, ...extra })
  const noStats = { donePerDay: [], doneByCategory: [], overdue: 0, dueSoon: 0 }

  it('counts and groups the open tasks due this week from the board, soonest first', async () => {
    storage.getStats.mockResolvedValue(noStats)
    const onSelectTask = vi.fn()
    // "Today" only when it is still today in 1 minute; "this week" in 4 days is never today.
    const tasks = [
      task('later', { dueDate: inHours(96) }),
      task('late', { dueDate: inHours(-2) }),
      task('soon', { dueDate: new Date(Date.now() + 60_000).toISOString() }),
      task('next month', { dueDate: inHours(24 * 30) }),
      task('finished', { done: true, dueDate: inHours(-5) }),
    ]
    render(<Dashboard tasks={tasks} categories={categories} onSelectTask={onSelectTask} />)
    expect(screen.getByText('Overdue', { selector: 'span' }).previousSibling?.textContent).toBe('1')
    expect(screen.getByText('Due within 24 h').previousSibling?.textContent).toBe('1')
    const titles = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('button').map((b) => b.querySelector('.title')?.textContent)
    expect(titles('Overdue')).toEqual(['late'])
    expect(titles('This week')).toEqual(['later'])
    expect(screen.getAllByText('dev').length).toBeGreaterThan(0)
    expect(screen.queryByText('next month')).toBeNull()
    expect(screen.queryByText('finished')).toBeNull()
    fireEvent.click(screen.getByText('late'))
    expect(onSelectTask).toHaveBeenCalledWith('late')
    await screen.findByRole('img', { name: 'No task done in 18 weeks' })
  })

  it('says when nothing is due', async () => {
    storage.getStats.mockResolvedValue(noStats)
    render(<Dashboard tasks={[]} categories={[]} onSelectTask={vi.fn()} />)
    expect(screen.getByText('Nothing due this week.')).toBeTruthy()
    await screen.findByRole('img')
  })

  it('loads a year in the browser timezone, shows 18 weeks, opens the year and goes back', async () => {
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    storage.getStats.mockResolvedValue({ ...noStats, donePerDay: [{ date: localDay(new Date()), count: 4 }, { date: localDay(yesterday), count: 1 }] })
    render(<Dashboard tasks={[]} categories={[]} onSelectTask={vi.fn()} />)
    expect(await screen.findByText('done in 18 weeks', { exact: false })).toBeTruthy()
    expect(storage.getStats).toHaveBeenCalledWith(weekSpan(52) + 1, Intl.DateTimeFormat().resolvedOptions().timeZone)
    let cells = [...document.querySelectorAll('.heatmap-scroll rect')]
    expect(cells).toHaveLength(weekSpan(18))
    expect(cells[0].textContent).toMatch(/^Mon /)
    expect(cells.at(-1)?.getAttribute('class')).toBe('cell lvl-4')
    expect(cells.at(-2)?.getAttribute('class')).toBe('cell lvl-1')

    fireEvent.click(screen.getByRole('button', { name: 'Year' }))
    expect(screen.getByText('done in the last year', { exact: false })).toBeTruthy()
    expect(screen.getByText('done in the last 12 weeks', { exact: false })).toBeTruthy()
    cells = [...document.querySelectorAll('.heatmap-scroll rect')]
    expect(cells).toHaveLength(weekSpan(52))
    expect(cells.filter((c) => c.getAttribute('class') !== 'cell lvl-0')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    expect(document.querySelectorAll('.heatmap-scroll rect')).toHaveLength(weekSpan(18))
  })

  it('reloads the stats when a task is ticked', async () => {
    storage.getStats.mockClear().mockResolvedValue(noStats)
    const { rerender } = render(<Dashboard tasks={[task('a')]} categories={categories} onSelectTask={vi.fn()} />)
    await screen.findByRole('img')
    rerender(<Dashboard tasks={[task('a', { title: 'renamed' })]} categories={categories} onSelectTask={vi.fn()} />)
    expect(storage.getStats).toHaveBeenCalledTimes(1)
    rerender(<Dashboard tasks={[task('a', { done: true })]} categories={categories} onSelectTask={vi.fn()} />)
    expect(storage.getStats).toHaveBeenCalledTimes(2)
  })

  it('says so when loading fails, and still shows the agenda', async () => {
    storage.getStats.mockRejectedValue(new Error('down'))
    render(<Dashboard tasks={[task('late', { dueDate: inHours(-2) })]} categories={categories} onSelectTask={vi.fn()} />)
    expect(await screen.findByText(/couldn’t be loaded/)).toBeTruthy()
    expect(screen.getByText('late')).toBeTruthy()
    storage.getStats.mockResolvedValue(noStats)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('img', { name: 'No task done in 18 weeks' })).toBeTruthy()
  })
})
