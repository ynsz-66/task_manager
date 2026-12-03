import express, { type ErrorRequestHandler } from 'express'
import { requireAuth } from './auth/requireAuth.ts'
import { createAuthRouter } from './auth/router.ts'
import { logError, logFailures } from './logger.ts'
import { categoriesRouter } from './routes/categories.ts'
import { statsRouter } from './routes/stats.ts'
import { tasksRouter } from './routes/tasks.ts'

// express.json() throws a SyntaxError if the body isn't valid JSON.
const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'invalid JSON' })
    return
  }
  // Client errors from Express (body too large, malformed URL) carry their own 4xx status.
  if (err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: 'invalid request' })
    return
  }
  logError(err)
  res.status(500).json({ error: 'internal error' })
}

// apiToken: machine access ("Authorization: Bearer <apiToken>", e.g. MCP). authSecret: signs the access cookies.
export function createApp(apiToken: string, authSecret: string) {
  const app = express()

  app.use(logFailures)
  app.use(express.json())
  // Public: login, logout and refresh-token. Everything else under /api requires auth.
  app.use('/api/auth', createAuthRouter(authSecret))
  app.use('/api', requireAuth(apiToken, authSecret))
  app.use('/api/categories', categoriesRouter)
  app.use('/api/tasks', tasksRouter)
  app.use('/api/stats', statsRouter)
  app.use(errorHandler)

  return app
}
