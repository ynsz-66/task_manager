import { useEffect, useState, type ReactNode } from 'react'
import { Login } from './Login'
import { onSessionEnd, refreshSession } from './session'

/** Renders the app only with a valid session; a refresh at startup restores it from the cookie. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'in' | 'out'>('checking')

  useEffect(() => {
    refreshSession().then((ok) => setStatus(ok ? 'in' : 'out'))
    return onSessionEnd(() => setStatus('out'))
  }, [])

  if (status === 'checking') return null
  if (status === 'out') return <Login onLoggedIn={() => setStatus('in')} />
  return children
}
