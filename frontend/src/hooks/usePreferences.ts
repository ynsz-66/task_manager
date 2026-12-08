import { useEffect, useState } from 'react'
import { loadDashboard, loadFocus, loadTheme, saveDashboard, saveFocus, saveTheme, type Theme } from '../services/localStorage'

export function usePreferences() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [showDashboard, setShowDashboard] = useState(loadDashboard)
  const [focusId, setFocusId] = useState(loadFocus)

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

  return { theme, toggleTheme, showDashboard, toggleDashboard, focusId, setFocus }
}
