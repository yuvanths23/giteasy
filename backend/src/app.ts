import express, { Router } from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { config } from './config.js'
import { errorHandler, requireAuth, requireCsrfHeader } from './middleware/security.js'
import { authRouter } from './routes/auth.js'
import { repoRouter } from './routes/repos.js'
import { featureRouter } from './routes/features.js'
import { shaRouter } from './routes/sha.js'
import { sessionMiddleware } from './services/session.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', 1)

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https://avatars.githubusercontent.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          connectSrc: ["'self'"],
          scriptSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  )

  // Stateless: the session is an encrypted cookie; there is no session store or database.
  app.use(sessionMiddleware)

  const api = Router()
  api.use(rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }))
  api.use(express.json({ limit: '1mb' }))
  api.use(requireCsrfHeader)
  api.get('/health', (_req, res) => res.json({ ok: true }))
  api.use(authRouter)

  const authed = Router()
  authed.use(requireAuth)
  authed.use(repoRouter)
  authed.use(featureRouter)
  authed.use(shaRouter)
  api.use(authed)
  api.use((_req, res) => res.status(404).json({ error: 'Not found.', code: 'NOT_FOUND' }))
  api.use(errorHandler)

  app.use('/api', api)

  // Serve the built frontend in production (single origin => simple, secure cookies)
  const webDist = path.resolve(process.cwd(), '../frontend/dist')
  if (existsSync(webDist)) {
    app.use(express.static(webDist, { index: false, maxAge: '1h' }))
    app.get('*', (_req, res) => res.sendFile(path.join(webDist, 'index.html')))
  }

  return app
}
