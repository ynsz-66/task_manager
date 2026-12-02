import { useEffect, useRef, useState } from 'react'
import type { Category, Stats, Task } from '../types'
import { taskStorage } from '../services/taskStorage'
import { dueStatus, fillDays, fillWeeks, localDay, weekSpan } from '../dueDate'
import { categoryColor } from '../categoryColor'
import { DueBadge } from './TaskItem'

const WEEKS = 12
/** Heatmap length: 52 weeks + this one stay within the API's 366 days. */
const HEAT_WEEKS = 52
/** Compact heatmap shown by default. */
const RECENT_WEEKS = 18
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
// Chart geometry (SVG units, scaled to the card width).
const WIDTH = 360
const HEIGHT = 96
const SLOT = WIDTH / WEEKS
const GAP = 2
const RADIUS = 2

/** A bar rounded on its top end only, standing on the baseline. */
function barPath(x: number, width: number, height: number) {
  const r = Math.min(RADIUS, height, width / 2)
  const top = HEIGHT - height
  return `M${x},${HEIGHT}V${top + r}Q${x},${top} ${x + r},${top}H${x + width - r}Q${x + width},${top} ${x + width},${top + r}V${HEIGHT}Z`
}

const weekName = (date: Date) => `Week of ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`

function DoneChart({ weeks }: { weeks: ReturnType<typeof fillWeeks> }) {
  const max = Math.max(1, ...weeks.map((w) => w.count))
  const total = weeks.reduce((sum, w) => sum + w.count, 0)
  return (
    <figure className="stats-chart">
      <figcaption>
        <strong>{total}</strong> done in the last {WEEKS} weeks
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={total ? `Tasks done per week, ${total} in ${WEEKS} weeks, at most ${max} a week` : `No task done in the last ${WEEKS} weeks`}>
        <line className="baseline" x1="0" x2={WIDTH} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} />
        {weeks.map((w, i) => (
          <g key={w.key}>
            {w.count > 0 && <path className="bar" d={barPath(i * SLOT + GAP / 2, SLOT - GAP, (w.count / max) * (HEIGHT - 4))} />}
            {/* Full-height hit area: the tooltip works on short and empty weeks too. */}
            <rect className="hit" x={i * SLOT} y="0" width={SLOT} height={HEIGHT}>
              <title>{`${weekName(w.date)}: ${w.count} done`}</title>
            </rect>
          </g>
        ))}
      </svg>
      <div className="stats-axis" aria-hidden="true">
        <span>{weekName(weeks[0].date)}</span>
        <span>This week</span>
      </div>
    </figure>
  )
}

// Heatmap geometry (px, not scaled: it scrolls sideways on narrow screens). Compact: smaller cells, no labels.
const CELL = 10
const COMPACT_CELL = 9
const STEP = CELL + 2
const LEFT = 26
const TOP = 16
const ROW_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', '']
const shortDay = (date: Date) => date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

/** GitHub-style calendar: one column per week (Monday on top), color level relative to the busiest day. */
function Heatmap({ days, compact = false }: { days: ReturnType<typeof fillDays>; compact?: boolean }) {
  const scroller = useRef<HTMLDivElement>(null)
  // Most recent weeks first in view.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [])
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, i) => days.slice(i * 7, i * 7 + 7))
  const max = Math.max(1, ...days.map((d) => d.count))
  const total = days.reduce((sum, d) => sum + d.count, 0)
  const level = (count: number) => (count === 0 ? 0 : Math.ceil((count / max) * 4))
  const cell = compact ? COMPACT_CELL : CELL
  const step = cell + 2
  const left = compact ? 0 : LEFT
  const top = compact ? 0 : TOP
  const span = compact ? `${weeks.length} weeks` : 'the last year'
  return (
    <figure className={compact ? 'stats-chart heatmap compact' : 'stats-chart heatmap'}>
      {!compact && (
        <figcaption>
          <strong>{total}</strong> done in the last year
        </figcaption>
      )}
      <div className="heatmap-scroll" ref={scroller}>
        <svg
          width={left + weeks.length * step}
          height={top + 7 * step}
          role="img"
          aria-label={total ? `Tasks done per day over ${span}: ${total}, at most ${max} a day` : `No task done in ${span}`}
        >
          {!compact && ROW_LABELS.map((label, row) => label && (
            <text key={label} className="label" x="0" y={TOP + row * STEP + CELL - 1}>
              {label}
            </text>
          ))}
          {weeks.map((week, col) => (
            <g key={week[0].key} transform={`translate(${left + col * step} 0)`}>
              {/* Month name over the first week that starts in it (none on the first, partial column). */}
              {!compact && col > 0 && week[0].date.getMonth() !== weeks[col - 1][0].date.getMonth() && (
                <text className="label" x="0" y={TOP - 5}>
                  {week[0].date.toLocaleDateString('en-GB', { month: 'short' })}
                </text>
              )}
              {week.map((d, row) => (
                <rect key={d.key} className={`cell lvl-${level(d.count)}`} y={top + row * step} width={cell} height={cell} rx="2">
                  <title>{`${shortDay(d.date)}: ${d.count} done`}</title>
                </rect>
              ))}
            </g>
          ))}
        </svg>
      </div>
      {compact ? (
        <figcaption>
          <strong>{total}</strong> done in {span}
        </figcaption>
      ) : (
      <div className="heatmap-legend" aria-hidden="true">
        Less
        {[0, 1, 2, 3, 4].map((l) => (
          <svg key={l} width={CELL} height={CELL}>
            <rect className={`cell lvl-${l}`} width={CELL} height={CELL} rx="2" />
          </svg>
        ))}
        More
      </div>
      )}
    </figure>
  )
}

interface DashboardProps {
  /** The board's tasks and categories: the counts and the due list come from them, not from the API, so they follow every change. */
  tasks: Task[]
  categories: Category[]
  /** Clicking a task in the due list. */
  onSelectTask: (id: string) => void
}

type DueTask = Task & { dueDate: string }

// Dashboard strip above the board: due counts and this week's agenda, then the activity heatmap (18 weeks, or the year).
export function Dashboard({ tasks, categories, onSelectTask }: DashboardProps) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [failed, setFailed] = useState(false)
  const [year, setYear] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const doneCount = tasks.filter((t) => t.done).length

  // Reloaded when a task is ticked or unticked (the heatmap counts done tasks), or on Retry.
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    let current = true
    // +1 day: the API counts back from now, so the oldest Monday would miss its hours before the current time.
    taskStorage.getStats(weekSpan(HEAT_WEEKS) + 1, tz).then(
      (s) => {
        if (!current) return
        setStats(s)
        setFailed(false)
      },
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [doneCount, attempt])

  // Open tasks overdue or due within 7 days, soonest first, grouped Overdue / Today / This week.
  const now = new Date()
  const weekEnd = now.getTime() + WEEK_MS
  const today = localDay(now)
  const due = tasks
    .filter((t): t is DueTask => !t.done && !!t.dueDate && new Date(t.dueDate).getTime() <= weekEnd)
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
  const overdue = due.filter((t) => dueStatus(t.dueDate, now) === 'overdue')
  const dueToday = due.filter((t) => !overdue.includes(t) && localDay(new Date(t.dueDate)) === today)
  const groups: [string, DueTask[]][] = [
    ['Overdue', overdue],
    ['Today', dueToday],
    ['This week', due.filter((t) => !overdue.includes(t) && !dueToday.includes(t))],
  ]
  const soonCount = due.filter((t) => dueStatus(t.dueDate, now) === 'soon').length

  return (
    <section className="dashboard" aria-label="Dashboard">
      <div className="dash-card dash-agenda">
        <div className="dash-tiles">
          <div className={overdue.length > 0 ? 'tile overdue' : 'tile'}>
            <strong>{overdue.length}</strong>
            <span>Overdue</span>
          </div>
          <div className={soonCount > 0 ? 'tile soon' : 'tile'}>
            <strong>{soonCount}</strong>
            <span>Due within 24 h</span>
          </div>
        </div>
        {due.length === 0 ? (
          <p className="dash-empty">Nothing due this week.</p>
        ) : (
          groups.map(
            ([name, list]) =>
              list.length > 0 && (
                <div key={name} className="dash-group">
                  <h3>{name}</h3>
                  <ul aria-label={name}>
                    {list.map((t) => {
                      const category = categories.find((c) => c.id === t.category)
                      return (
                        <li key={t.id}>
                          <button type="button" className="dash-row" onClick={() => onSelectTask(t.id)}>
                            {category && <span className="cat-dot" style={{ background: categoryColor(category) }} aria-hidden="true" />}
                            <span className="title">{t.title}</span>
                            {category && <span className="cat">{category.name}</span>}
                            <DueBadge iso={t.dueDate} done={false} />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ),
          )
        )}
      </div>
      <div className="dash-card dash-activity">
        <div className="dash-head">
          <h3>{year ? 'Last 12 months' : 'Activity'}</h3>
          <button type="button" className="link" aria-expanded={year} onClick={() => setYear(!year)}>
            {year ? 'Month' : 'Year'}
          </button>
        </div>
        {failed ? (
          <p className="dash-empty">
            The stats couldn’t be loaded.{' '}
            <button type="button" className="link" onClick={() => setAttempt(attempt + 1)}>
              Retry
            </button>
          </p>
        ) : !stats ? (
          <p className="dash-empty" aria-busy="true">
            Loading…
          </p>
        ) : year ? (
          <div className="dash-year">
            <Heatmap days={fillDays(stats.donePerDay, weekSpan(HEAT_WEEKS))} />
            <DoneChart weeks={fillWeeks(stats.donePerDay, WEEKS)} />
          </div>
        ) : (
          <Heatmap compact days={fillDays(stats.donePerDay, weekSpan(RECENT_WEEKS))} />
        )}
      </div>
    </section>
  )
}
