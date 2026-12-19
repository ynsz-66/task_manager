import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Category, Stats, Task } from '../types'
import { taskStorage } from '../services/taskStorage'
import { fillDays, fillWeeks, startOfDay, weekSpan } from '../dueDate'
import { categoryColor } from '../categoryColor'
import { DueBadge } from './TaskItem'
import { NEAR_DAYS, dayOffset, overlaps, planRows, planScale, todayTasks, type DatedTask } from '../planning'

const WEEKS = 12
/** Heatmap length: 52 weeks + this one stay within the API's 366 days. */
const HEAT_WEEKS = 52
/** Compact heatmap shown by default. */
const RECENT_WEEKS = 18
const DAY_MS = 24 * 60 * 60 * 1000
/** Due rows shown before "Show N more". */
const AGENDA_MAX = 6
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

const dayMonth = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const pct = (fraction: number) => `${(fraction * 100).toFixed(2)}%`

/** Gantt-like strip: one bar per category from its first to its last open due date, days first then compressed. */
function Planning({ tasks, categories, onFocus, currentId }: { tasks: Task[]; categories: Category[]; onFocus: (id: string) => void; currentId: string | null }) {
  const now = new Date()
  const { rows } = planRows(tasks, categories, now)
  const pairs = overlaps(rows)
  const overlapping = new Set(pairs.flat())
  const span = Math.max(0, ...rows.map((r) => dayOffset(r.end, now) + 1))
  const scale = planScale(span)
  const dayAt = (d: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d)
  // Weekly day ticks, then the first of each month in the compressed part, and the last day.
  const ticks = [0, 7, 14, 21].map((day) => ({ day, label: day === 0 ? 'Today' : dayMonth(dayAt(day)) }))
  const later: typeof ticks = []
  for (let m = new Date(now.getFullYear(), now.getMonth() + 1, 1); dayOffset(m, now) < span; m.setMonth(m.getMonth() + 1)) {
    if (dayOffset(m, now) > NEAR_DAYS) later.push({ day: dayOffset(m, now), label: m.toLocaleDateString('en-GB', { month: 'short' }) })
  }
  if (span > NEAR_DAYS) later.push({ day: span - 1, label: dayMonth(dayAt(span - 1)) })
  // Too close to the previous tick: the labels would overlap.
  for (const t of later) if (scale(t.day) - scale(ticks[ticks.length - 1].day) > 0.07) ticks.push(t)
  return (
    <section className="dash-card dash-planning" aria-label="Planning">
      <h3>Planning</h3>
      {rows.length === 0 ? (
        <p className="dash-empty">Nothing scheduled.</p>
      ) : (
        <>
          {/* The now line sits inside today: overdue bars start left of it. */}
          <div className="plan-chart" style={{ '--now': pct(scale((now.getTime() - startOfDay(now)) / DAY_MS)) } as CSSProperties}>
            {rows.map((r) => {
              const left = scale(dayOffset(r.start, now))
              return (
                <div key={r.category.id} className="plan-row">
                  <button type="button" className={r.category.id === currentId ? 'row-button plan-name current' : 'row-button plan-name'} onClick={() => onFocus(r.category.id)}>
                    <span className="cat-dot" style={{ background: categoryColor(r.category) }} aria-hidden="true" />
                    <span>{r.category.name}</span>
                  </button>
                  <div className="plan-track">
                    {/* The tasks and overlaps also as text: a title on a div isn't read by screen readers nor shown on touch. */}
                    <div
                      className={['plan-bar', r.overdue && 'overdue', overlapping.has(r.category.name) && 'overlap'].filter(Boolean).join(' ')}
                      data-flag={r.flag ?? undefined}
                      // min(): a bar at the far end keeps its min-width inside the track.
                      style={{ left: `min(${pct(left)}, 100% - 0.5rem)`, width: pct(scale(dayOffset(r.end, now) + 1) - left) }}
                      title={[
                        `${r.category.name} · ${r.done}/${r.total} done`,
                        ...r.tasks.map((t) => `${dayMonth(new Date(t.dueDate))} ${t.title}`),
                        ...pairs.filter((p) => p.includes(r.category.name)).map((p) => `Overlaps ${p.find((n) => n !== r.category.name)}`),
                      ].join('\n')}
                    >
                      {/* Filled part = done share of the category. */}
                      {r.done > 0 && <span className="plan-fill" style={{ width: pct(r.done / r.total) }} />}
                      <span className="sr-only">
                        {[
                          `${r.done}/${r.total} done`,
                          ...r.tasks.map((t) => `${dayMonth(new Date(t.dueDate))} ${t.title}`),
                          ...pairs.filter((p) => p.includes(r.category.name)).map((p) => `Overlaps ${p.find((n) => n !== r.category.name)}`),
                        ].join(', ')}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
            <div className="plan-row" aria-hidden="true">
              <span />
              <div className="plan-axis">
                {ticks.map((t) => (
                  <span key={t.day} style={{ left: pct(scale(t.day)) }}>
                    {t.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  )
}

interface DashboardProps {
  /** The board's tasks and categories: the counts and the due list come from them, not from the API, so they follow every change. */
  tasks: Task[]
  categories: Category[]
  /** Clicking a task in the due list. */
  onSelectTask: (id: string) => void
  /** Clicking a category name in the planning: focus mode on it. */
  onFocus: (id: string) => void
  /** Current project (pinned or derived), its planning row in bold. */
  currentId?: string | null
}

// Dashboard strip above the board: today's agenda (overdue + due today) on the left, the planning and activity beside it.
export function Dashboard({ tasks, categories, onSelectTask, onFocus, currentId = null }: DashboardProps) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [failed, setFailed] = useState(false)
  const [year, setYear] = useState(false)
  const [allDue, setAllDue] = useState(false)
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

  const now = new Date()
  const { due, overdue, dueToday } = todayTasks(tasks, now)
  // First AGENDA_MAX rows in display order, unless expanded.
  let room = allDue ? due.length : AGENDA_MAX
  const shown = ([['Overdue', overdue], ['Due today', dueToday]] as const).map(([name, list]): [string, DatedTask[]] => {
    const kept = list.slice(0, room)
    room -= kept.length
    return [name, kept]
  })
  const summary = [overdue.length > 0 && `${overdue.length} overdue`, dueToday.length > 0 && `${dueToday.length} due today`].filter(Boolean).join(' · ')

  return (
    <section className="dashboard" aria-label="Dashboard" data-expanded={allDue || undefined}>
      <div className="dash-card dash-agenda">
        <div className="dash-today">
          <h2>
            Today <span>{now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          </h2>
          {summary && <p className={overdue.length > 0 ? 'overdue' : undefined}>{summary}</p>}
        </div>
        {due.length === 0 ? (
          <p className="dash-empty">Nothing due today.</p>
        ) : (
          shown.map(
            ([name, list]) =>
              list.length > 0 && (
                <div key={name} className="dash-group">
                  <h3>{name}</h3>
                  <ul aria-label={name}>
                    {list.map((t) => {
                      const category = categories.find((c) => c.id === t.category)
                      return (
                        <li key={t.id}>
                          <button type="button" className="row-button dash-row" onClick={() => onSelectTask(t.id)}>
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
        {due.length > AGENDA_MAX && (
          <button type="button" className="link" onClick={() => setAllDue(!allDue)}>
            {allDue ? 'Show less' : `Show ${due.length - AGENDA_MAX} more`}
          </button>
        )}
      </div>
      <div className="dash-side">
        <Planning tasks={tasks} categories={categories} onFocus={onFocus} currentId={currentId} />
        <div className="dash-card dash-activity">
          <div className="dash-head">
            <h3>Activity</h3>
            <button type="button" className="link" aria-expanded={year} onClick={() => setYear(!year)}>
              {year ? '18 weeks' : 'Year'}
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
      </div>
    </section>
  )
}
