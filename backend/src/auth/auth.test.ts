import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Request } from 'express'
import { hashPassword, verifyPassword } from './password.ts'
import { readCookie } from './router.ts'
import { generateRefreshToken, hashRefreshToken, signAccessToken, verifyAccessToken } from './tokens.ts'

const SECRET = 'test-secret'

test('password: hash then verify', async () => {
  const stored = await hashPassword('correct horse')
  assert.equal(await verifyPassword('correct horse', stored), true)
  assert.equal(await verifyPassword('wrong', stored), false)
  assert.notEqual(stored, await hashPassword('correct horse'), 'salt must be random')
})

test('password: malformed stored hash is rejected', async () => {
  assert.equal(await verifyPassword('x', ''), false)
  assert.equal(await verifyPassword('x', 'nocolon'), false)
})

test('access token: valid', () => {
  assert.equal(verifyAccessToken(signAccessToken('user1', SECRET), SECRET), 'user1')
})

test('access token: expired', () => {
  assert.equal(verifyAccessToken(signAccessToken('user1', SECRET, -1), SECRET), null)
})

test('access token: tampered payload, wrong secret, garbage', () => {
  const token = signAccessToken('user1', SECRET)
  const [, signature] = token.split('.')
  const forged = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9999999999 })).toString('base64url')
  assert.equal(verifyAccessToken(`${forged}.${signature}`, SECRET), null)
  assert.equal(verifyAccessToken(token, 'other-secret'), null)
  assert.equal(verifyAccessToken('', SECRET), null)
  assert.equal(verifyAccessToken('a.b.c', SECRET), null)
})

test('refresh token: random and hashed', () => {
  const token = generateRefreshToken()
  assert.notEqual(token, generateRefreshToken())
  assert.match(hashRefreshToken(token), /^[0-9a-f]{64}$/)
  assert.equal(hashRefreshToken(token), hashRefreshToken(token))
})

test('readCookie: a malformed value counts as missing', () => {
  const request = (cookie: string) => ({ get: () => cookie }) as unknown as Request
  assert.equal(readCookie(request('a=1; access_token=x%20y'), 'access_token'), 'x y')
  assert.equal(readCookie(request('access_token=%'), 'access_token'), undefined)
})
