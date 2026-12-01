import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const ACCESS_TTL_SECONDS = 15 * 60
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60

type AccessPayload = { sub: string, exp: number }

function sign(data: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(data).digest()
}

// Format: "<base64url payload>.<base64url HMAC-SHA256>"
export function signAccessToken(userId: string, secret: string, ttlSeconds = ACCESS_TTL_SECONDS): string {
  const payload: AccessPayload = { sub: userId, exp: Math.floor(Date.now() / 1000) + ttlSeconds }
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${data}.${sign(data, secret).toString('base64url')}`
}

/** Returns the user id, or null if the token is malformed, tampered or expired. */
export function verifyAccessToken(token: string, secret: string): string | null {
  const [data, signature, extra] = token.split('.')
  if (!data || !signature || extra !== undefined) return null
  const expected = sign(data, secret)
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString()) as Partial<AccessPayload>
    if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null
    return payload.exp > Date.now() / 1000 ? payload.sub : null
  } catch {
    return null
  }
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString('base64url')
}

// Only this hash is stored in DB: a DB leak does not leak usable refresh tokens.
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
