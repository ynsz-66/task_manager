import { useEffect, useRef, useState } from 'react'
import { nextSelection, resolveSelection, type NavColumn, type NavKey, type Selection } from '../keyboardNav'

export type Command =
  | 'toggle'
  | 'add'
  | 'addSubtask'
  | 'edit'
  | 'rename'
  | 'delete'
  | 'deleteRange'
  | 'undo'
  | 'moveDown'
  | 'moveUp'
  | 'moveLeft'
  | 'moveRight'
  | 'moveColumnLeft'
  | 'moveColumnRight'
  | 'indent'
  | 'outdent'
  | 'help'
  | 'stats'
  | 'sidebar'
  | 'newCategory'
  | 'palette'
  | 'focus'
  | 'leaveFocus'
  | 'prevColumn'
  | 'nextColumn'
  | 'categories'

// `e.key`, not `e.code`: the character typed, whatever the keyboard layout.
const COMMANDS: Record<string, Command> = {
  x: 'toggle',
  // Space is a leader key (Neovim style): alone it does nothing.
  '  ': 'categories',
  o: 'add',
  a: 'addSubtask',
  i: 'edit',
  Enter: 'edit',
  r: 'rename',
  dd: 'delete',
  u: 'undo',
  J: 'moveDown',
  K: 'moveUp',
  H: 'moveLeft',
  L: 'moveRight',
  'C-h': 'moveColumnLeft',
  'C-l': 'moveColumnRight',
  '>': 'indent',
  '<': 'outdent',
  '?': 'help',
  s: 'stats',
  '[': 'sidebar',
  c: 'newCategory',
  f: 'focus',
}
const MOTIONS = new Set<string>(['h', 'j', 'k', 'l', 'gg', 'G'])
/** Time allowed between the two keys of `dd` / `gg` / Space Space. */
export const PREFIX_TIMEOUT_MS = 500

/** A field where the keys are text. */
/** A key typed into a text field, not a board key. */
export function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  return target instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit'].includes(target.type)
}

/** Vim-style keys on the whole page: motions move the selection, the other keys go to `onCommand`. */
export function useKeyboardNav(columns: NavColumn[], onCommand: (command: Command, selection: Selection | null) => void) {
  const [stored, setStored] = useState<Selection | null>(null)
  // False after a click: the clicked task is already in view, so its column must not scroll.
  const [follow, setFollow] = useState(true)
  const selection = resolveSelection(columns, stored)
  // Visual mode (V): the task the range starts from; the range runs to the selection, in its column only.
  const [anchor, setAnchor] = useState<Selection | null>(null)
  const range = visualRange(columns, resolveSelection(columns, anchor), selection)
  const pending = useRef<{ key: string; at: number } | null>(null)

  // Re-subscribed on each render so the handler always sees the current columns.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return
      // Cmd+K (Ctrl+K off macOS) opens the palette, even from a field. preventDefault: Firefox's search bar.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onCommand('palette', selection)
        return
      }
      if (e.metaKey || e.altKey || (e.ctrlKey && e.shiftKey)) return
      if (isTyping(e.target)) return
      // Enter / Space keep activating a focused button or checkbox.
      if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof Element && e.target.closest('button, a, input')) return

      // Ctrl keys as Vim writes them: `C-h` (lowercase: Caps Lock).
      let key = e.ctrlKey ? `C-${e.key.toLowerCase()}` : e.key
      if (key === 'V') {
        e.preventDefault()
        setAnchor(anchor || !selection?.task ? null : selection)
        return
      }
      // In Visual mode, one `d` deletes the range (as in Vim).
      if (anchor && key === 'd') {
        e.preventDefault()
        setAnchor(null)
        if (range.length > 0) onCommand('deleteRange', selection)
        return
      }
      const prefix = pending.current
      pending.current = null
      if (prefix?.key === key && Date.now() - prefix.at < PREFIX_TIMEOUT_MS) key += key
      else if (key === 'd' || key === 'g' || key === ' ') {
        // Space would scroll the page.
        e.preventDefault()
        pending.current = { key, at: Date.now() }
        return
      }

      if (key === 'Escape') {
        // A first Escape leaves Visual mode, the next one clears the selection, the last one leaves focus mode.
        if (anchor) return setAnchor(null)
        if (!selection) return onCommand('leaveFocus', null)
        setStored(null)
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        return
      }
      if (MOTIONS.has(key)) {
        e.preventDefault()
        // Back to the top of the page: the column names and the header show (the task's own scroll only brings the task in).
        if (key === 'gg') window.scrollTo({ top: 0 })
        const next = nextSelection(columns, selection, key as NavKey)
        // h / l against the edge: the board may go past it (focus mode's next category).
        if (selection && (key === 'h' || key === 'l') && next?.column === selection.column) {
          return onCommand(key === 'h' ? 'prevColumn' : 'nextColumn', selection)
        }
        // The range stays in one column: leaving it leaves Visual mode.
        if (next?.column !== selection?.column) setAnchor(null)
        setStored(next)
        setFollow(true)
        return
      }
      const command = COMMANDS[key]
      // `e.code` here: on AZERTY the digits need Shift.
      const digit = !(key in COMMANDS) && !e.ctrlKey && /^Digit([1-9])$/.exec(e.code)
      const target = digit && columns[Number(digit[1]) - 1]
      if (target) {
        e.preventDefault()
        if (target.id !== selection?.column) setAnchor(null)
        setStored({ column: target.id, task: null, index: 0 })
        setFollow(true)
        return
      }
      if (!command) return
      e.preventDefault()
      onCommand(command, selection)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return {
    selection,
    /** Ids of the Visual mode range (V), in display order; empty outside Visual mode. */
    range,
    /** Whether the view follows the selection into its column (keys, palette), not after a click. */
    follow,
    /** Select a task by id: `follow` false for a click. */
    selectTask: (id: string, follow = true) => {
      setStored(resolveSelection(columns, { column: '', task: id, index: 0 }))
      setFollow(follow)
    },
    /** Select a column: its first task, or the column itself when empty. */
    selectColumn: (id: string) => {
      setStored({ column: id, task: null, index: 0 })
      setFollow(true)
    },
    /** Keep the row but not the task: the selection goes to whatever task takes its place (checked task leaving). */
    releaseTask: () => setStored(selection && { ...selection, task: null }),
  }
}

/** Tasks from `anchor` to `selection` (both resolved) in display order, when both are tasks of the same column. */
export function visualRange(columns: NavColumn[], anchor: Selection | null, selection: Selection | null): string[] {
  if (!anchor?.task || !selection?.task || anchor.column !== selection.column) return []
  const tasks = columns.find((c) => c.id === selection.column)?.tasks ?? []
  return tasks.slice(Math.min(anchor.index, selection.index), Math.max(anchor.index, selection.index) + 1)
}
