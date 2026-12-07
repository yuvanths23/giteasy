import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, FileCheck2, RotateCcw, ShieldAlert, Upload } from 'lucide-react'
import type { CommitResult } from '@shared/types'
import type { FeatureCtx } from '@/lib/queries'
import { Badge, Button, Callout, Checkbox, EmptyState } from '@/components/ui'
import type { ApiError } from '@/lib/api'
import { basename, cn, dirname, formatBytes } from '@/lib/utils'
import { CommitForm } from './CommitForm'
import { ChangeDiff } from './FileView'
import type { ChangeStatus, Staging } from './staging'

const STATUS: Record<ChangeStatus, { letter: string; tone: 'added' | 'modified' | 'deleted'; cls: string }> = {
  added: { letter: 'A', tone: 'added', cls: 'text-added' },
  modified: { letter: 'M', tone: 'modified', cls: 'text-modified' },
  deleted: { letter: 'D', tone: 'deleted', cls: 'text-deleted' },
}

interface Props {
  feature: FeatureCtx
  project: string
  staging: Staging
  headSha: string | undefined
  isProtected: boolean
  onGoToFiles: () => void
  onCommitted: (r: CommitResult, paths: string[]) => void
  onCommitError: (e: ApiError) => void
  onDiscardAll: () => void
}

export function ChangesView({ feature, project, staging, headSha, isProtected, onGoToFiles, onCommitted, onCommitError, onDiscardAll }: Props) {
  const { list } = staging
  const [focus, setFocus] = useState<string | null>(null)

  useEffect(() => {
    if (!focus || !staging.changes.has(focus)) setFocus(list[0]?.path ?? null)
  }, [list, focus, staging.changes])

  const selected = useMemo(() => list.filter((c) => c.selected), [list])
  const flagged = useMemo(() => list.filter((c) => c.safety), [list])
  const selectable = list.filter((c) => c.safety?.level !== 'block')
  const allSelected = selectable.length > 0 && selectable.every((c) => c.selected)
  const someSelected = selected.length > 0 && !allSelected
  const counts = useMemo(
    () => ({
      added: list.filter((c) => c.status === 'added').length,
      modified: list.filter((c) => c.status === 'modified').length,
      deleted: list.filter((c) => c.status === 'deleted').length,
    }),
    [list],
  )
  const focused = focus ? staging.changes.get(focus) : undefined

  if (list.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          icon={<FileCheck2 className="h-6 w-6" />}
          title="Nothing to save yet"
          description="Upload files in the first step. They’ll appear here so you can check them before saving to GitHub."
          action={
            <Button variant="primary" icon={<Upload className="h-4 w-4" />} onClick={onGoToFiles}>
              Upload files
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[400px_1fr]">
      <aside className="flex min-h-0 flex-col border-b border-border bg-surface lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-2.5">
          <Checkbox
            label="Select all files"
            checked={allSelected}
            indeterminate={someSelected}
            onChange={(v) => staging.setAllSelected(v)}
          />
          <span className="text-sm font-medium">
            {selected.length} of {list.length} selected
          </span>
          <span className="ml-auto flex items-center gap-1">
            {counts.added > 0 && <Badge tone="added">+{counts.added}</Badge>}
            {counts.modified > 0 && <Badge tone="modified">~{counts.modified}</Badge>}
            {counts.deleted > 0 && <Badge tone="deleted">−{counts.deleted}</Badge>}
          </span>
        </div>

        {flagged.length > 0 && (
          <Callout tone="warn" icon={<AlertTriangle />} className="mx-3 mt-3" title={`${flagged.length} file${flagged.length > 1 ? 's' : ''} flagged by safety checks`}>
            Secrets, keys and dependency folders are blocked. Build output, logs and temp files are left unticked —
            include them only if intended.
          </Callout>
        )}

        <ul className="min-h-[160px] flex-1 overflow-y-auto py-1.5" aria-label="Changed files">
          {list.map((c) => {
            const st = STATUS[c.status]
            const blocked = c.safety?.level === 'block'
            return (
              <li
                key={c.path}
                onClick={() => setFocus(c.path)}
                className={cn(
                  'group flex cursor-pointer items-center gap-2.5 px-4 py-1.5 text-[13px]',
                  focus === c.path ? 'bg-accent-soft' : 'hover:bg-surface-2',
                )}
              >
                <Checkbox
                  label={`Include ${c.path}`}
                  checked={c.selected}
                  disabled={blocked}
                  onChange={(v) => staging.toggle(c.path, v)}
                />
                <span className={cn('mono w-3 text-center text-[11px] font-bold', st.cls)}>{st.letter}</span>
                <span className="min-w-0 flex-1 truncate" title={c.path}>
                  <span className={cn('font-medium', c.status === 'deleted' && 'line-through')}>{basename(c.path)}</span>
                  {dirname(c.path) && <span className="ml-1.5 text-xs text-subtle">{dirname(c.path)}</span>}
                </span>
                {c.safety && (
                  <span title={c.safety.reason} className={blocked ? 'text-deleted' : 'text-warn'}>
                    {blocked ? <ShieldAlert className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  </span>
                )}
                <span className="hidden text-[11px] text-subtle sm:inline group-hover:hidden">
                  {c.status !== 'deleted' && formatBytes(c.size)}
                </span>
                <button
                  title="Discard this change"
                  aria-label={`Discard ${c.path}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    staging.unstage([c.path])
                  }}
                  className="hidden rounded p-0.5 text-subtle hover:bg-surface hover:text-fg group-hover:block"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </li>
            )
          })}
        </ul>

        <div className="flex items-center justify-between border-t border-border px-4 py-2">
          <button onClick={onGoToFiles} className="text-xs text-accent hover:underline">
            + Upload more files
          </button>
          <button onClick={onDiscardAll} className="text-xs text-muted hover:text-deleted">
            Discard all
          </button>
        </div>

        <CommitForm
          feature={feature}
          project={project}
          selected={selected}
          headSha={headSha}
          isProtected={isProtected}
          onCommitted={onCommitted}
          onError={onCommitError}
          onBack={onGoToFiles}
        />
      </aside>

      <section className="flex min-h-[50vh] flex-col bg-bg lg:min-h-0">
        {focused ? (
          <>
            <div className="flex items-center gap-2 border-b border-border bg-surface px-4 py-2.5">
              <span className="mono min-w-0 truncate text-[13px]">
                <span className="text-subtle">{dirname(focused.path) && `${dirname(focused.path)}/`}</span>
                <span className="font-medium">{basename(focused.path)}</span>
              </span>
              <Badge tone={STATUS[focused.status].tone}>{focused.status}</Badge>
            </div>
            <ChangeDiff key={focused.path + focused.sha} repoApi={feature.repoApi} change={focused} />
          </>
        ) : null}
      </section>
    </div>
  )
}
