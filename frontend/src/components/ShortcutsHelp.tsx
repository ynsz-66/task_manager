import { useModalDialog } from '../hooks/useModalDialog'

const SHORTCUTS: [keys: string[], action: string][] = [
  [['h', 'l'], 'Previous / next column (category in focus mode)'],
  [['1', '…', '9'], 'Jump to a column'],
  [['j', 'k'], 'Next / previous task'],
  [['gg', 'G'], 'First / last task'],
  [['x'], 'Check / uncheck'],
  [['o'], 'New task in the column'],
  [['a'], 'New subtask'],
  [['i', 'Enter'], 'Edit the title'],
  [['⌥1', '…', '⌥6'], 'While editing: no flag, yellow, blue, red, green, purple'],
  [['r'], 'Rename the category'],
  [['dd'], 'Delete'],
  [['V'], 'Select several tasks (j / k), then d deletes them'],
  [['u'], 'Undo the delete'],
  [['J', 'K'], 'Move down / up'],
  [['H', 'L'], 'Move to the previous / next column'],
  [['⌃H', '⌃L'], 'Move the category left / right (Ctrl)'],
  [['>', '<'], 'Nest under the task above / take out one level'],
  [['f'], 'Focus on the category / back to the board'],
  [['Space Space'], 'Focus a category'],
  [['c'], 'New category'],
  [['s'], 'Show/hide dashboard'],
  [['['], 'Show/hide sidebar'],
  [['⌘K'], 'Command palette (Ctrl+K)'],
  [['Esc'], 'Clear the selection, then leave focus'],
]

// Keyboard shortcuts pop-up (native <dialog>, same pattern and styles as Modal).
export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  const ref = useModalDialog()

  return (
    <dialog
      ref={ref}
      className="confirm shortcuts"
      aria-labelledby="shortcuts-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="confirm-body">
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <dl>
          {SHORTCUTS.map(([keys, action]) => (
            <div key={action}>
              <dt>
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
        <div className="confirm-actions">
          <button type="button" onClick={onClose} autoFocus>
            OK
          </button>
        </div>
      </div>
    </dialog>
  )
}
