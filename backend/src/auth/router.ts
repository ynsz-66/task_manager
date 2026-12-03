import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Router, type CookieOptions, type Request, type Response } from 'express'
import type { Types } from 'mongoose'
import { log, logError } from '../logger.ts'
import { SessionModel, UserModel } from './models.ts'
import { hashPassword, verifyPassword } from './password.ts'
import { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS, generateRefreshToken, hashRefreshToken, signAccessToken } from './tokens.ts'

export const ACCESS_COOKIE = 'access_token'
const REFRESH_COOKIE = 'refresh_token'
const MAX_ATTEMPTS = 3
const LOCK_MS = 15 * 60 * 1000
const FAILURE_DELAY_MS = 2000
const USERNAME_MAX = 64
const PASSWORD_MAX = 256

// Verified against when the user is unknown or locked, so every failure costs the same scrypt time.
const dummyHash = hashPassword(randomBytes(16).toString('hex'))

const baseCookie: CookieOptions = { httpOnly: true, secure: true, sameSite: 'strict' }
const accessCookie: CookieOptions = { ...baseCookie, path: '/api' }
const refreshCookie: CookieOptions = { ...baseCookie, path: '/api/auth' } // sent to /refresh-token and /logout (revocation), nowhere else

/** Reads one cookie from the raw header (no cookie-parser dependency). */
export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.get('cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key !== name) continue
    try {
      return decodeURIComponent(value.join('='))
    } catch {
      return undefined // malformed encoding: same as no cookie
    }
  }
  return undefined
}

function clearCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, accessCookie)
  res.clearCookie(REFRESH_COOKIE, refreshCookie)
}

async function startSession(res: Response, userId: Types.ObjectId, secret: string) {
  const refreshToken = generateRefreshToken()
  await SessionModel.create({
    tokenHash: hashRefreshToken(refreshToken),
    userId,
    expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
  })
  res.cookie(ACCESS_COOKIE, signAccessToken(userId.toString(), secret), { ...accessCookie, maxAge: ACCESS_TTL_SECONDS * 1000 })
  res.cookie(REFRESH_COOKIE, refreshToken, { ...refreshCookie, maxAge: REFRESH_TTL_SECONDS * 1000 })
}

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

export function createAuthRouter(secret: string) {
  const router = Router()

  router.post('/login', async (req, res) => {
    const { username, password } = req.body ?? {}
    // Strings only: an object such as { "$ne": null } never reaches the Mongo query.
    if (!isBoundedString(username, USERNAME_MAX) || !isBoundedString(password, PASSWORD_MAX)) {
      res.status(400).json({ error: 'username and password are required' })
      return
    }
    try {
      const now = new Date()
      // Atomically counts the attempt and locks on the last one, before the password is checked:
      // parallel requests can't test more than MAX_ATTEMPTS passwords, and a crash can't lose the lock.
      const user = await UserModel.findOneAndUpdate(
        { username, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
        [
          // Not locked but already at the maximum: the lock has expired, the count starts again.
          { $set: { failedAttempts: { $cond: [{ $gte: ['$failedAttempts', MAX_ATTEMPTS] }, 1, { $add: [{ $ifNull: ['$failedAttempts', 0] }, 1] }] } } },
          { $set: { lockedUntil: { $cond: [{ $gte: ['$failedAttempts', MAX_ATTEMPTS] }, new Date(now.getTime() + LOCK_MS), null] } } },
        ],
        { returnDocument: 'after', updatePipeline: true },
      )
      const valid = await verifyPassword(password, user?.passwordHash ?? await dummyHash)
      if (user && valid) {
        await UserModel.updateOne({ _id: user._id }, { failedAttempts: 0, lockedUntil: null })
        await startSession(res, user._id, secret)
        log('INFO', 'logged in')
        res.status(200).json({ username: user.username })
        return
      }
      const reason = !user ? 'unknown user or locked account' : user.lockedUntil ? 'wrong password, account now locked' : 'wrong password'
      log('WARN', `login failed: ${reason}`)
      // Same delay and answer whether the user is unknown, locked or the password is wrong.
      await sleep(FAILURE_DELAY_MS)
      res.status(401).json({ error: 'invalid credentials' })
    } catch (err) {
      logError(err)
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/refresh-token', async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE)
    try {
      // findOneAndDelete = rotation: a refresh token works only once.
      const session = token
        ? await SessionModel.findOneAndDelete({ tokenHash: hashRefreshToken(token), expiresAt: { $gt: new Date() } })
        : null
      const user = session && await UserModel.findById(session.userId)
      if (!user) {
        clearCookies(res)
        res.status(401).json({ error: 'unauthorized' })
        return
      }
      await startSession(res, user._id, secret)
      res.status(200).json({ username: user.username })
    } catch (err) {
      logError(err)
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/logout', async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE)
    try {
      if (token) {
        const { deletedCount } = await SessionModel.deleteOne({ tokenHash: hashRefreshToken(token) })
        if (deletedCount > 0) log('INFO', 'logged out')
      }
      clearCookies(res)
      res.status(204).end()
    } catch (err) {
      logError(err)
      res.status(500).json({ error: 'internal error' })
    }
  })

  return router
}
