import type { CSSProperties } from 'react'
import { UNDO_DELAY_MS } from '../constants'

interface UndoToastProps {
  title: string
  /** Tasks deleted at once (Visual mode): above 1, the toast shows the count instead of the title. */
  count?: number
  onUndo: () => void
}

/** Shown while a deleted task can be restored; the bar under it counts down the delay. */
export function UndoToast({ title, count = 1, onUndo }: UndoToastProps) {
  return (
    <div className="toast" style={{ '--undo-delay': `${UNDO_DELAY_MS}ms` } as CSSProperties}>
      <span className="toast-text">
        Deleted {count > 1 ? `${count} tasks` : <span className="toast-title">“{title}”</span>}
      </span>
      <button type="button" className="toast-undo" onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}
