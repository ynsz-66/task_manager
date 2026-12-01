import { createHash, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'
import { ACCESS_COOKIE, readCookie } from './router.ts'
import { verifyAccessToken } from './tokens.ts'

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

/** Lets through machine clients (`Authorization: Bearer <apiToken>`, e.g. MCP) or a logged-in browser (access cookie). */
export function requireAuth(apiToken: string, secret: string): RequestHandler {
  const expected = digest(`Bearer ${apiToken}`)
  return (req, res, next) => {
    const header = req.get('authorization')
    // Digests have the same length, so timingSafeEqual never throws.
    const ok = header !== undefined
      ? timingSafeEqual(digest(header), expected)
      : verifyAccessToken(readCookie(req, ACCESS_COOKIE) ?? '', secret) !== null
    if (!ok) {
      res.status(401).json({ error: 'unauthorized' })
      return
    }
    next()
  }
}
