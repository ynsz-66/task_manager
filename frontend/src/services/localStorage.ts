const THEME_KEY = 'theme'

export type Theme = 'light' | 'dark'

export function loadTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Storage unavailable: the theme stays valid for the session.
  }
}

const DASHBOARD_KEY = 'dashboard'

/** Dashboard strip visibility; shown unless the user hid it. */
export function loadDashboard(): boolean {
  try {
    return localStorage.getItem(DASHBOARD_KEY) !== 'hidden'
  } catch {
    return true
  }
}

export function saveDashboard(shown: boolean) {
  try {
    localStorage.setItem(DASHBOARD_KEY, shown ? 'shown' : 'hidden')
  } catch {
    // Storage unavailable: the choice stays valid for the session.
  }
}
