import type { RefObject } from 'react'
import type { Category, Task } from '../types'
import type { Theme } from '../services/localStorage'
import { categoryColor } from '../categoryColor'
import { dueStatus } from '../dueDate'
import { isJob, progress, todayTasks } from '../planning'
import { logout } from '../auth/session'
import { AddForms } from './AddForms'

/** Sun in dark mode, moon in light mode: the icon shows the mode a click leads to. */
export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="ghost theme-toggle"
      onClick={onToggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="10" cy="10" r="3.5" fill="currentColor" />
          <path
            d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M4 16l1.4-1.4M14.6 5.4L16 4"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7z" fill="currentColor" />
        </svg>
      )}
    </button>
  )
}

/** Two panes: the sidebar's own show/hide icon (also in the header when it is hidden). */
export function SidebarIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7.5 3.5v13" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

const STAR = 'M10 2.5l2.3 4.7 5.2.8-3.8 3.6.9 5.2L10 14.4l-4.6 2.4.9-5.2L2.5 8l5.2-.8z'

interface SidebarProps {
  tasks: Task[]
  categories: Category[]
  showDashboard: boolean
  onToggleDashboard: () => void
  /** Clicking a category: focus mode on it (which hides the sidebar). */
  onFocus: (id: string) => void
  /** Current project: pinned, or derived when nothing is pinned. */
  currentId: string | null
  pinnedId: string | null
  onPin: (id: string | null) => void
  onAddCategory: (name: string) => Promise<boolean>
  /** Lets the `c` key focus the new category field. */
  inputRef: RefObject<HTMLInputElement | null>
  theme: Theme
  onToggleTheme: () => void
  onRequestHelp: () => void
  onHide: () => void
}

// Left rail: what to do today, the projects with their progress, a new category, and the preferences.
export function Sidebar(props: SidebarProps) {
  const { tasks, categories, currentId, pinnedId, onPin } = props
  const now = new Date()
  const { due, overdue } = todayTasks(tasks, now)
  // The job first, then the board order.
  const ordered = [...categories.filter(isJob), ...categories.filter((c) => !isJob(c))]

  return (
    <nav className="sidebar" aria-label="Projects">
      {/* The toggle sits where the header's one does, so it doesn't move when the sidebar opens or closes. */}
      <div className="side-head">
        <button type="button" className="ghost icon" onClick={props.onHide} aria-label="Hide the sidebar" title="Hide the sidebar ( [ )">
          <SidebarIcon />
        </button>
        <h1>Tasks</h1>
      </div>

      <button type="button" className="side-today" onClick={props.onToggleDashboard} aria-pressed={props.showDashboard}>
        <span>Today</span>
        {due.length > 0 && (
          <span className={overdue.length > 0 ? 'side-badge overdue' : 'side-badge'}>
            {due.length}
            <span className="sr-only">{overdue.length > 0 ? ` due, ${overdue.length} overdue` : ' due today'}</span>
          </span>
        )}
      </button>

      <h2 className="side-title">Projects</h2>
      <ul className="side-projects">
        {ordered.map((c) => {
          const open = tasks.filter((t) => t.category === c.id && !t.done)
          const late = open.some((t) => t.dueDate && dueStatus(t.dueDate, now) === 'overdue')
          const { done, total } = progress(tasks, c.id)
          const current = c.id === currentId
          const pinned = c.id === pinnedId
          return (
            <li key={c.id} className={current ? 'side-project current' : 'side-project'}>
              <button type="button" className="side-row" onClick={() => props.onFocus(c.id)} title={total ? `${done}/${total} done on the board` : undefined}>
                <span className="cat-dot" style={{ background: categoryColor(c) }} aria-hidden="true" />
                <span className="name">{c.name}</span>
                {late && (
                  <span className="side-late" aria-hidden="true">
                    !
                  </span>
                )}
                <span className="side-count" aria-hidden="true">
                  {open.length || ''}
                </span>
                {total > 0 && (
                  <span className="side-progress" aria-hidden="true">
                    <span style={{ transform: `scaleX(${done / total})` }} />
                  </span>
                )}
                <span className="sr-only">
                  {[`${open.length} open`, late && 'overdue', total > 0 && `${done} of ${total} done`, current && 'current project'].filter(Boolean).join(', ')}
                </span>
              </button>
              <button
                type="button"
                className="side-pin"
                aria-pressed={pinned}
                aria-label={`Pin ${c.name} as the current project`}
                title={pinned ? 'Unpin' : 'Pin as the current project'}
                onClick={() => onPin(pinned ? null : c.id)}
              >
                <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
                  <path d={STAR} fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                </svg>
              </button>
            </li>
          )
        })}
      </ul>

      <AddForms onAddCategory={props.onAddCategory} inputRef={props.inputRef} placeholder="New category" />

      <div className="side-foot">
        <ThemeToggle theme={props.theme} onToggle={props.onToggleTheme} />
        <button type="button" className="ghost" onClick={props.onRequestHelp} aria-label="Keyboard shortcuts">
          ?
        </button>
        <button type="button" className="ghost" onClick={logout}>
          Log out
        </button>
      </div>
    </nav>
  )
}
