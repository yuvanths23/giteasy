import { useRef, useState } from 'react'
import { Check, FilePlus2, FolderOpen, FolderTree, UploadCloud } from 'lucide-react'
import type { ExtensionStructure, StructureFolder } from '@shared/types'
import { folderPath } from '@shared/structure'
import { Button, Spinner } from '@/components/ui'
import { folderStyle } from '@/lib/folderStyle'
import { cn, pluralize } from '@/lib/utils'
import { collectFromDrop, collectFromInput, dragHasFiles, type CollectResult } from './dropfiles'
import type { Staging } from './staging'

export interface IngestOptions {
  /** drop the top folder name so a dropped folder's contents land in the target */
  strip: boolean
  /** remove files in the target that are not part of the upload */
  mirror: boolean
  label: string
}

interface Props {
  structure: ExtensionStructure
  project: string
  staging: Staging
  busyDir: string | null
  onIngest: (res: Promise<CollectResult> | CollectResult, dir: string, opts: IngestOptions) => void
  onOpenAdvanced: (dir: string) => void
}

function folderStats(staging: Staging, dir: string) {
  const prefix = `${dir}/`
  let existing = 0
  for (const p of staging.index.files.keys()) if (p.startsWith(prefix)) existing++
  const staged = staging.list.filter((c) => c.path.startsWith(prefix))
  return {
    existing,
    staged: staged.length,
    added: staged.filter((c) => c.status === 'added').length,
    modified: staged.filter((c) => c.status === 'modified').length,
    deleted: staged.filter((c) => c.status === 'deleted').length,
  }
}

/** One line of the checklist: the whole row is a drop target. */
function FolderRow({
  folder,
  index,
  dir,
  staging,
  busy,
  onIngest,
  onOpenAdvanced,
}: {
  folder: StructureFolder
  index: number
  dir: string
  staging: Staging
  busy: boolean
  onIngest: Props['onIngest']
  onOpenAdvanced: (dir: string) => void
}) {
  const st = folderStyle(folder, index)
  const filesInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [mirror, setMirror] = useState(false)
  const s = folderStats(staging, dir)
  const ready = s.staged > 0
  const opts = { strip: true, mirror, label: folder.label }

  const parts = [
    s.added && `${s.added} new`,
    s.modified && `${s.modified} updated`,
    s.deleted && `${s.deleted} removed`,
  ].filter(Boolean)

  return (
    <li
      className={cn('relative transition-colors', dragging ? 'bg-accent-soft/60' : ready && 'bg-added-soft/30')}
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
        onIngest(collectFromDrop(e.dataTransfer), dir, opts)
      }}
    >
      {dragging && (
        <div className="pointer-events-none absolute inset-1 z-10 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-surface/80 text-sm font-medium text-accent backdrop-blur-sm">
          <UploadCloud className="mr-2 h-5 w-5" /> Drop to put it in {folder.label}
        </div>
      )}

      <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
        {/* Status dot */}
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all',
              ready ? 'bg-added text-white' : st.tile,
            )}
          >
            {busy ? <Spinner className="h-5 w-5" /> : ready ? <Check className="h-5 w-5" /> : <st.icon className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold">{folder.label}</p>
            <p className="mt-0.5 truncate text-sm text-muted">
              {ready ? (
                <span className="font-medium text-added">
                  {pluralize(s.staged, 'change')} ready · {parts.join(', ')}
                </span>
              ) : s.existing ? (
                `${pluralize(s.existing, 'file')} already there · drop a folder to update`
              ) : (
                (folder.hint ?? 'Empty · drop your folder here')
              )}
            </p>
            <button
              onClick={() => onOpenAdvanced(dir)}
              className="mono mt-0.5 max-w-full truncate text-left text-[11.5px] text-subtle hover:text-accent"
              title="Show this folder in the file browser"
            >
              {dir}/
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 pl-14 sm:pl-0">
          <Button
            size="sm"
            variant={ready ? 'secondary' : 'primary'}
            icon={<FolderOpen className="h-4 w-4" />}
            onClick={() => folderInput.current?.click()}
            disabled={busy}
          >
            {ready ? 'Replace folder' : 'Choose folder'}
          </Button>
          <Button size="sm" variant="ghost" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => filesInput.current?.click()} disabled={busy}>
            Files
          </Button>
        </div>
      </div>

      {s.existing > 0 && (
        <label className="-mt-2 flex cursor-pointer items-center gap-2 px-5 pb-4 pl-[4.75rem] text-xs text-muted sm:px-6 sm:pl-[5.25rem]">
          <input type="checkbox" className="accent-[rgb(var(--accent))]" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />
          Replace the whole folder (also remove files that aren’t in my upload)
        </label>
      )}

      <input
        ref={filesInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) onIngest(collectFromInput(e.target.files), dir, { ...opts, strip: false })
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
          if (e.target.files?.length) onIngest(collectFromInput(e.target.files), dir, opts)
          e.target.value = ''
        }}
      />
    </li>
  )
}

export function UploadView({ structure, project, staging, busyDir, onIngest, onOpenAdvanced }: Props) {
  const dirs = structure.folders.map((f) => folderPath(structure, project, f))
  const readyCount = dirs.filter((d) => folderStats(staging, d).staged > 0).length
  const total = structure.folders.length
  const pct = (readyCount / total) * 100

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Add your folders</h2>
          <p className="mt-1.5 text-[15px] text-muted">
            One row per folder. Choose it from your computer or drag it onto the row. Zips are unpacked for you.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-added transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-sm font-medium">
              {readyCount} of {total} ready
            </span>
          </div>
        </div>

        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
          {structure.folders.map((f, i) => (
            <FolderRow
              key={f.id}
              folder={f}
              index={i}
              dir={dirs[i]}
              staging={staging}
              busy={busyDir === dirs[i]}
              onIngest={onIngest}
              onOpenAdvanced={onOpenAdvanced}
            />
          ))}
        </ul>

        <p className="mt-5 text-center text-sm text-muted">
          You don’t need every folder, only the ones you changed. Nothing is saved until you review it.{' '}
          <button onClick={() => onOpenAdvanced('')} className="inline-flex items-center gap-1 text-accent hover:underline">
            <FolderTree className="h-3.5 w-3.5" /> Put files somewhere else
          </button>
        </p>
      </div>
    </div>
  )
}
