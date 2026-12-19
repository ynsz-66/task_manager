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

const FOCUS_KEY = 'focus'

/** Category shown alone (focus mode), or null for the whole board. */
export function loadFocus(): string | null {
  try {
    return localStorage.getItem(FOCUS_KEY)
  } catch {
    return null
  }
}

export function saveFocus(id: string | null) {
  try {
    if (id) localStorage.setItem(FOCUS_KEY, id)
    else localStorage.removeItem(FOCUS_KEY)
  } catch {
    // Storage unavailable: the choice stays valid for the session.
  }
}

const SIDEBAR_KEY = 'sidebar'

/** Sidebar visibility; shown unless the user hid it. */
export function loadSidebar(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'hidden'
  } catch {
    return true
  }
}

export function saveSidebar(shown: boolean) {
  try {
    localStorage.setItem(SIDEBAR_KEY, shown ? 'shown' : 'hidden')
  } catch {
    // Storage unavailable: the choice stays valid for the session.
  }
}

const PINNED_KEY = 'currentProject'

/** Category pinned as the current project, or null to derive it. */
export function loadPinned(): string | null {
  try {
    return localStorage.getItem(PINNED_KEY)
  } catch {
    return null
  }
}

export function savePinned(id: string | null) {
  try {
    if (id) localStorage.setItem(PINNED_KEY, id)
    else localStorage.removeItem(PINNED_KEY)
  } catch {
    // Storage unavailable: the choice stays valid for the session.
  }
}
