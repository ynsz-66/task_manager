import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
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

  // Focus mode morphs: the browser animates each column from its old box to its new one (App.css ::view-transition).
  // From one category to another, the column slides toward the picked one's side (data-slide, read by App.css).
  function changeFocus(id: string | null) {
    if (!('startViewTransition' in document)) return setFocus(id)
    const from = categories.findIndex((c) => c.id === focusId)
    const to = categories.findIndex((c) => c.id === id)
    const root = document.documentElement
    if (from !== -1 && to !== -1 && from !== to) root.dataset.slide = to > from ? 'next' : 'prev'
    const transition = document.startViewTransition(() => flushSync(() => setFocus(id)))
    transition.finished.finally(() => delete root.dataset.slide)
  }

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
            <button
              type="button"
              className="ghost theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {/* The icon shows the mode a click leads to: sun in dark mode, moon in light mode. */}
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
          onFocus={changeFocus}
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
        onFocus={changeFocus}
        selectRef={selectTaskRef}
      />

      {/* Always mounted, so screen readers announce the toast when it appears. */}
      <div className="toast-region" role="status">
        {board.deletedTask && (
          <UndoToast key={board.deletedTask.id} title={board.deletedTask.title} count={board.deletedCount} onUndo={board.undoDelete} />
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
