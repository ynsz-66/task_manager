import { FLAGS, type Category, type Flag, type Task } from './types'
import { localDay, startOfDay } from './dueDate'

const DAY_MS = 24 * 60 * 60 * 1000
/** Days shown one by one before the scale compresses, and their share of the width. */
export const NEAR_DAYS = 21
const NEAR_SHARE = 0.6

export type DatedTask = Task & { dueDate: string }

export interface PlanRow {
  category: Category
  start: Date
  end: Date
  /** Most frequent flag of the dated open tasks (ties: FLAGS order), null if none is flagged. */
  flag: Flag | null
  overdue: boolean
  /** Open dated tasks, subtasks included, soonest first. */
  tasks: DatedTask[]
}

/** One row per category with open dated tasks, by start date; `undated`: categories with open tasks but no date. */
export function planRows(tasks: Task[], categories: Category[], now = new Date()) {
  const rows: PlanRow[] = []
  const undated: string[] = []
  for (const category of categories) {
    const open = tasks.filter((t) => t.category === category.id && !t.done)
    if (open.length === 0) continue
    const dated = open.filter((t): t is DatedTask => !!t.dueDate).sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate))
    if (dated.length === 0) {
      undated.push(category.name)
      continue
    }
    const counts = FLAGS.map((f) => dated.filter((t) => t.flag === f).length)
    const top = Math.max(...counts)
    const start = new Date(dated[0].dueDate)
    rows.push({ category, start, end: new Date(dated[dated.length - 1].dueDate), flag: top > 0 ? FLAGS[counts.indexOf(top)] : null, overdue: start < now, tasks: dated })
  }
  rows.sort((a, b) => a.start.getTime() - b.start.getTime())
  return { rows, undated }
}

const isJob = (row: PlanRow) => row.category.name.toLowerCase().startsWith('ocya')

/** Side projects (not OCYA*) sharing at least one local day. */
export function overlaps(rows: PlanRow[]) {
  const side = rows.filter((r) => !isJob(r))
  const pairs: [string, string][] = []
  side.forEach((a, i) =>
    side.slice(i + 1).forEach((b) => {
      // YYYY-MM-DD strings compare like dates.
      if (localDay(a.start) <= localDay(b.end) && localDay(b.start) <= localDay(a.end)) pairs.push([a.category.name, b.category.name])
    }),
  )
  return pairs
}

/** Whole local days from today to `date` (negative in the past). Rounded: a DST day is 23 or 25 h. */
export function dayOffset(date: Date, now = new Date()) {
  return Math.round((startOfDay(date) - startOfDay(now)) / DAY_MS)
}

/** Day offset → 0..1: linear over the next 21 days (60 %), then up to `span` days compressed into the rest; past days clamp to 0. */
export function planScale(span: number) {
  return (day: number) => {
    const d = Math.max(0, day)
    if (span <= NEAR_DAYS) return Math.min(1, d / NEAR_DAYS)
    if (d <= NEAR_DAYS) return (d / NEAR_DAYS) * NEAR_SHARE
    return NEAR_SHARE + ((Math.min(d, span) - NEAR_DAYS) / (span - NEAR_DAYS)) * (1 - NEAR_SHARE)
  }
}
