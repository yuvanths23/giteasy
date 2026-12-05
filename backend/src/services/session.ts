import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import type { User } from '@shared/types'
import { config } from '../config.js'

/**
 * Stateless sessions.
 *
 * The server keeps no session store and no database. The signed-in identity
 * and the provider access token live in an HttpOnly cookie that is encrypted
 * and authenticated with AES-256-GCM. The browser can neither read nor alter
 * it, any server instance holding SESSION_SECRET can serve the user, and a
 * restart signs nobody out.
 */
export interface SessionData {
  user: User
  provider: 'github' | 'demo'
  /** provider access token; only ever exists inside the encrypted cookie */
  token?: string
  /** issued at (ms) — refreshed while the user is active */
  iat: number
  /** first sign-in (ms) — caps the total session lifetime */
  auth: number
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: SessionData
    }
  }
}

export const SESSION_COOKIE = 'gewm.sid'
const OAUTH_COOKIE = 'gewm.oauth'
const MAX_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000
const REFRESH_AFTER_MS = 10 * 60 * 1000

const key = createHash('sha256').update(`session-cookie:${config.sessionSecret}`).digest()

function seal(data: unknown): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const enc = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.')
}

function unseal<T>(value: string | undefined): T | null {
  if (!value) return null
  try {
    const [iv, tag, enc] = value.split('.').map((s) => Buffer.from(s, 'base64url'))
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    return JSON.parse(Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8')) as T
  } catch {
    return null // tampered, or sealed with another secret
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) return undefined
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return undefined
}

const cookieOpts = (maxAge: number, path = '/') => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: config.isProduction,
  path,
  maxAge,
})

function write(res: Response, s: SessionData) {
  res.cookie(SESSION_COOKIE, seal(s), cookieOpts(config.sessionTtlMs))
}

/** Reads the session cookie into req.auth, and slides its expiry while the user is active. */
export function sessionMiddleware(req: Request, res: Response, next: NextFunction) {
  const s = unseal<SessionData>(readCookie(req, SESSION_COOKIE))
  const now = Date.now()
  if (s && s.user && now - s.iat < config.sessionTtlMs && now - s.auth < MAX_LIFETIME_MS) {
    req.auth = s
    if (now - s.iat > REFRESH_AFTER_MS) write(res, { ...s, iat: now })
  }
  next()
}

/** Start a fresh session (on sign-in). Any previous session cookie is replaced. */
export function startSession(res: Response, data: Omit<SessionData, 'iat' | 'auth'>) {
  const now = Date.now()
  write(res, { ...data, iat: now, auth: now })
}

export function endSession(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/' })
}

// ---- OAuth state (CSRF protection for the GitHub callback) --------------------

export function setOAuthState(res: Response, state: string) {
  res.cookie(OAUTH_COOKIE, seal({ state, exp: Date.now() + 10 * 60 * 1000 }), cookieOpts(10 * 60 * 1000, '/api/auth/github'))
}

export function takeOAuthState(req: Request, res: Response): string | null {
  const v = unseal<{ state: string; exp: number }>(readCookie(req, OAUTH_COOKIE))
  res.clearCookie(OAUTH_COOKIE, { path: '/api/auth/github' })
  return v && v.exp > Date.now() ? v.state : null
}
