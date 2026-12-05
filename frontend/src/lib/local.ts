/**
 * Small conveniences kept only in this browser (localStorage). The server
 * stores nothing; losing these just means the shortcuts start empty again.
 */
import type { ExtensionStructure } from '@shared/types'
import { parseStructure, serializeStructure } from '@shared/structure'

export interface RecentFeature {
  owner: string
  repo: string
  branch: string
  project: string | null
  at: string
}

const RECENT_KEY = 'gewm:recent'
const STRUCTURE_KEY = (owner: string, repo: string) => `gewm:structure:${owner}/${repo}`.toLowerCase()

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function recentFeatures(): RecentFeature[] {
  return read<RecentFeature[]>(RECENT_KEY, [])
}

export function rememberFeature(f: Omit<RecentFeature, 'at'>) {
  const list = recentFeatures().filter((r) => !(r.owner === f.owner && r.repo === f.repo && r.branch === f.branch))
  list.unshift({ ...f, at: new Date().toISOString() })
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)))
}

export function forgetFeature(owner: string, repo: string, branch: string) {
  localStorage.setItem(
    RECENT_KEY,
    JSON.stringify(recentFeatures().filter((r) => !(r.owner === owner && r.repo === repo && r.branch === branch))),
  )
}

/** Folder structure kept on this browser only (when the user chooses not to save it to the repository). */
export function localStructure(owner: string, repo: string): ExtensionStructure | null {
  try {
    return parseStructure(localStorage.getItem(STRUCTURE_KEY(owner, repo)))
  } catch {
    return null
  }
}

export function saveLocalStructure(owner: string, repo: string, s: ExtensionStructure | null) {
  if (s) localStorage.setItem(STRUCTURE_KEY(owner, repo), serializeStructure(s))
  else localStorage.removeItem(STRUCTURE_KEY(owner, repo))
}
