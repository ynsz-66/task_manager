import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { Router, type CookieOptions, type Request, type Response } from 'express'
import type { Types } from 'mongoose'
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
    if (key === name) return decodeURIComponent(value.join('='))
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
      // Atomically reserves one of the MAX_ATTEMPTS slots: parallel requests can't test more passwords than that.
      const user = await UserModel.findOneAndUpdate(
        { username, failedAttempts: { $lt: MAX_ATTEMPTS }, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
        { $inc: { failedAttempts: 1 } },
        { returnDocument: 'after' },
      )
      const valid = await verifyPassword(password, user?.passwordHash ?? await dummyHash)
      if (user && valid) {
        await UserModel.updateOne({ _id: user._id }, { failedAttempts: 0, lockedUntil: null })
        await startSession(res, user._id, secret)
        res.status(200).json({ username: user.username })
        return
      }
      if (user && user.failedAttempts >= MAX_ATTEMPTS) {
        await UserModel.updateOne({ _id: user._id }, { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MS) })
      }
      // Same delay and answer whether the user is unknown, locked or the password is wrong.
      await sleep(FAILURE_DELAY_MS)
      res.status(401).json({ error: 'invalid credentials' })
    } catch (err) {
      console.error(err)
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
      console.error(err)
      res.status(500).json({ error: 'internal error' })
    }
  })

  router.post('/logout', async (req, res) => {
    const token = readCookie(req, REFRESH_COOKIE)
    try {
      if (token) await SessionModel.deleteOne({ tokenHash: hashRefreshToken(token) })
      clearCookies(res)
      res.status(204).end()
    } catch (err) {
      console.error(err)
      res.status(500).json({ error: 'internal error' })
    }
  })

  return router
}
