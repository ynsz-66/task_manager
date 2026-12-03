import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { test, type TestContext } from 'node:test'
import express from 'express'
import { createApp } from './app.ts'
import { log, logError, logFailures } from './logger.ts'

function captureLogs(t: TestContext) {
  const lines: string[] = []
  t.mock.method(console, 'log', (line: string) => lines.push(line))
  t.mock.method(console, 'error', (line: string) => lines.push(line))
  return lines
}

test('log: time, level, message', (t) => {
  const lines = captureLogs(t)
  log('INFO', 'created task')
  assert.match(lines[0], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z INFO  created task$/)
})

test('logError: type, code and stack, never the message', (t) => {
  const lines = captureLogs(t)
  logError(Object.assign(new Error('dup key: { name: "private name" }\nprivate line'), { code: 11000 }))
  assert.match(lines[0], /ERROR Error 11000\n {4}at .*logger\.test\.ts/)
  assert.doesNotMatch(lines[0], /private/)
})

test('requests: failures are logged with their reason, without user content', async (t) => {
  const lines = captureLogs(t)
  const server = createApp('token', 'x'.repeat(32)).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise((resolve) => server.once('listening', resolve))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const post = (path: string, body: string) =>
    fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Connection: 'close' }, body })

  await post('/api/tasks?q=private', '{"title":"private"}')
  await post('/api/auth/login', '{"username":"private"}')
  await post('/api/auth/login', '{private')
  await post('/api/auth/login', JSON.stringify({ username: 'private'.repeat(20_000) }))
  await post('/api/auth/logout', '{}')

  assert.deepEqual(lines.map((line) => line.slice(25)), [
    'WARN  POST /api/tasks 401: unauthorized',
    'WARN  POST /api/auth/login 400: username and password are required',
    'WARN  POST /api/auth/login 400: invalid JSON',
    'WARN  POST /api/auth/login 413: invalid request',
  ])
})

test('requests: one abandoned by the client is logged', async (t) => {
  const lines = captureLogs(t)
  const closed = Promise.withResolvers<void>()
  const app = express().use(logFailures).get('/slow', (_req, res) => void res.on('close', closed.resolve))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address() as AddressInfo

  await assert.rejects(fetch(`http://127.0.0.1:${port}/slow`, { signal: AbortSignal.timeout(200) }))
  await closed.promise

  assert.deepEqual(lines.map((line) => line.slice(25)), ['WARN  GET /slow abandoned by the client'])
})
