import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios'
import { api } from '../services/api'

// Self-contained auth client: HttpOnly cookies are set by the backend, nothing is stored here.
const sessionEndListeners = new Set<() => void>()
let refreshing: Promise<boolean> | null = null

/** Called when the session can't be renewed (refresh failed or logout). Returns the unsubscribe function. */
export function onSessionEnd(listener: () => void) {
  sessionEndListeners.add(listener)
  return () => {
    sessionEndListeners.delete(listener)
  }
}

function endSession() {
  sessionEndListeners.forEach((listener) => listener())
}

/** One refresh at a time: the token rotates, so a second parallel call would reuse a dead token. */
export function refreshSession(client: AxiosInstance = api): Promise<boolean> {
  refreshing ??= client
    .post('/auth/refresh-token')
    .then(
      () => true,
      () => false,
    )
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/** On a 401, renews the session once then replays the request; if renewal fails, ends the session. */
export function installAuthInterceptor(client: AxiosInstance) {
  client.interceptors.response.use(undefined, async (error: AxiosError) => {
    const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined
    if (error.response?.status !== 401 || !config || config.retried || config.url?.startsWith('/auth/')) throw error
    config.retried = true
    if (await refreshSession(client)) return client(config)
    endSession()
    throw error
  })
}

installAuthInterceptor(api)

export async function login(username: string, password: string) {
  await api.post('/auth/login', { username, password })
}

export async function logout() {
  // The cookies are cleared server-side; end the local session even if the call fails.
  await api.post('/auth/logout').catch(() => {})
  endSession()
}
