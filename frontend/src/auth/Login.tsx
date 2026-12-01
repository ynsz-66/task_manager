import { useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { login } from './session'

export function Login({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      await login(String(data.get('username')), String(data.get('password')))
      onLoggedIn()
    } catch (err) {
      setError(isAxiosError(err) && err.response?.status === 401 ? 'Invalid credentials' : 'Login failed, try again')
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>Login</h1>
      <label>
        Username <input name="username" autoComplete="username" maxLength={64} required autoFocus />
      </label>
      <label>
        Password <input name="password" type="password" autoComplete="current-password" maxLength={256} required />
      </label>
      <button type="submit" disabled={pending}>
        {pending ? 'Logging in…' : 'Log in'}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
