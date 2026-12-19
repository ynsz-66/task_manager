import { useEffect, useState } from 'react'
import { loadDashboard, loadFocus, loadPinned, loadSidebar, loadTheme, saveDashboard, saveFocus, savePinned, saveSidebar, saveTheme, type Theme } from '../services/localStorage'

export function usePreferences() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [showDashboard, setShowDashboard] = useState(loadDashboard)
  const [focusId, setFocusId] = useState(loadFocus)
  const [showSidebar, setShowSidebar] = useState(loadSidebar)
  const [pinnedId, setPinnedId] = useState(loadPinned)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    saveTheme(next)
    setTheme(next)
  }

  function toggleDashboard() {
    saveDashboard(!showDashboard)
    setShowDashboard(!showDashboard)
  }

  /** Shows one category alone (focus mode), or the whole board with null. */
  function setFocus(id: string | null) {
    saveFocus(id)
    setFocusId(id)
  }

  function toggleSidebar() {
    saveSidebar(!showSidebar)
    setShowSidebar(!showSidebar)
  }

  /** Pins a category as the current project, or null to let it be derived. */
  function setPinned(id: string | null) {
    savePinned(id)
    setPinnedId(id)
  }

  return { theme, toggleTheme, showDashboard, toggleDashboard, focusId, setFocus, showSidebar, toggleSidebar, pinnedId, setPinned }
}
