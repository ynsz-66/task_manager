import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it, vi } from 'vitest'
import { installAuthInterceptor, onSessionEnd } from './session'

/** Fake server: `statuses[url]` lists the statuses returned on each call, the last one repeats. */
function client(statuses: Record<string, number[]>) {
  const calls: string[] = []
  const instance = axios.create({
    adapter: async (config: InternalAxiosRequestConfig) => {
      const url = config.url ?? ''
      calls.push(url)
      const list = statuses[url]
      const status = list.length > 1 ? list.shift()! : list[0]
      const response = { data: {}, status, statusText: '', headers: {}, config } as AxiosResponse
      if (status >= 400) throw new AxiosError('fail', undefined, config, null, response)
      return response
    },
  })
  installAuthInterceptor(instance)
  return { instance, calls }
}

describe('auth interceptor', () => {
  it('refreshes once then replays the request', async () => {
    const { instance, calls } = client({ '/tasks': [401, 200], '/auth/refresh-token': [200] })
    await expect(instance.get('/tasks')).resolves.toMatchObject({ status: 200 })
    expect(calls).toEqual(['/tasks', '/auth/refresh-token', '/tasks'])
  })

  it('ends the session when the refresh fails', async () => {
    const ended = vi.fn()
    const unsubscribe = onSessionEnd(ended)
    const { instance, calls } = client({ '/tasks': [401], '/auth/refresh-token': [401] })
    await expect(instance.get('/tasks')).rejects.toMatchObject({ response: { status: 401 } })
    expect(calls).toEqual(['/tasks', '/auth/refresh-token'])
    expect(ended).toHaveBeenCalledOnce()
    unsubscribe()
  })

  it('does not refresh on auth routes', async () => {
    const { instance, calls } = client({ '/auth/login': [401] })
    await expect(instance.post('/auth/login')).rejects.toBeInstanceOf(AxiosError)
    expect(calls).toEqual(['/auth/login'])
  })

  it('shares one refresh between parallel 401s', async () => {
    const { instance, calls } = client({ '/a': [401, 200], '/b': [401, 200], '/auth/refresh-token': [200] })
    await Promise.all([instance.get('/a'), instance.get('/b')])
    expect(calls.filter((url) => url === '/auth/refresh-token')).toHaveLength(1)
  })
})
