import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { MulterError } from 'multer'
import { ProviderError } from '../providers/types.js'
import { endSession } from '../services/session.js'

export const CSRF_HEADER = 'x-requested-with'
export const CSRF_VALUE = 'git-workflow-manager'

/**
 * CSRF protection: state-changing requests must carry a custom header.
 * Browsers will not attach custom headers to cross-site form posts, and we do
 * not enable CORS, so a third-party site cannot forge these requests.
 * Combined with SameSite=Lax session cookies.
 */
export function requireCsrfHeader(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  if (req.get(CSRF_HEADER) !== CSRF_VALUE) {
    return res.status(403).json({ error: 'Missing or invalid request header.', code: 'CSRF' })
  }
  next()
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.auth) {
    return res.status(401).json({ error: 'Please sign in to continue.', code: 'UNAUTHENTICATED' })
  }
  next()
}

/** Wrap async route handlers so rejections reach the error handler. */
export const asyncHandler =
  <T extends Request>(fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: T, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next)
  }

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ProviderError) {
    if (err.code === 'REAUTH') {
      endSession(res)
    }
    return res.status(err.status).json({ error: err.message, code: err.code })
  }
  if (err instanceof ZodError) {
    const first = err.issues[0]
    return res.status(400).json({
      error: first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input.',
      code: 'VALIDATION',
    })
  }
  if (err instanceof MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: 'A file exceeds the maximum allowed size.',
      LIMIT_FILE_COUNT: 'Too many files in one commit.',
      LIMIT_FIELD_VALUE: 'The commit manifest is too large.',
    }
    return res.status(413).json({ error: messages[err.code] ?? 'Upload rejected.', code: err.code })
  }
  if (err instanceof SyntaxError && 'body' in (err as object)) {
    return res.status(400).json({ error: 'Malformed JSON body.', code: 'BAD_JSON' })
  }
  // Never leak internals; log without request bodies (may contain repo content)
  console.error(`[error] ${req.method} ${req.path}:`, err instanceof Error ? err.message : err)
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.', code: 'INTERNAL' })
}
