import type { RequestHandler } from 'express'

/** One line per event: time (UTC), level, message. Never pass user content (titles, names, usernames) in the message. */
export function log(level: 'INFO' | 'WARN' | 'ERROR', message: string) {
  const line = `${new Date().toISOString()} ${level.padEnd(5)} ${message}`
  if (level === 'INFO') console.log(line)
  else console.error(line)
}

/** Logs the type, code and stack frames, not the message: MongoDB errors quote the stored values in it. */
export function logError(err: unknown) {
  if (!(err instanceof Error)) {
    log('ERROR', 'unknown error')
    return
  }
  // fetch() puts the network code (ECONNREFUSED...) on the cause.
  const { code, cause } = err as Error & { code?: unknown; cause?: { code?: unknown } }
  const frames = (err.stack ?? '').split('\n').filter((line) => /^ {4}at .*:\d+:\d+\)?$/.test(line))
  log('ERROR', [[err.name, code ?? cause?.code].filter(Boolean).join(' '), ...frames].join('\n'))
}

/** Logs every refused (4xx) or failed (5xx) request with the `error` sent to the client, and those the client gave up on. */
export const logFailures: RequestHandler = (req, res, next) => {
  const path = req.originalUrl.split('?')[0]
  const json = res.json.bind(res)
  let reason = ''
  res.json = (body) => {
    if (res.statusCode >= 400) reason = `: ${body.error}`
    return json(body)
  }
  res.on('close', () => {
    if (!res.writableFinished) log('WARN', `${req.method} ${path} abandoned by the client`)
    else if (res.statusCode >= 400) log(res.statusCode >= 500 ? 'ERROR' : 'WARN', `${req.method} ${path} ${res.statusCode}${reason}`)
  })
  next()
}
