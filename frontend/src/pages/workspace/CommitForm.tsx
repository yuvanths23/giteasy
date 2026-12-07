import { useMemo, useState } from 'react'
import { ArrowLeft, CloudUpload, Lock, Wand2 } from 'lucide-react'
import { commitSubjectHint, slugifyFeatureName, validateCommitMessage } from '@shared/rules'
import type { CommitRequestManifest, CommitResult } from '@shared/types'
import { Button, Callout, Term } from '@/components/ui'
import { ApiError, uploadForm } from '@/lib/api'
import { GLOSSARY } from '@/lib/glossary'
import type { FeatureCtx } from '@/lib/queries'
import { basename, cn, dirname, pluralize } from '@/lib/utils'
import type { StagedChange } from './staging'

interface Props {
  feature: FeatureCtx
  project: string
  selected: StagedChange[]
  headSha: string | undefined
  isProtected: boolean
  onCommitted: (result: CommitResult, paths: string[]) => void
  onError: (err: ApiError) => void
  /** shows a Back button next to Save */
  onBack?: () => void
}

/** Friendly names for conventional-commit types. */
const KINDS = [
  { value: 'feat', label: 'New or improved feature' },
  { value: 'fix', label: 'Bug fix' },
  { value: 'docs', label: 'Docs only' },
  { value: 'chore', label: 'Other' },
] as const

function suggestSummary(changes: StagedChange[]): string {
  if (changes.length === 0) return ''
  const added = changes.filter((c) => c.status === 'added')
  const modified = changes.filter((c) => c.status === 'modified')
  const deleted = changes.filter((c) => c.status === 'deleted')
  const describe = (verb: string, list: StagedChange[]) => {
    if (list.length === 0) return null
    if (list.length <= 2) return `${verb} ${list.map((c) => basename(c.path)).join(' and ')}`
    const dirs = new Set(list.map((c) => dirname(c.path)))
    return dirs.size === 1 ? `${verb} ${list.length} files in ${basename([...dirs][0]) || 'root'}` : `${verb} ${list.length} files`
  }
  return [describe('add', added), describe('update', modified), describe('remove', deleted)].filter(Boolean).join(', ')
}

export function CommitForm({ feature, project, selected, headSha, isProtected, onCommitted, onError, onBack }: Props) {
  const [mode, setMode] = useState<'simple' | 'free'>('simple')
  const [type, setType] = useState<string>('feat')
  const scope = slugifyFeatureName(project || feature.featureName)
  const [summary, setSummary] = useState('')
  const [body, setBody] = useState('')
  const [free, setFree] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [touched, setTouched] = useState(false)

  const message = useMemo(() => {
    if (mode === 'free') return free
    const head = `${type}${scope ? `(${scope})` : ''}: ${summary.trim()}`
    return summary.trim() ? (body.trim() ? `${head}\n\n${body.trim()}` : head) : ''
  }, [mode, free, type, scope, summary, body])

  const msgError = validateCommitMessage(message)
  const hint = commitSubjectHint(message)
  const busy = progress !== null
  const canCommit = selected.length > 0 && !msgError && !isProtected && !busy && Boolean(headSha)

  const submit = async () => {
    setTouched(true)
    if (!canCommit) return
    const manifest: CommitRequestManifest = {
      branch: feature.branch,
      message,
      expectedHeadSha: headSha,
      changes: selected.map((c, i) =>
        c.status === 'deleted' ? { path: c.path, action: 'delete' } : { path: c.path, action: 'upsert', field: `f${i}` },
      ),
    }
    const form = new FormData()
    form.append('manifest', JSON.stringify(manifest))
    selected.forEach((c, i) => {
      if (c.status !== 'deleted' && c.file) form.append(`f${i}`, c.file, basename(c.path))
    })
    setProgress(0)
    try {
      const result = await uploadForm<CommitResult>(`${feature.api}/commit`, form, (f) => setProgress(f))
      onCommitted(
        result,
        selected.map((c) => c.path),
      )
      setSummary('')
      setBody('')
      setFree('')
      setTouched(false)
    } catch (e) {
      onError(e instanceof ApiError ? e : new ApiError(0, (e as Error).message))
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className="border-t border-border bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">What did you change?</h3>
        <button
          onClick={() => setMode((m) => (m === 'simple' ? 'free' : 'simple'))}
          className="text-[11px] text-muted hover:text-accent"
        >
          {mode === 'simple' ? 'Write the full message myself' : 'Use the simple form'}
        </button>
      </div>

      {mode === 'simple' ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of change">
            {KINDS.map((k) => (
              <button
                key={k.value}
                role="radio"
                aria-checked={type === k.value}
                onClick={() => setType(k.value)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs transition-colors',
                  type === k.value ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border text-muted hover:text-fg',
                )}
              >
                {k.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <input
              className={cn('input h-10 pr-9', touched && msgError && 'border-deleted')}
              placeholder="e.g. Add retry button to the widget"
              value={summary}
              maxLength={200}
              onChange={(e) => setSummary(e.target.value)}
              onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && submit()}
              aria-label="Summary"
            />
            <button
              type="button"
              title="Suggest a description from the files"
              aria-label="Suggest a description"
              onClick={() => setSummary(suggestSummary(selected))}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-accent"
            >
              <Wand2 className="h-4 w-4" />
            </button>
          </div>
          <textarea
            className="input min-h-[56px] resize-y py-2"
            placeholder="More details for reviewers (optional)"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-label="Details"
          />
          {message && (
            <p className="mono truncate rounded-lg bg-surface-2 px-2 py-1 text-[11.5px] text-muted" title={message}>
              {message.split('\n')[0]}
            </p>
          )}
        </div>
      ) : (
        <textarea
          className={cn('input min-h-[96px] resize-y py-2', touched && msgError && 'border-deleted')}
          placeholder={'Summary line\n\nOptional longer description'}
          value={free}
          onChange={(e) => setFree(e.target.value)}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && submit()}
          aria-label="Commit message"
        />
      )}

      {touched && msgError && <p className="mt-1.5 text-xs text-deleted">{msgError.replace('commit message', 'description')}</p>}
      {!msgError && hint && <p className="mt-1.5 text-xs text-warn">{hint}</p>}

      {isProtected && (
        <Callout tone="deleted" icon={<Lock />} className="mt-3">
          This is a protected branch. Changes must go through a feature branch and a review.
        </Callout>
      )}

      <div className="mt-3 flex gap-2">
      {onBack && (
        <Button variant="secondary" size="lg" className="shrink-0" icon={<ArrowLeft className="h-4 w-4" />} onClick={onBack} disabled={busy}>
          Back
        </Button>
      )}
      <Button
        variant="primary"
        size="lg"
        className="relative min-w-0 flex-1 overflow-hidden"
        disabled={selected.length === 0 || isProtected || !headSha}
        loading={busy}
        icon={!busy && <CloudUpload className="h-[18px] w-[18px]" />}
        onClick={submit}
      >
        {busy && (
          <span className="absolute inset-y-0 left-0 bg-white/20 transition-[width]" style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
        )}
        <span className="relative truncate">
          {busy
            ? (progress ?? 0) < 1
              ? `Uploading ${Math.round((progress ?? 0) * 100)}%`
              : 'Saving to GitHub…'
            : selected.length === 0
              ? 'Tick the files to save'
              : `Save ${pluralize(selected.length, 'file')} to GitHub`}
        </span>
      </Button>
      </div>
      <p className="mt-2 text-center text-[11px] text-subtle">
        <Term tip={GLOSSARY.save}>Commits and pushes</Term> to <code className="mono">{feature.branch}</code> only · Ctrl/⌘ + Enter
      </p>
    </div>
  )
}
