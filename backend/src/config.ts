import { randomBytes } from 'node:crypto'
import { MAX_COMMIT_BYTES, MAX_FILE_BYTES, MAX_FILES_PER_COMMIT } from '@shared/rules'
import type { AppConfig } from '@shared/types'

const env = process.env

const isProduction = env.NODE_ENV === 'production'
const githubConfigured = Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET)

function parseBool(v: string | undefined): boolean | undefined {
  if (v === undefined || v === '') return undefined
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())
}

let sessionSecret = env.SESSION_SECRET ?? ''
if (!sessionSecret || sessionSecret === 'change-me-to-a-long-random-string') {
  if (isProduction) {
    throw new Error('SESSION_SECRET must be set to a long random value in production.')
  }
  sessionSecret = randomBytes(48).toString('hex')
  console.warn('[config] SESSION_SECRET not set — using a random secret (sessions reset on restart).')
}
if (sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must be at least 32 characters.')
}

const appUrl = (env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, '')

export const config = {
  port: Number(env.PORT ?? 4000),
  isProduction,
  appUrl,
  trustProxy: parseBool(env.TRUST_PROXY) ?? false,
  sessionSecret,
  sessionTtlMs: Number(env.SESSION_TTL_HOURS ?? 8) * 60 * 60 * 1000,
  github: {
    configured: githubConfigured,
    clientId: env.GITHUB_CLIENT_ID ?? '',
    clientSecret: env.GITHUB_CLIENT_SECRET ?? '',
    scopes: env.GITHUB_SCOPES ?? 'repo read:user',
    callbackUrl: `${appUrl}/api/auth/github/callback`,
  },
  demoMode: parseBool(env.DEMO_MODE) ?? (!githubConfigured && !isProduction),
  branchPrefix: env.BRANCH_PREFIX ?? 'feature-',
  defaultBaseBranch: env.DEFAULT_BASE_BRANCH ?? 'release',
  protectedBranches: (env.PROTECTED_BRANCHES ?? 'main,master,release')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  /** GitHub usernames allowed to sign in (lower-case). Empty = anyone with a GitHub account. */
  allowedUsers: (env.ALLOWED_GITHUB_USERS ?? '')
    .split(/[\s,]+/)
    .map((s) => s.trim().replace(/^@/, '').toLowerCase())
    .filter(Boolean),
}

export function publicConfig(): AppConfig {
  return {
    provider: config.github.configured ? 'github' : 'demo',
    demoMode: config.demoMode,
    githubConfigured: config.github.configured,
    branchPrefix: config.branchPrefix,
    defaultBaseBranch: config.defaultBaseBranch,
    protectedBranches: config.protectedBranches,
    limits: {
      maxFileBytes: MAX_FILE_BYTES,
      maxCommitBytes: MAX_COMMIT_BYTES,
      maxFilesPerCommit: MAX_FILES_PER_COMMIT,
    },
  }
}
