import { useRef, useState } from 'react'
import { ChevronRight, FilePlus2, FolderPlus, FolderUp, MousePointerClick, RotateCcw, Trash2, UploadCloud } from 'lucide-react'
import { joinRepoPath, validateRepoPath } from '@shared/rules'
import { Badge, Button, Callout, Spinner } from '@/components/ui'
import { basename, cn, formatBytes } from '@/lib/utils'
import { collectFromDrop, collectFromInput, dragHasFiles, type CollectResult } from './dropfiles'
import { FileTree, type TreeNode } from './FileTree'
import { ChangeDiff, RepoFilePreview } from './FileView'
import type { Staging } from './staging'

interface Props {
  repoApi: string
  root: TreeNode
  staging: Staging
  truncated: boolean
  selectedPath: string | null
  setSelectedPath: (p: string | null) => void
  targetDir: string
  setTargetDir: (d: string) => void
  addVirtualDir: (d: string) => void
  onIncoming: (res: Promise<CollectResult> | CollectResult, dir: string) => void
  onDelete: (path: string, isDir: boolean) => void
  onRestore: (path: string, isDir: boolean) => void
  busy: boolean
}

function Breadcrumb({ dir, onNavigate }: { dir: string; onNavigate: (d: string) => void }) {
  const segs = dir ? dir.split('/') : []
  return (
    <nav className="flex min-w-0 flex-wrap items-center gap-0.5 text-sm" aria-label="Target folder">
      <button onClick={() => onNavigate('')} className="rounded px-1 font-medium text-muted hover:bg-surface-2 hover:text-fg">
        root
      </button>
      {segs.map((s, i) => (
        <span key={i} className="flex items-center gap-0.5">
          <ChevronRight className="h-3.5 w-3.5 text-subtle" />
          <button
            onClick={() => onNavigate(segs.slice(0, i + 1).join('/'))}
            className={cn(
              'mono rounded px-1 hover:bg-surface-2',
              i === segs.length - 1 ? 'font-medium text-fg' : 'text-muted hover:text-fg',
            )}
          >
            {s}
          </button>
        </span>
      ))}
    </nav>
  )
}

export function FilesView(p: Props) {
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [newFolder, setNewFolder] = useState<string | null>(null)
  const [folderErr, setFolderErr] = useState<string | null>(null)

  const selectedChange = p.selectedPath ? p.staging.changes.get(p.selectedPath) : undefined
  const selectedEntry = p.selectedPath ? p.staging.index.files.get(p.selectedPath) : undefined

  const createFolder = () => {
    const name = (newFolder ?? '').trim().replace(/^\/+|\/+$/g, '')
    const path = joinRepoPath(p.targetDir, name)
    const err = name ? validateRepoPath(path) : 'Enter a folder name.'
    if (err) return setFolderErr(err)
    p.addVirtualDir(path)
    p.setTargetDir(path)
    setNewFolder(null)
    setFolderErr(null)
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[300px_1fr]">
      <aside className="flex max-h-[45vh] min-h-0 flex-col border-b border-border bg-surface md:max-h-none md:border-b-0 md:border-r">
        <FileTree
          root={p.root}
          selectedPath={p.selectedPath}
          targetDir={p.targetDir}
          onSelectFile={p.setSelectedPath}
          onSelectDir={p.setTargetDir}
          onDropFiles={(dir, e) => p.onIncoming(collectFromDrop(e.dataTransfer), dir)}
          onDelete={p.onDelete}
          onRestore={p.onRestore}
        />
        {p.truncated && (
          <p className="border-t border-border px-3 py-2 text-[11px] text-warn">
            Large repository — the file list is truncated by GitHub.
          </p>
        )}
      </aside>

      <section
        className="relative flex min-h-0 flex-col"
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
          p.onIncoming(collectFromDrop(e.dataTransfer), p.targetDir)
        }}
      >
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-2.5">
          <span className="text-xs text-subtle">Target</span>
          <Breadcrumb dir={p.targetDir} onNavigate={p.setTargetDir} />
          <div className="ml-auto flex items-center gap-1.5">
            {newFolder === null ? (
              <Button size="sm" variant="ghost" icon={<FolderPlus className="h-4 w-4" />} onClick={() => setNewFolder('')}>
                <span className="hidden lg:inline">New folder</span>
              </Button>
            ) : (
              <form
                className="flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault()
                  createFolder()
                }}
              >
                <input
                  autoFocus
                  className={cn('input h-8 w-40 text-[13px]', folderErr && 'border-deleted')}
                  placeholder="folder-name"
                  value={newFolder}
                  onChange={(e) => {
                    setNewFolder(e.target.value)
                    setFolderErr(null)
                  }}
                  onKeyDown={(e) => e.key === 'Escape' && setNewFolder(null)}
                  title={folderErr ?? undefined}
                  aria-invalid={Boolean(folderErr)}
                />
                <Button size="sm" type="submit">
                  Add
                </Button>
              </form>
            )}
            <Button size="sm" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => fileInput.current?.click()}>
              Files
            </Button>
            <Button size="sm" icon={<FolderUp className="h-4 w-4" />} onClick={() => folderInput.current?.click()}>
              Folder
            </Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) p.onIncoming(collectFromInput(e.target.files), p.targetDir)
              e.target.value = ''
            }}
          />
          <input
            ref={folderInput}
            type="file"
            hidden
            // @ts-expect-error non-standard but widely supported folder picker attribute
            webkitdirectory=""
            onChange={(e) => {
              if (e.target.files?.length) p.onIncoming(collectFromInput(e.target.files), p.targetDir)
              e.target.value = ''
            }}
          />
        </div>
        {folderErr && <p className="border-b border-border bg-deleted-soft px-4 py-1.5 text-xs text-deleted">{folderErr}</p>}

        {/* Body */}
        {!p.selectedPath ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="flex w-full max-w-xl flex-col items-center rounded-2xl border-2 border-dashed border-border-strong bg-surface px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                {p.busy ? <Spinner className="h-6 w-6 text-accent" /> : <UploadCloud className="h-7 w-7" />}
              </span>
              <p className="mt-4 text-base font-semibold">Drop files or folders here</p>
              <p className="mt-1 text-sm text-muted">
                They&apos;ll be added to <code className="mono rounded bg-surface-2 px-1">/{p.targetDir}</code>
              </p>
              <div className="mt-5 flex gap-2">
                <Button variant="primary" icon={<FolderUp className="h-4 w-4" />} onClick={() => folderInput.current?.click()}>
                  Choose folder
                </Button>
                <Button icon={<FilePlus2 className="h-4 w-4" />} onClick={() => fileInput.current?.click()}>
                  Choose files
                </Button>
              </div>
              <p className="mt-4 flex items-center gap-1.5 text-xs text-subtle">
                <MousePointerClick className="h-3.5 w-3.5" />
                Pick a folder in the tree first to change where files go. Existing files are replaced.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
              <span className="mono min-w-0 truncate text-[13px]" title={p.selectedPath}>
                <span className="text-subtle">{p.selectedPath.split('/').slice(0, -1).join('/')}/</span>
                <span className="font-medium">{basename(p.selectedPath)}</span>
              </span>
              {selectedChange && (
                <Badge
                  tone={
                    selectedChange.status === 'added' ? 'added' : selectedChange.status === 'deleted' ? 'deleted' : 'modified'
                  }
                >
                  {selectedChange.status}
                </Badge>
              )}
              {!selectedChange && selectedEntry?.size !== undefined && (
                <span className="text-xs text-subtle">{formatBytes(selectedEntry.size)}</span>
              )}
              <div className="ml-auto flex items-center gap-1">
                {selectedChange ? (
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => p.onRestore(p.selectedPath!, false)}>
                    Discard
                  </Button>
                ) : (
                  selectedEntry && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="hover:text-deleted"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => p.onDelete(p.selectedPath!, false)}
                    >
                      Delete
                    </Button>
                  )
                )}
                <Button size="sm" variant="ghost" onClick={() => p.setSelectedPath(null)}>
                  Close
                </Button>
              </div>
            </div>
            {selectedChange ? (
              <ChangeDiff key={selectedChange.path + selectedChange.sha} repoApi={p.repoApi} change={selectedChange} />
            ) : selectedEntry ? (
              <div className="min-h-0 flex-1 overflow-auto">
                <RepoFilePreview
                  repoApi={p.repoApi}
                  path={selectedEntry.path}
                  sha={selectedEntry.sha}
                  size={selectedEntry.size ?? 0}
                />
              </div>
            ) : (
              <Callout className="m-4">This file is no longer on the branch.</Callout>
            )}
          </div>
        )}

        {/* Drag overlay */}
        {dragging && (
          <div className="pointer-events-none absolute inset-2 z-20 flex animate-fade-in items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/80 backdrop-blur-sm">
            <div className="text-center">
              <UploadCloud className="mx-auto h-10 w-10 text-accent" />
              <p className="mt-3 text-base font-semibold text-accent">Drop to add to /{p.targetDir}</p>
              <p className="mt-1 text-sm text-muted">Or drop onto a folder in the tree to target it directly</p>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
