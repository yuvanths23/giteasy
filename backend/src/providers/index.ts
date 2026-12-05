import type { Request } from 'express'
import { GitHubProvider } from './github.js'
import { MockProvider } from './mock.js'
import { type GitProvider, ProviderError } from './types.js'

const mock = new MockProvider()

/** Resolve the Git provider for the signed-in user of this request. */
export function providerFor(req: Request): GitProvider {
  const s = req.auth
  if (s?.provider === 'demo') return mock
  if (s?.provider === 'github' && s.token) return new GitHubProvider(s.token)
  throw new ProviderError(401, 'Not signed in.', 'UNAUTHENTICATED')
}

export { ProviderError }
export type { GitProvider }
