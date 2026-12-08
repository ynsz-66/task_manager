import { useState, type FormEvent } from 'react'
import { FLAGS, type Flag, type Task } from '../types'
import type { TaskChanges } from '../services/taskStorage'
import { fromLocalInput, toLocalInput } from '../dueDate'
import { submitOnEnter } from './submitOnEnter'

interface EditFormProps {
  task: Task
  /** Only the fields that changed (never empty: no change cancels). */
  onSave: (changes: TaskChanges) => void
  onCancel: () => void
}

// Swatch order: ⌥1 = no flag, ⌥2…⌥6 = the colors, left to right.
const FLAG_CHOICES = [null, ...FLAGS]

export function EditForm({ task, onSave, onCancel }: EditFormProps) {
  const [title, setTitle] = useState(task.title)
  const initialDue = task.dueDate ? toLocalInput(task.dueDate) : ''
  // `datetime-local` value, '' for no due date.
  const [due, setDue] = useState(initialDue)
  const initialFlag = task.flag ?? null
  const [flag, setFlag] = useState<Flag | null>(initialFlag)

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    const changes: TaskChanges = {
      ...(trimmed !== task.title && { title: trimmed }),
      ...(due !== initialDue && { dueDate: due ? fromLocalInput(due) : null }),
      ...(flag !== initialFlag && { flag }),
    }
    if (Object.keys(changes).length > 0) onSave(changes)
    else onCancel()
  }

  return (
    <form
      className="edit"
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        // ⌥1–6 picks a flag while typing; e.code is the physical key, so it works on AZERTY too.
        const digit = e.altKey && /^(?:Digit|Numpad)([1-6])$/.exec(e.code)
        if (digit) {
          e.preventDefault()
          setFlag(FLAG_CHOICES[Number(digit[1]) - 1])
          return
        }
        if (e.key !== 'Escape') return
        // Keeps the board from also clearing the selection (Escape on a button).
        e.preventDefault()
        onCancel()
      }}
    >
      <textarea
        rows={1}
        value={title}
        onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
        onKeyDown={submitOnEnter}
        aria-label="Edit the task"
        autoFocus
      />
      <div className="edit-due">
        <input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
        {due && (
          <button type="button" className="ghost" onClick={() => setDue('')}>
            No due date
          </button>
        )}
      </div>
      <fieldset className="edit-flag">
        <legend>Flag ⌥1–6</legend>
        {FLAG_CHOICES.map((color, i) => (
          <input
            key={color ?? 'none'}
            type="radio"
            name={`flag-${task.id}`}
            className="swatch"
            data-flag={color ?? undefined}
            checked={flag === color}
            onChange={() => setFlag(color)}
            aria-label={color ? `Flag ${color}` : 'No flag'}
            title={`${color ? color[0].toUpperCase() + color.slice(1) : 'No flag'} (⌥${i + 1})`}
          />
        ))}
      </fieldset>
      <div className="edit-actions">
        <button type="submit">Save</button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
