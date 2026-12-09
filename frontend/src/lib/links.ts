/** Links and names used across the app. */

import { featureSlug } from '@shared/rules'

export const repoHref = (owner: string, repo: string) => `/repo/${owner}/${repo}`

export const featureHref = (owner: string, repo: string, branch: string, params?: Record<string, string | null | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v)
  const qs = q.toString()
  return `${repoHref(owner, repo)}/feature/${encodeURIComponent(branch)}${qs ? `?${qs}` : ''}`
}

/** "feature-ticket-sync-v2" or "feature/ticket-sync-v2" -> "Ticket sync v2" */
export function humanizeBranch(branch: string, prefix = 'feature-'): string {
  const s = (featureSlug(branch, prefix) ?? branch).replace(/[-_/]+/g, ' ').trim()
  return s ? s[0].toUpperCase() + s.slice(1) : branch
}

/** Fired (on window) to open the repository picker in the left rail, e.g. from Riyu. */
export const OPEN_REPO_PICKER = 'gewm:open-repo-picker'
export const openRepoPicker = () => window.dispatchEvent(new Event(OPEN_REPO_PICKER))
