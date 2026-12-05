import { useCallback, useEffect, useMemo, useState } from 'react'
import type { RepoTree, TreeEntry } from '@shared/types'
import {
  MAX_FILE_BYTES,
  checkFileSafety,
  joinRepoPath,
  validateRepoPath,
  type SafetyIssue,
} from '@shared/rules'
import { gitBlobSha } from '@/lib/utils'
import type { IncomingFile } from './dropfiles'

export type ChangeStatus = 'added' | 'modified' | 'deleted'

export interface StagedChange {
  path: string
  status: ChangeStatus
  /** new content (added / modified) */
  file?: File
  /** git blob sha of the new content */
  sha?: string
  /** blob sha currently on the branch (modified / deleted) */
  baseSha?: string
  size: number
  selected: boolean
  safety: SafetyIssue | null
}

export interface AddSummary {
  added: number
  modified: number
  unchanged: number
  rejected: { path: string; reason: string }[]
  skippedDirs: string[]
  flagged: number
}

export function useStaging(tree: RepoTree | undefined) {
  const [changes, setChanges] = useState<Map<string, StagedChange>>(new Map())

  const index = useMemo(() => {
    const files = new Map<string, TreeEntry>()
    const dirs = new Set<string>()
    for (const e of tree?.entries ?? []) {
      if (e.type === 'blob') files.set(e.path, e)
      else dirs.add(e.path)
    }
    return { files, dirs }
  }, [tree])

  // When the branch moves (refresh / after commit), re-evaluate staged changes
  // against the new tree: drop ones that are now identical, fix statuses.
  useEffect(() => {
    if (!tree) return
    setChanges((prev) => {
      if (prev.size === 0) return prev
      const next = new Map<string, StagedChange>()
      for (const [path, c] of prev) {
        const onBranch = index.files.get(path)
        if (c.status === 'deleted') {
          if (onBranch) next.set(path, { ...c, baseSha: onBranch.sha })
          continue
        }
        if (onBranch?.sha === c.sha) continue
        next.set(path, { ...c, status: onBranch ? 'modified' : 'added', baseSha: onBranch?.sha })
      }
      return next
    })
  }, [tree, index])

  const addFiles = useCallback(
    async (incoming: IncomingFile[], targetDir: string, skippedDirs: string[] = []): Promise<AddSummary> => {
      const summary: AddSummary = { added: 0, modified: 0, unchanged: 0, rejected: [], skippedDirs, flagged: 0 }
      const staged: StagedChange[] = []
      const unchangedPaths: string[] = []

      for (const { path: rel, file } of incoming) {
        const path = joinRepoPath(targetDir, rel)
        const err = validateRepoPath(path)
        if (err) {
          summary.rejected.push({ path, reason: err })
          continue
        }
        if (file.size > MAX_FILE_BYTES) {
          summary.rejected.push({ path, reason: `Larger than ${MAX_FILE_BYTES / 1024 / 1024} MB` })
          continue
        }
        if (index.dirs.has(path)) {
          summary.rejected.push({ path, reason: 'A folder with this name already exists' })
          continue
        }
        const bytes = new Uint8Array(await file.arrayBuffer())
        const sha = await gitBlobSha(bytes)
        const existing = index.files.get(path)
        if (existing?.sha === sha) {
          summary.unchanged++
          unchangedPaths.push(path)
          continue
        }
        const safety = checkFileSafety(path)
        if (safety) summary.flagged++
        if (existing) summary.modified++
        else summary.added++
        staged.push({
          path,
          status: existing ? 'modified' : 'added',
          file,
          sha,
          baseSha: existing?.sha,
          size: file.size,
          selected: !safety,
          safety,
        })
      }

      setChanges((prev) => {
        const next = new Map(prev)
        for (const p of unchangedPaths) next.delete(p)
        for (const c of staged) next.set(c.path, c)
        return next
      })
      return summary
    },
    [index],
  )

  /** Mark a file, or every file under a folder, for deletion. */
  const markDeleted = useCallback(
    (path: string, isDir: boolean) => {
      const targets = isDir
        ? [...index.files.values()].filter((f) => f.path.startsWith(`${path}/`))
        : [index.files.get(path)].filter((f): f is TreeEntry => Boolean(f))
      setChanges((prev) => {
        const next = new Map(prev)
        // Remove staged *new* files under a deleted folder too
        if (isDir) {
          for (const p of [...next.keys()]) {
            if (p.startsWith(`${path}/`)) next.delete(p)
          }
        } else {
          next.delete(path)
        }
        for (const f of targets) {
          next.set(f.path, {
            path: f.path,
            status: 'deleted',
            baseSha: f.sha,
            size: f.size ?? 0,
            selected: true,
            safety: null,
          })
        }
        return next
      })
      return targets.length
    },
    [index],
  )

  /**
   * Mirror a folder: mark for deletion every file currently under `dir` on the
   * branch that is not in `keep`. Used when a folder is replaced wholesale.
   */
  const mirrorFolder = useCallback(
    (dir: string, keep: Set<string>) => {
      const prefix = `${dir}/`
      const targets = [...index.files.values()].filter((f) => f.path.startsWith(prefix) && !keep.has(f.path))
      if (targets.length === 0) return 0
      setChanges((prev) => {
        const next = new Map(prev)
        for (const f of targets) {
          next.set(f.path, { path: f.path, status: 'deleted', baseSha: f.sha, size: f.size ?? 0, selected: true, safety: null })
        }
        return next
      })
      return targets.length
    },
    [index],
  )

  const unstage = useCallback((paths: string[]) => {
    setChanges((prev) => {
      const next = new Map(prev)
      for (const p of paths) next.delete(p)
      return next
    })
  }, [])

  const toggle = useCallback((path: string, selected: boolean) => {
    setChanges((prev) => {
      const c = prev.get(path)
      if (!c || c.safety?.level === 'block') return prev
      const next = new Map(prev)
      next.set(path, { ...c, selected })
      return next
    })
  }, [])

  const setAllSelected = useCallback((selected: boolean) => {
    setChanges((prev) => {
      const next = new Map<string, StagedChange>()
      for (const [p, c] of prev) {
        // "Select all" never re-includes flagged files; the user must opt in one by one
        next.set(p, { ...c, selected: c.safety ? (selected ? c.selected : false) : selected })
      }
      return next
    })
  }, [])

  const list = useMemo(() => [...changes.values()].sort((a, b) => a.path.localeCompare(b.path)), [changes])

  return { changes, list, index, addFiles, markDeleted, mirrorFolder, unstage, toggle, setAllSelected }
}

export type Staging = ReturnType<typeof useStaging>
