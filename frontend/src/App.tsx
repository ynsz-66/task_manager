import { useRef, useState } from 'react'
import type { Category } from './types'
import { DEFAULT_CATEGORY_NAME } from './constants'
import { clearedCategoryIds, clearedDoneIds, useBoard } from './hooks/useBoard'
import { useHideOnScroll } from './hooks/useHideOnScroll'
import { usePreferences } from './hooks/usePreferences'
import { AddForms } from './components/AddForms'
import { Board } from './components/Board'
import { ConfirmDialog } from './components/ConfirmDialog'
import { Modal } from './components/Modal'
import { ShortcutsHelp } from './components/ShortcutsHelp'
import { Dashboard } from './components/Dashboard'
import { UndoToast } from './components/UndoToast'
import { logout } from './auth/session'
import './App.css'

function App() {
  const { theme, toggleTheme, showDashboard, toggleDashboard, focusId, setFocus } = usePreferences()
  const board = useBoard()
  const { tasks, categories, error } = board
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null)
  const [confirmClearDone, setConfirmClearDone] = useState(false)
  const [categoryToClear, setCategoryToClear] = useState<Category | null>(null)
  const [showHelp, setShowHelp] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const categoryInputRef = useRef<HTMLInputElement>(null)
  const selectTaskRef = useRef<((id: string) => void) | null>(null)
  const hideHeaderRef = useRef<(() => void) | null>(null)
  const headerHidden = useHideOnScroll(headerRef, hideHeaderRef)

  // Confirm only if the category has tasks (they will be moved to Other).
  function requestDeleteCategory(id: string) {
    const category = categories.find((c) => c.id === id)
    if (!category) return
    if (tasks.some((t) => t.category === id && !t.done)) setCategoryToDelete(category)
    else board.deleteCategory(id)
  }

  const doneCount = clearedDoneIds(tasks).size
  const clearCount = categoryToClear ? clearedCategoryIds(tasks, categoryToClear.id).size : 0
  const categoryTaskCount = categoryToDelete ? tasks.filter((t) => t.category === categoryToDelete.id).length : 0

  return (
    <>
      {/* One translucent bar on top of the board: hides while scrolling down, comes back on scroll up. */}
      <header ref={headerRef} className={headerHidden ? 'top hidden' : 'top'}>
        <div className="top-row">
          <h1>Tasks</h1>
          <div className="prefs">
            <button type="button" className="ghost" onClick={toggleDashboard} aria-pressed={showDashboard}>
              Dashboard
            </button>
            <button type="button" className="ghost" onClick={() => setShowHelp(true)} aria-label="Keyboard shortcuts">
              ?
            </button>
            <button type="button" className="ghost" onClick={toggleTheme}>
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button type="button" className="ghost" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
        <AddForms onAddCategory={board.addCategory} inputRef={categoryInputRef} />
      </header>

      {showDashboard && (
        <Dashboard
          tasks={tasks}
          categories={categories}
          onSelectTask={(id) => {
            // The jump scrolls, which would bring the header back over the task: hidden like after a board key.
            hideHeaderRef.current?.()
            selectTaskRef.current?.(id)
          }}
        />
      )}

      <Board
        board={board}
        onRequestDeleteCategory={requestDeleteCategory}
        onRequestClearDone={() => setConfirmClearDone(true)}
        onRequestClearCategory={(id) => setCategoryToClear(categories.find((c) => c.id === id) ?? null)}
        onRequestHelp={() => setShowHelp(true)}
        onRequestStats={toggleDashboard}
        // The header reveals itself while its field has the focus (.top:focus-within).
        onRequestNewCategory={() => categoryInputRef.current?.focus()}
        onToggleTheme={toggleTheme}
        focusId={focusId}
        onFocus={setFocus}
        selectRef={selectTaskRef}
      />

      {/* Always mounted, so screen readers announce the toast when it appears. */}
      <div className="toast-region" role="status">
        {board.deletedTask && (
          <UndoToast key={board.deletedTask.id} title={board.deletedTask.title} onUndo={board.undoDelete} />
        )}
      </div>

      {categoryToDelete && (
        <ConfirmDialog
          title={`Delete “${categoryToDelete.name}”?`}
          confirmLabel="Delete"
          onConfirm={() => {
            board.deleteCategory(categoryToDelete.id)
            setCategoryToDelete(null)
          }}
          onCancel={() => setCategoryToDelete(null)}
        >
          {categoryTaskCount === 1 ? 'Its task will be moved' : `Its ${categoryTaskCount} tasks will be moved`} to{' '}
          <strong>{DEFAULT_CATEGORY_NAME}</strong>.
        </ConfirmDialog>
      )}

      {showHelp && <ShortcutsHelp onClose={() => setShowHelp(false)} />}

      {error && (
        <Modal key={error} title="Oops" onClose={board.clearError}>
          {error}
        </Modal>
      )}

      {confirmClearDone && (
        <ConfirmDialog
          title={doneCount === 1 ? 'Delete the task in Done?' : `Delete the ${doneCount} tasks in Done?`}
          confirmLabel="Delete all"
          onConfirm={() => {
            board.clearDone()
            setConfirmClearDone(false)
          }}
          onCancel={() => setConfirmClearDone(false)}
        >
          Subtasks are deleted too, even unchecked ones. This can’t be undone.
        </ConfirmDialog>
      )}

      {categoryToClear && (
        <ConfirmDialog
          title={`Delete the ${clearCount === 1 ? 'task' : `${clearCount} tasks`} in “${categoryToClear.name}”?`}
          confirmLabel="Delete all"
          onConfirm={() => {
            board.clearCategory(categoryToClear.id)
            setCategoryToClear(null)
          }}
          onCancel={() => setCategoryToClear(null)}
        >
          Subtasks are deleted too, even checked ones. Tasks in the Done column are kept. This can’t be undone.
        </ConfirmDialog>
      )}
    </>
  )
}

export default App
