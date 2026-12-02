import { useEffect, useState } from 'react'
import { loadDashboard, loadTheme, saveDashboard, saveTheme, type Theme } from '../services/localStorage'

export function usePreferences() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [showDashboard, setShowDashboard] = useState(loadDashboard)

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

  return { theme, toggleTheme, showDashboard, toggleDashboard }
}
