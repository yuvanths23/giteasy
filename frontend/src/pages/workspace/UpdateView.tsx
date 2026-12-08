import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ChevronRight,
  File as FileIcon,
  FilePen,
  FilePlus2,
  Folder,
  FolderOpen,
  GitBranch,
  History,
  Info,
  RotateCcw,
  Search,
  UploadCloud,
} from 'lucide-react'
import { Button, Callout, Spinner } from '@/components/ui'
import { basename, cn, dirname, formatBytes, pluralize } from '@/lib/utils'
import { collectFromDrop, collectFromInput, dragHasFiles, type CollectResult } from './dropfiles'
import type { ChangeStatus, Staging } from './staging'
import type { IngestOptions } from './UploadView'

interface Props {
  staging: Staging
  branch: string
  /** folder being looked at ("" = top of the branch) */
  dir: string
  setDir: (dir: string) => void
  /** files this branch changed compared with its starting branch */
  changedFiles: string[]
  busyDir: string | null
  onIngest: (res: Promise<CollectResult> | CollectResult, dir: string, opts: IngestOptions) => void
}

const STATUS: Record<ChangeStatus, { label: string; cls: string }> = {
  modified: { label: 'Will be updated', cls: 'bg-modified-soft text-modified' },
  added: { label: 'New file', cls: 'bg-added-soft text-added' },
  deleted: { label: 'Will be removed', cls: 'bg-deleted-soft text-deleted' },
}

/**
 * "Update existing files": walk the branch's folders (branch › folder › sub-folder),
 * then replace a whole folder or single files with new versions. A file is
 * updated when the new copy lands on exactly the same path; anything else is
 * new, and the check at the bottom says so before anything is saved.
 */
export function UpdateView({ staging, branch, dir, setDir, changedFiles, busyDir, onIngest }: Props) {
  const [q, setQ] = useState('')
  const [mirror, setMirror] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [replaceTarget, setReplaceTarget] = useState<string | null>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const filesInput = useRef<HTMLInputElement>(null)
  const replaceInput = useRef<HTMLInputElement>(null)

  // Everything on the branch plus anything newly staged, so new files and folders show up where they'll land
  const { files, dirs, fileCount } = useMemo(() => {
    const files = new Map<string, number>()
    for (const [p, e] of staging.index.files) files.set(p, e.size ?? 0)
    for (const c of staging.list) if (c.status === 'added') files.set(c.path, c.size)
    const dirs = new Set(staging.index.dirs)
    const fileCount = new Map<string, number>()
    for (const p of files.keys()) {
      const segs = p.split('/')
      for (let i = 1; i < segs.length; i++) {
        const d = segs.slice(0, i).join('/')
        dirs.add(d)
        fileCount.set(d, (fileCount.get(d) ?? 0) + 1)
      }
    }
    return { files, dirs, fileCount }
  }, [staging.index, staging.list])

  const changedUnder = (d: string) => staging.list.filter((c) => c.path.startsWith(`${d}/`)).length
  const exists = dir === '' || dirs.has(dir)
  const subdirs = [...dirs].filter((d) => dirname(d) === dir).sort((a, b) => a.localeCompare(b))
  const here = [...files.keys()].filter((p) => dirname(p) === dir).sort((a, b) => a.localeCompare(b))
  const crumbs = dir ? dir.split('/') : []
  const name = dir ? basename(dir) : branch
  const busy = busyDir !== null

  // Quick ways in: the folders this branch has already changed
  const shortcuts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of changedFiles) {
      const d = dirname(p)
      if (d && dirs.has(d)) counts.set(d, (counts.get(d) ?? 0) + 1)
    }
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8)
  }, [changedFiles, dirs])

  const needle = q.trim().toLowerCase()
  const found = needle ? [...dirs].filter((d) => basename(d).toLowerCase().includes(needle)).sort((a, b) => a.length - b.length || a.localeCompare(b)).slice(0, 25) : []

  const counts = {
    modified: staging.list.filter((c) => c.status === 'modified').length,
    added: staging.list.filter((c) => c.status === 'added'),
    deleted: staging.list.filter((c) => c.status === 'deleted').length,
  }

  const open = (d: string) => {
    setQ('')
    setDir(d)
  }
  const folderOpts: IngestOptions = { strip: true, mirror, label: dir || branch }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="w-full px-4 py-6 sm:px-6 sm:py-8">
        {/* Where am I? branch › folder › sub-folder */}
        <div className="flex flex-wrap items-center gap-3">
          <nav aria-label="Folder path" className="flex min-w-0 flex-1 flex-wrap items-center gap-1 rounded-2xl border border-border bg-surface px-2 py-1.5 shadow-card">
            <button
              onClick={() => open('')}
              className={cn('flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition-colors', dir === '' ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg')}
              title="Top of the branch"
            >
              <GitBranch className="h-4 w-4" />
              <span className="mono text-[13px]">{branch}</span>
            </button>
            {crumbs.map((seg, i) => {
              const path = crumbs.slice(0, i + 1).join('/')
              const last = i === crumbs.length - 1
              return (
                <span key={path} className="flex items-center gap-1">
                  <ChevronRight className="h-3.5 w-3.5 text-subtle" />
                  <button
                    onClick={() => open(path)}
                    className={cn('flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition-colors', last ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg')}
                  >
                    {last ? <FolderOpen className="h-4 w-4" /> : <Folder className="h-4 w-4" />}
                    {seg}
                  </button>
                </span>
              )
            })}
          </nav>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && found[0]) open(found[0])
                if (e.key === 'Escape') setQ('')
              }}
              placeholder="Find a folder…"
              aria-label="Find a folder"
              className="input h-11 rounded-2xl pl-9"
            />
          </div>
        </div>

        {needle ? (
          /* ---- Search results ---- */
          <div className="card mt-4 overflow-hidden">
            <p className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-subtle">
              {found.length ? `Folders named like “${q}”` : `No folder matches “${q}”`}
            </p>
            <ul className="divide-y divide-border">
              {found.map((d) => (
                <li key={d}>
                  <button onClick={() => open(d)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2">
                    <Folder className="h-4 w-4 shrink-0 text-accent" />
                    <span className="mono min-w-0 flex-1 truncate text-[13px]">
                      <span className="text-subtle">{dirname(d) ? `${dirname(d)}/` : ''}</span>
                      <span className="font-medium text-fg">{basename(d)}</span>
                    </span>
                    <span className="shrink-0 text-xs text-subtle">{pluralize(fileCount.get(d) ?? 0, 'file')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : !exists ? (
          <Callout tone="warn" icon={<AlertTriangle />} className="mt-4" title={`“${dir}” isn’t on this branch`}>
            <button onClick={() => open('')} className="font-medium text-accent hover:underline">
              Go to the top of the branch
            </button>
          </Callout>
        ) : (
          <>
            {/* ---- Top of the branch: start here ---- */}
            {dir === '' && (
              <div className="mt-6">
                <h2 className="text-2xl font-semibold tracking-tight">Which folder holds the files you want to update?</h2>
                <p className="mt-1.5 text-[15px] text-muted">
                  Open folders until you reach it. Then replace the whole folder, or single files, with your new versions.
                </p>
                {shortcuts.length > 0 && (
                  <div className="mt-5">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle">
                      <History className="h-3.5 w-3.5" /> Changed in this branch
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {shortcuts.map(([d, n]) => (
                        <button
                          key={d}
                          onClick={() => open(d)}
                          className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm shadow-card transition hover:border-accent/50 hover:text-accent"
                        >
                          <Folder className="h-4 w-4 shrink-0 text-accent" />
                          <span className="mono truncate text-[12.5px]">{d}/</span>
                          <span className="shrink-0 text-xs text-subtle">{pluralize(n, 'change')}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---- Inside a folder: replace the whole folder ---- */}
            {dir !== '' && (
              <section
                className={cn(
                  'relative mt-6 rounded-2xl border-2 border-dashed p-5 transition-colors sm:p-6',
                  dragging ? 'border-accent bg-accent-soft/50' : 'border-border-strong bg-surface',
                )}
                onDragEnter={(e) => dragHasFiles(e) && setDragging(true)}
                onDragOver={(e) => {
                  if (!dragHasFiles(e)) return
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'copy'
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  onIngest(collectFromDrop(e.dataTransfer), dir, folderOpts)
                }}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-modified-soft text-modified">
                    {busyDir === dir ? <Spinner className="h-5 w-5" /> : <FilePen className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold">
                      Update the <span className="mono rounded-md bg-surface-2 px-1.5 text-[15px]">{name}</span> folder
                    </h2>
                    <p className="mt-0.5 text-sm text-muted">
                      Choose your new copy of this folder, or drop it here. Files with the <b className="font-medium text-fg">same name</b> replace
                      the ones below, and folders inside it are kept.
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="primary" icon={<FolderOpen className="h-4 w-4" />} onClick={() => folderInput.current?.click()} disabled={busy}>
                      Choose folder
                    </Button>
                    <Button variant="secondary" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => filesInput.current?.click()} disabled={busy}>
                      Files
                    </Button>
                  </div>
                </div>
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-muted sm:pl-[3.75rem]">
                  <input type="checkbox" className="accent-[rgb(var(--accent))]" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
                  Also remove files from this folder that aren’t in my copy
                </label>
                {dragging && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl text-sm font-medium text-accent">
                    <UploadCloud className="mr-2 h-5 w-5" /> Drop to update {name}
                  </div>
                )}
              </section>
            )}

            {/* ---- What is in this folder ---- */}
            <section className="card mt-5 overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-subtle">{dir === '' ? 'Folders on this branch' : 'In this folder'}</p>
                <p className="text-xs text-subtle">
                  {pluralize(subdirs.length, 'folder')} · {pluralize(here.length, 'file')}
                </p>
              </div>
              {subdirs.length + here.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-subtle">This folder is empty.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {subdirs.map((d) => {
                    const n = changedUnder(d)
                    return (
                      <li key={d}>
                        <button onClick={() => open(d)} className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2">
                          <Folder className="h-[18px] w-[18px] shrink-0 text-accent" />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{basename(d)}</span>
                          {n > 0 && <span className="shrink-0 rounded-full bg-modified-soft px-2 text-[11px] font-medium text-modified">{pluralize(n, 'change')}</span>}
                          <span className="shrink-0 text-xs text-subtle">{pluralize(fileCount.get(d) ?? 0, 'file')}</span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-0.5 group-hover:text-accent" />
                        </button>
                      </li>
                    )
                  })}
                  {here.map((p) => {
                    const c = staging.changes.get(p)
                    const st = c ? STATUS[c.status] : null
                    return (
                      <li key={p} className="flex items-center gap-3 px-4 py-2">
                        <FileIcon className="h-[18px] w-[18px] shrink-0 text-subtle" />
                        <span className={cn('min-w-0 flex-1 truncate text-sm', c?.status === 'deleted' && 'text-subtle line-through')} title={p}>
                          {basename(p)}
                        </span>
                        {st && <span className={cn('shrink-0 rounded-full px-2 text-[11px] font-medium', st.cls)}>{st.label}</span>}
                        <span className="hidden w-16 shrink-0 text-right text-xs text-subtle sm:block">{formatBytes(files.get(p) ?? 0)}</span>
                        {c ? (
                          <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => staging.unstage([p])}>
                            Undo
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<FilePen className="h-3.5 w-3.5" />}
                            disabled={busy}
                            onClick={() => {
                              setReplaceTarget(p)
                              replaceInput.current?.click()
                            }}
                            title={`Pick a file from your computer to replace ${basename(p)} (its name doesn’t matter)`}
                          >
                            Replace
                          </Button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>
        )}

        {/* ---- The check: what will happen when you save ---- */}
        {staging.list.length > 0 &&
          (counts.modified === 0 && counts.added.length > 0 ? (
            <Callout tone="warn" icon={<AlertTriangle />} className="mt-5" title="None of your files replaced an existing one">
              <p>
                {pluralize(counts.added.length, 'file')} will be added as new, for example{' '}
                <code className="mono">{counts.added[0].path}</code>. To update files, open the folder that holds them and make sure
                the names match exactly. Use <b>Undo</b> on a file, or Discard in Review &amp; save, to take them back.
              </p>
            </Callout>
          ) : (
            <Callout tone={counts.added.length ? 'accent' : 'added'} icon={<Info />} className="mt-5">
              <p className="font-medium text-fg">
                {[
                  counts.modified && `${pluralize(counts.modified, 'file')} will be updated`,
                  counts.added.length && `${counts.added.length} new`,
                  counts.deleted && `${counts.deleted} removed`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {counts.added.length > 0 && (
                <p className="mt-1">
                  New (no file with that name was there):{' '}
                  {counts.added.slice(0, 4).map((c, i) => (
                    <span key={c.path}>
                      {i > 0 && ', '}
                      <code className="mono">{c.path}</code>
                    </span>
                  ))}
                  {counts.added.length > 4 && ` and ${counts.added.length - 4} more`}
                </p>
              )}
            </Callout>
          ))}

        <input
          ref={folderInput}
          type="file"
          hidden
          // @ts-expect-error non-standard but widely supported folder picker attribute
          webkitdirectory=""
          onChange={(e) => {
            if (e.target.files?.length) onIngest(collectFromInput(e.target.files), dir, folderOpts)
            e.target.value = ''
          }}
        />
        <input
          ref={filesInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) onIngest(collectFromInput(e.target.files), dir, { ...folderOpts, strip: false, mirror: false })
            e.target.value = ''
          }}
        />
        <input
          ref={replaceInput}
          type="file"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            // The chosen file takes the old file's exact name and place, whatever it is called on the computer
            if (file && replaceTarget) {
              onIngest(
                { files: [{ path: basename(replaceTarget), file }], skippedDirs: [] },
                dirname(replaceTarget),
                { strip: false, mirror: false, label: basename(replaceTarget) },
              )
            }
            setReplaceTarget(null)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}

