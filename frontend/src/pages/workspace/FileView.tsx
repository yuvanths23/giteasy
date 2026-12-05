import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { structuredPatch } from 'diff'
import { AlertTriangle, FileQuestion, Maximize2, Minimize2, ShieldAlert } from 'lucide-react'
import { Badge, Callout, Skeleton } from '@/components/ui'
import { fetchBlob } from '@/lib/queries'
import { base64ToBytes, bytesToText, cn, formatBytes, isBinary, isImagePath, mimeForPath } from '@/lib/utils'
import type { StagedChange } from './staging'

const LARGE_TEXT = 1_500_000
const EMPTY = new Uint8Array()

function useBlobBytes(repoApi: string, sha: string | undefined) {
  return useQuery({
    queryKey: ['blob', sha],
    queryFn: async () => base64ToBytes((await fetchBlob(repoApi, sha!)).content),
    enabled: Boolean(sha),
    staleTime: Infinity, // content-addressed: never changes
    gcTime: 5 * 60_000,
  })
}

function useFileBytes(file: File | undefined) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  useEffect(() => {
    let cancelled = false
    setBytes(null)
    if (file) file.arrayBuffer().then((b) => !cancelled && setBytes(new Uint8Array(b)))
    return () => {
      cancelled = true
    }
  }, [file])
  return bytes
}

function useObjectUrl(bytes: Uint8Array | null | undefined, mime: string) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!bytes) return setUrl(null)
    const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [bytes, mime])
  return url
}

// ---- Plain file preview -------------------------------------------------------

export function CodeView({ text }: { text: string }) {
  const lines = useMemo(() => {
    const l = text.split('\n')
    if (l.length > 1 && l[l.length - 1] === '') l.pop()
    return l
  }, [text])
  return (
    <div className="mono overflow-auto text-[12.5px] leading-[1.6]">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, i) => (
            <tr key={i} className="hover:bg-surface-2/60">
              <td className="w-12 select-none border-r border-border px-3 text-right align-top text-subtle">{i + 1}</td>
              <td className="whitespace-pre px-4">{line || ' '}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BinaryNotice({ size }: { size: number }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <FileQuestion className="h-8 w-8 text-subtle" />
      <p className="text-sm font-medium">Binary file</p>
      <p className="text-xs text-muted">{formatBytes(size)} — no text preview available</p>
    </div>
  )
}

export function RepoFilePreview({ repoApi, path, sha, size }: { repoApi: string; path: string; sha: string; size: number }) {
  const blob = useBlobBytes(repoApi, sha)
  const image = isImagePath(path)
  const url = useObjectUrl(image ? blob.data : null, mimeForPath(path))

  if (blob.isLoading) return <LoadingLines />
  if (blob.isError) return <Callout tone="deleted" className="m-4">{(blob.error as Error).message}</Callout>
  const bytes = blob.data!
  if (image && url) return <ImageFrame src={url} />
  if (isBinary(bytes)) return <BinaryNotice size={size} />
  if (bytes.length > LARGE_TEXT) return <BinaryNotice size={size} />
  return <CodeView text={bytesToText(bytes)} />
}

// ---- Diff ------------------------------------------------------------------------

type DiffLine = { kind: 'ctx' | 'add' | 'del' | 'hunk' | 'meta'; text: string; oldNo?: number; newNo?: number }

function computeDiff(oldText: string, newText: string, full: boolean) {
  const patch = structuredPatch('a', 'b', oldText, newText, '', '', { context: full ? 1_000_000 : 3 })
  const lines: DiffLine[] = []
  let adds = 0
  let dels = 0
  for (const h of patch.hunks) {
    if (!full) lines.push({ kind: 'hunk', text: `@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@` })
    let o = h.oldStart
    let n = h.newStart
    for (const l of h.lines) {
      const tag = l[0]
      const text = l.slice(1)
      if (tag === '+') {
        lines.push({ kind: 'add', text, newNo: n++ })
        adds++
      } else if (tag === '-') {
        lines.push({ kind: 'del', text, oldNo: o++ })
        dels++
      } else if (tag === '\\') {
        lines.push({ kind: 'meta', text: l })
      } else {
        lines.push({ kind: 'ctx', text, oldNo: o++, newNo: n++ })
      }
    }
  }
  return { lines, adds, dels }
}

function DiffTable({ lines }: { lines: DiffLine[] }) {
  if (lines.length === 0) {
    return <p className="py-12 text-center text-sm text-muted">No textual changes (whitespace or line endings only).</p>
  }
  return (
    <div className="mono overflow-auto text-[12.5px] leading-[1.6]">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((l, i) =>
            l.kind === 'hunk' ? (
              <tr key={i} className="bg-accent-soft/50 text-accent/90">
                <td colSpan={3} className="px-4 py-1 text-[11.5px]">
                  {l.text}
                </td>
              </tr>
            ) : l.kind === 'meta' ? (
              <tr key={i}>
                <td colSpan={3} className="px-4 text-[11.5px] italic text-subtle">
                  {l.text}
                </td>
              </tr>
            ) : (
              <tr
                key={i}
                className={cn(l.kind === 'add' && 'bg-added-soft', l.kind === 'del' && 'bg-deleted-soft')}
              >
                <td className="w-11 select-none px-2 text-right align-top text-subtle/80">{l.oldNo ?? ''}</td>
                <td className="w-11 select-none border-r border-border px-2 text-right align-top text-subtle/80">
                  {l.newNo ?? ''}
                </td>
                <td className="whitespace-pre px-3">
                  <span
                    className={cn(
                      'mr-2 inline-block w-2 select-none',
                      l.kind === 'add' && 'text-added',
                      l.kind === 'del' && 'text-deleted',
                    )}
                  >
                    {l.kind === 'add' ? '+' : l.kind === 'del' ? '−' : ' '}
                  </span>
                  {l.text || ' '}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}

function ImageFrame({ src, label, tone }: { src: string; label?: string; tone?: 'added' | 'deleted' }) {
  return (
    <figure className="flex flex-1 flex-col items-center gap-2 p-4">
      {label && <Badge tone={tone}>{label}</Badge>}
      <div className="flex max-h-[60vh] items-center justify-center rounded-lg border border-border bg-[length:16px_16px] bg-[linear-gradient(45deg,rgb(var(--surface-2))_25%,transparent_25%,transparent_75%,rgb(var(--surface-2))_75%),linear-gradient(45deg,rgb(var(--surface-2))_25%,transparent_25%,transparent_75%,rgb(var(--surface-2))_75%)] bg-[position:0_0,8px_8px] p-3">
        <img src={src} alt={label ?? ''} className="max-h-[56vh] max-w-full object-contain" />
      </div>
    </figure>
  )
}

function LoadingLines() {
  return (
    <div className="space-y-2 p-4">
      {['w-4/5', 'w-2/3', 'w-11/12', 'w-2/5', 'w-3/4', 'w-1/2'].map((w) => (
        <Skeleton key={w} className={cn('h-3.5', w)} />
      ))}
    </div>
  )
}

export function ChangeDiff({ repoApi, change }: { repoApi: string; change: StagedChange }) {
  const [full, setFull] = useState(false)
  const [forceLarge, setForceLarge] = useState(false)
  const oldBlob = useBlobBytes(repoApi, change.status !== 'added' ? change.baseSha : undefined)
  const newBytes = useFileBytes(change.file)

  const oldBytes = change.status === 'added' ? EMPTY : oldBlob.data
  const newB = change.status === 'deleted' ? EMPTY : newBytes
  const ready = oldBytes !== undefined && newB !== null

  const image = isImagePath(change.path)
  const mime = mimeForPath(change.path)
  const oldUrl = useObjectUrl(image && change.status !== 'added' ? oldBytes : null, mime)
  const newUrl = useObjectUrl(image && change.status !== 'deleted' ? newB : null, mime)

  const binary = ready && (isBinary(oldBytes!) || isBinary(newB!))
  const large = ready && oldBytes!.length + newB!.length > LARGE_TEXT
  const diff = useMemo(() => {
    if (!ready || binary || image || (large && !forceLarge)) return null
    return computeDiff(bytesToText(oldBytes!), bytesToText(newB!), full)
  }, [ready, binary, image, large, forceLarge, oldBytes, newB, full])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
        {diff && (
          <span className="mono text-xs">
            <span className="text-added">+{diff.adds}</span> <span className="text-deleted">−{diff.dels}</span>
          </span>
        )}
        {change.status !== 'deleted' && change.file && (
          <span className="text-xs text-subtle">{formatBytes(change.size)}</span>
        )}
        {diff && change.status === 'modified' && (
          <button
            onClick={() => setFull((f) => !f)}
            className="ml-auto flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-fg"
          >
            {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {full ? 'Changes only' : 'Full file'}
          </button>
        )}
      </div>

      {change.safety && (
        <Callout
          tone={change.safety.level === 'block' ? 'deleted' : 'warn'}
          icon={change.safety.level === 'block' ? <ShieldAlert /> : <AlertTriangle />}
          title={change.safety.level === 'block' ? 'Blocked from commit' : 'Excluded by default'}
          className="m-3"
        >
          {change.safety.reason}.{' '}
          {change.safety.level === 'block'
            ? 'This file cannot be committed through the app.'
            : 'Tick it in the change list if you really want to commit it.'}
        </Callout>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {oldBlob.isError ? (
          <Callout tone="deleted" className="m-4">
            Could not load the current version: {(oldBlob.error as Error).message}
          </Callout>
        ) : !ready ? (
          <LoadingLines />
        ) : image ? (
          <div className="flex flex-col sm:flex-row">
            {oldUrl && <ImageFrame src={oldUrl} label="Before" tone="deleted" />}
            {newUrl && <ImageFrame src={newUrl} label={change.status === 'added' ? 'New' : 'After'} tone="added" />}
          </div>
        ) : binary ? (
          <div className="py-16 text-center">
            <FileQuestion className="mx-auto h-8 w-8 text-subtle" />
            <p className="mt-2 text-sm font-medium">Binary file</p>
            <p className="mt-1 text-xs text-muted">
              {change.status === 'added' && `New file, ${formatBytes(newB!.length)}`}
              {change.status === 'deleted' && `Will be deleted (${formatBytes(oldBytes!.length)})`}
              {change.status === 'modified' && `${formatBytes(oldBytes!.length)} → ${formatBytes(newB!.length)}`}
            </p>
          </div>
        ) : large && !forceLarge ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium">Large diff hidden</p>
            <button onClick={() => setForceLarge(true)} className="mt-2 text-sm text-accent hover:underline">
              Load it anyway
            </button>
          </div>
        ) : (
          <DiffTable lines={diff!.lines} />
        )}
      </div>
    </div>
  )
}
