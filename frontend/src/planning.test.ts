import { describe, expect, it } from 'vitest'
import type { Task } from './types'
import { currentProject, dayOffset, overlaps, planRows, planScale, todayTasks } from './planning'

// Local noon, 16 Dec 2026: day offsets stay whole across DST.
const now = new Date(2026, 11, 16, 12)
const on = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString()
const task = (id: string, category: string, extra: Partial<Task> = {}): Task => ({ id, title: id, category, done: false, parent: null, position: 0, ...extra })
const categories = [
  { id: 'ocya', name: 'OCYA job' },
  { id: 'rag', name: 'RAG' },
  { id: 'muslim', name: 'MuslimAI' },
  { id: 'tm', name: 'task_manager' },
  { id: 'old', name: 'Old' },
]

describe('planRows', () => {
  const tasks = [
    task('r2', 'rag', { dueDate: on(20), flag: 'yellow' }),
    task('r1', 'rag', { dueDate: on(17), flag: 'green' }),
    task('r-sub', 'rag', { dueDate: on(18), flag: 'yellow', parent: 'r1' }),
    task('r-done', 'rag', { dueDate: on(1), done: true }),
    task('m1', 'muslim', { dueDate: on(21) }),
    task('o1', 'ocya', { dueDate: on(15), flag: 'red' }),
    task('o2', 'ocya', { dueDate: on(23) }),
    task('t1', 'tm'),
    task('x', 'old', { done: true, dueDate: on(18) }),
  ]
  const { rows, undated } = planRows(tasks, categories, now)

  it('gives one row per category with open dated tasks (subtasks included), sorted by start', () => {
    expect(rows.map((r) => r.category.name)).toEqual(['OCYA job', 'RAG', 'MuslimAI'])
    const rag = rows[1]
    expect(rag.tasks.map((t) => t.id)).toEqual(['r1', 'r-sub', 'r2'])
    expect(rag.start).toEqual(new Date(on(17)))
    expect(rag.end).toEqual(new Date(on(20)))
  })

  it('colors a row by its most frequent flag, null when none', () => {
    expect(rows.map((r) => r.flag)).toEqual(['red', 'yellow', null])
  })

  it('breaks flag ties in FLAGS order', () => {
    const tie = planRows([task('a', 'rag', { dueDate: on(17), flag: 'green' }), task('b', 'rag', { dueDate: on(18), flag: 'blue' })], categories, now)
    expect(tie.rows[0].flag).toBe('blue')
  })

  it('marks a row overdue when one of its tasks is past', () => {
    expect(rows.map((r) => r.overdue)).toEqual([true, false, false])
  })

  it('counts done / all tasks of each row, subtasks included', () => {
    expect(rows.map((r) => [r.done, r.total])).toEqual([[0, 2], [1, 4], [0, 1]])
  })

  it('lists categories with open tasks but no date, ignoring done-only ones', () => {
    expect(undated).toEqual(['task_manager'])
  })
})

describe('overlaps', () => {
  it('pairs side projects sharing a day, never OCYA ones', () => {
    const { rows } = planRows(
      [
        task('o', 'ocya', { dueDate: on(17) }),
        task('o2', 'ocya', { dueDate: on(30) }),
        task('r1', 'rag', { dueDate: on(17) }),
        task('r2', 'rag', { dueDate: on(21, 9) }),
        task('m', 'muslim', { dueDate: on(21, 18) }),
        task('t', 'tm', { dueDate: on(22) }),
      ],
      categories,
      now,
    )
    expect(overlaps(rows)).toEqual([['RAG', 'MuslimAI']])
  })
})

describe('planScale', () => {
  it('counts local days from today', () => {
    expect(dayOffset(new Date(2026, 11, 16, 23, 59), now)).toBe(0)
    expect(dayOffset(new Date(2026, 11, 17, 0, 1), now)).toBe(1)
    expect(dayOffset(new Date(2026, 11, 10), now)).toBe(-6)
  })

  it('spreads 21 days over the full width when nothing is later', () => {
    const scale = planScale(10)
    expect(scale(0)).toBe(0)
    expect(scale(21)).toBe(1)
    expect(scale(-3)).toBe(0)
  })

  it('gives the next 21 days 60 %, then compresses the rest into 40 %', () => {
    const scale = planScale(121)
    expect(scale(-5)).toBe(0)
    expect(scale(0)).toBe(0)
    expect(scale(21)).toBeCloseTo(0.6)
    expect(scale(71)).toBeCloseTo(0.8)
    expect(scale(121)).toBeCloseTo(1)
  })
})

describe('currentProject', () => {
  const { rows } = planRows([task('o', 'ocya', { dueDate: on(15) }), task('m', 'muslim', { dueDate: on(17) }), task('r', 'rag', { dueDate: on(19) })], categories, now)

  it('keeps the pinned category while it exists', () => {
    expect(currentProject(rows, categories, 'tm')).toBe('tm')
  })

  it('else takes the side project starting first, never OCYA', () => {
    expect(currentProject(rows, categories, null)).toBe('muslim')
    expect(currentProject(rows, categories, 'deleted')).toBe('muslim')
    expect(currentProject([], categories, null)).toBeNull()
  })
})

describe('todayTasks', () => {
  it('splits the open tasks due up to tonight into overdue and due today, soonest first', () => {
    const { due, overdue, dueToday } = todayTasks(
      [
        task('tonight', 'rag', { dueDate: on(16, 23) }),
        task('late', 'rag', { dueDate: on(16, 9) }),
        task('tomorrow', 'rag', { dueDate: on(17, 1) }),
        task('done', 'rag', { dueDate: on(15), done: true }),
      ],
      now,
    )
    expect(due.map((t) => t.id)).toEqual(['late', 'tonight'])
    expect(overdue.map((t) => t.id)).toEqual(['late'])
    expect(dueToday.map((t) => t.id)).toEqual(['tonight'])
  })
})
