import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { config, publicConfig } from '../config.js'
import { GitHubProvider } from '../providers/github.js'
import { DEMO_USER } from '../providers/mock.js'
import { randomToken, safeEqual } from '../services/crypto.js'
import { endSession, setOAuthState, startSession, takeOAuthState } from '../services/session.js'
import { asyncHandler } from '../middleware/security.js'

export const authRouter = Router()

const authLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false })

authRouter.get('/config', (_req, res) => res.json(publicConfig()))

authRouter.get('/auth/me', (req, res) => {
  if (!req.auth) return res.status(401).json({ error: 'Not signed in.', code: 'UNAUTHENTICATED' })
  res.json({ user: req.auth.user, provider: req.auth.provider })
})

// ---- GitHub OAuth ----------------------------------------------------------
// The user signs in on github.com and approves access. This app never sees or
// stores a Git password; it receives an access token limited to GITHUB_SCOPES.

authRouter.get('/auth/github/login', authLimiter, (_req, res) => {
  if (!config.github.configured) {
    return res.redirect(`${config.appUrl}/login?error=github_not_configured`)
  }
  const state = randomToken(24)
  setOAuthState(res, state)
  const params = new URLSearchParams({
    client_id: config.github.clientId,
    redirect_uri: config.github.callbackUrl,
    scope: config.github.scopes,
    state,
    allow_signup: 'false',
  })
  res.redirect(`https://github.com/login/oauth/authorize?${params}`)
})

authRouter.get(
  '/auth/github/callback',
  authLimiter,
  asyncHandler(async (req, res) => {
    const fail = (reason: string) => res.redirect(`${config.appUrl}/login?error=${encodeURIComponent(reason)}`)
    const { code, state, error } = req.query as Record<string, string | undefined>
    const expected = takeOAuthState(req, res)
    if (error) return fail(error === 'access_denied' ? 'access_denied' : 'oauth_error')
    if (!code || !state || !expected || !safeEqual(state, expected)) return fail('invalid_state')

    let token: string | undefined
    try {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: config.github.clientId,
          client_secret: config.github.clientSecret,
          code,
          redirect_uri: config.github.callbackUrl,
        }),
      })
      const data = (await tokenRes.json()) as { access_token?: string }
      token = data.access_token
    } catch {
      return fail('github_unreachable')
    }
    if (!token) return fail('token_exchange_failed')

    const user = await new GitHubProvider(token).getUser()
    if (config.allowedUsers.length > 0 && !config.allowedUsers.includes(user.login.toLowerCase())) {
      // Not on the list: hand the token straight back to GitHub and keep nothing.
      await revokeGitHubToken(token)
      console.log(`[auth] sign-in refused (not on ALLOWED_GITHUB_USERS): ${user.login}`)
      return fail('not_allowed')
    }
    startSession(res, { user, provider: 'github', token })
    console.log(`[auth] signed in: ${user.login}${user.name ? ` (${user.name})` : ''}`)
    res.redirect(`${config.appUrl}/`)
  }),
)

// ---- Demo mode ---------------------------------------------------------------

authRouter.post('/auth/demo', authLimiter, (_req, res) => {
  if (!config.demoMode) return res.status(404).json({ error: 'Demo mode is disabled.' })
  startSession(res, { user: DEMO_USER, provider: 'demo' })
  res.json({ user: DEMO_USER, provider: 'demo' })
})

authRouter.post(
  '/auth/logout',
  asyncHandler(async (req, res) => {
    const token = req.auth?.provider === 'github' ? req.auth.token : undefined
    if (req.auth?.provider === 'github') console.log(`[auth] signed out: ${req.auth.user.login}`)
    endSession(res)
    // Revoke the GitHub token too, so a copied cookie is useless after sign-out.
    if (token) await revokeGitHubToken(token)
    res.json({ ok: true })
  }),
)

/** Tells GitHub to cancel an access token. Failures are ignored: the session is gone either way. */
async function revokeGitHubToken(token: string) {
  if (!config.github.configured) return
  const basic = Buffer.from(`${config.github.clientId}:${config.github.clientSecret}`).toString('base64')
  await fetch(`https://api.github.com/applications/${config.github.clientId}/token`, {
    method: 'DELETE',
    headers: {
      Authorization: `Basic ${basic}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'git-easy',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ access_token: token }),
  }).catch(() => undefined)
}
