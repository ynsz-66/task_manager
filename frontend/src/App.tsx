import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
// First: the base styles, so the components' own CSS files (e.g. Sidebar.css) come after and win at equal specificity.
import './App.css'
import type { Category } from './types'
import { DEFAULT_CATEGORY_NAME } from './constants'
import { clearedCategoryIds, clearedDoneIds, useBoard } from './hooks/useBoard'
import { useHideOnScroll } from './hooks/useHideOnScroll'
import { useMediaQuery } from './hooks/useMediaQuery'
import { usePreferences } from './hooks/usePreferences'
import { AddForms } from './components/AddForms'
import { Board } from './components/Board'
import { ConfirmDialog } from './components/ConfirmDialog'
import { Modal } from './components/Modal'
import { ShortcutsHelp } from './components/ShortcutsHelp'
import { Dashboard } from './components/Dashboard'
import { Sidebar, SidebarIcon, ThemeToggle } from './components/Sidebar'
import { currentProject, planRows } from './planning'
import { UndoToast } from './components/UndoToast'
import { logout } from './auth/session'

/** Room for the sidebar beside the board (App.css switches to one column below 40rem). */
const WIDE = '(min-width: 40.0625rem)'

function App() {
  const { theme, toggleTheme, showDashboard, toggleDashboard, focusId, setFocus, showSidebar, toggleSidebar, pinnedId, setPinned } = usePreferences()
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
  const wide = useMediaQuery(WIDE)
  // Focus mode is about the one project: no sidebar, no dashboard, whatever the preferences say (they are kept).
  const inFocus = focusId != null && categories.some((c) => c.id === focusId)
  // The sidebar needs a wide screen; otherwise the header holds the same controls.
  const sidebarShown = showSidebar && !inFocus && wide
  const currentId = useMemo(() => currentProject(planRows(tasks, categories).rows, categories, pinnedId), [tasks, categories, pinnedId])

  // A pinned category that was deleted: forget the pin (once the categories are loaded).
  useEffect(() => {
    if (pinnedId && categories.length > 0 && !categories.some((c) => c.id === pinnedId)) setPinned(null)
  }, [pinnedId, categories, setPinned])

  // Layout changes morph: the browser animates each column from its old box to its new one, the sidebar slides
  // in and out on its left edge (App.css ::view-transition). Without the API the change is immediate.
  function morph(update: () => void) {
    if (!('startViewTransition' in document)) return update()
    return document.startViewTransition(() => flushSync(update))
  }

  // From one category to another, the column slides toward the picked one's side (data-slide, read by App.css).
  function changeFocus(id: string | null) {
    const from = categories.findIndex((c) => c.id === focusId)
    const to = categories.findIndex((c) => c.id === id)
    const root = document.documentElement
    if (from !== -1 && to !== -1 && from !== to && 'startViewTransition' in document) root.dataset.slide = to > from ? 'next' : 'prev'
    morph(() => setFocus(id))?.finished.finally(() => delete root.dataset.slide)
  }

  // Only where the sidebar can show: in focus mode or on a narrow screen it would flip a preference with nothing visible.
  function toggleSidebarMorph() {
    if (wide && !inFocus) morph(toggleSidebar)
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
      <div className="shell" data-sidebar={sidebarShown || undefined}>
        {sidebarShown && (
          <Sidebar
            tasks={tasks}
            categories={categories}
            showDashboard={showDashboard}
            onToggleDashboard={toggleDashboard}
            onFocus={changeFocus}
            currentId={currentId}
            pinnedId={pinnedId}
            onPin={setPinned}
            onAddCategory={board.addCategory}
            inputRef={categoryInputRef}
            theme={theme}
            onToggleTheme={toggleTheme}
            onRequestHelp={() => setShowHelp(true)}
            onHide={toggleSidebarMorph}
          />
        )}
        <div className="main">
          {/* Without the sidebar, one translucent bar on top of the board: hides while scrolling down, comes back on scroll up. */}
          {!sidebarShown && (
            <header ref={headerRef} className={headerHidden ? 'top hidden' : 'top'}>
              <div className="top-row">
                <div className="top-title">
                  {wide && !inFocus && (
                    <button type="button" className="icon-button" onClick={toggleSidebarMorph} aria-label="Show the sidebar" title="Show the sidebar ( [ )">
                      <SidebarIcon />
                    </button>
                  )}
                  <h1>Tasks</h1>
                </div>
                <div className="prefs">
                  {!inFocus && (
                    <button type="button" className="ghost" onClick={toggleDashboard} aria-pressed={showDashboard}>
                      Dashboard
                    </button>
                  )}
                  <button type="button" className="ghost" onClick={() => setShowHelp(true)} aria-label="Keyboard shortcuts">
                    ?
                  </button>
                  <ThemeToggle theme={theme} onToggle={toggleTheme} />
                  <button type="button" className="ghost" onClick={logout}>
                    Log out
                  </button>
                </div>
              </div>
              <AddForms onAddCategory={board.addCategory} inputRef={categoryInputRef} />
            </header>
          )}

          {showDashboard && !inFocus && (
            <Dashboard
              tasks={tasks}
              categories={categories}
              onSelectTask={(id) => {
                // The jump scrolls, which would bring the header back over the task: hidden like after a board key.
                hideHeaderRef.current?.()
                selectTaskRef.current?.(id)
              }}
              onFocus={changeFocus}
              currentId={currentId}
            />
          )}

          <Board
            board={board}
            onRequestDeleteCategory={requestDeleteCategory}
            onRequestClearDone={() => setConfirmClearDone(true)}
            onRequestClearCategory={(id) => setCategoryToClear(categories.find((c) => c.id === id) ?? null)}
            onRequestHelp={() => setShowHelp(true)}
            onRequestStats={toggleDashboard}
            onRequestSidebar={toggleSidebarMorph}
            // The field is in the sidebar or in the header (which reveals itself while its field has the focus).
            onRequestNewCategory={() => categoryInputRef.current?.focus()}
            onToggleTheme={toggleTheme}
            focusId={focusId}
            onFocus={changeFocus}
            selectRef={selectTaskRef}
          />
        </div>
      </div>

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
