import { useMemo, useState } from 'react'
import { AlertTriangle, Check, FolderTree, GripVertical, HardDrive, Plus, Sparkles, Trash2, Users, X } from 'lucide-react'
import type { ExtensionStructure, StructureFolder } from '@shared/types'
import {
  STRUCTURE_FILE,
  STRUCTURE_PRESETS,
  detectStructure,
  folderIdFromLabel,
  structureMatches,
  validateStructure,
  type StructurePreset,
} from '@shared/structure'
import { normalizeRepoPath } from '@shared/rules'
import { Button, Segmented } from '@/components/ui'
import { folderStyle } from '@/lib/folderStyle'
import { cn } from '@/lib/utils'

export type StructureSaveTarget = 'repo' | 'local'

interface Row extends StructureFolder {
  /** path follows the label until the user edits it */
  autoPath: boolean
}

const toRows = (s: ExtensionStructure): Row[] => s.folders.map((f) => ({ ...f, autoPath: f.path === folderIdFromLabel(f.label) }))

/** Live picture of the folders the structure will create. */
export function StructurePreview({ s, project = '<project>' }: { s: ExtensionStructure; project?: string }) {
  const root = normalizeRepoPath(s.projectsRoot)
  const lines: { depth: number; name: string; folder?: number }[] = []
  let depth = 0
  if (root) for (const seg of root.split('/')) lines.push({ depth: depth++, name: `${seg}/` })
  if (s.layout === 'projects') lines.push({ depth: depth++, name: `${project}/` })
  s.folders.forEach((f, i) => lines.push({ depth, name: `${normalizeRepoPath(f.path) || '…'}/`, folder: i }))
  return (
    <div className="mono rounded-xl border border-border bg-surface-2/60 p-3 text-[12.5px] leading-6">
      <div className="text-subtle">repository/</div>
      {lines.map((l, i) => {
        const st = l.folder !== undefined ? folderStyle(s.folders[l.folder], l.folder) : null
        return (
          <div key={i} style={{ paddingLeft: (l.depth + 1) * 16 }} className="flex items-center gap-1.5">
            <span className="text-subtle">└</span>
            {st ? (
              <span className={cn('rounded-md px-1.5 font-medium', st.tile)}>{l.name}</span>
            ) : (
              <span className={l.name.startsWith('<') ? 'italic text-accent' : 'text-muted'}>{l.name}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function StructureSetup({
  initial,
  onDone,
  busy,
  doneLabel = 'Use this structure',
  onCancel,
  dirs,
}: {
  initial?: ExtensionStructure | null
  /** every folder in the branch: used to suggest the layout the repository already has, and to warn on mismatches */
  dirs?: string[]
  onDone: (s: ExtensionStructure, target: StructureSaveTarget) => void
  busy?: boolean
  doneLabel?: string
  /** shows a Cancel button after the done button */
  onCancel?: () => void
}) {
  // The layout this repository already uses, when it can be worked out from its folders
  const detected = useMemo(() => (dirs ? detectStructure(dirs) : null), [dirs])
  const presets: StructurePreset[] = useMemo(() => {
    if (!detected) return STRUCTURE_PRESETS
    const where = detected.projectsRoot ? `${detected.projectsRoot}/` : 'the top folder'
    return [
      {
        id: 'detected',
        title: 'Matches this repository',
        description: `Projects in ${where}, each with ${detected.folders.map((f) => f.path).join(', ')}.`,
        structure: detected,
      },
      ...STRUCTURE_PRESETS,
    ]
  }, [detected])
  const [preset, setPreset] = useState(initial ? 'custom' : presets[0].id)
  const start = initial ?? presets[0].structure
  const [name, setName] = useState(start.name)
  const [layout, setLayout] = useState(start.layout)
  const [root, setRoot] = useState(start.projectsRoot)
  const [rows, setRows] = useState<Row[]>(() => toRows(start))
  const [target, setTarget] = useState<StructureSaveTarget>('repo')

  const pick = (id: string) => {
    const p = presets.find((x) => x.id === id)!
    setPreset(id)
    setName(p.structure.name)
    setLayout(p.structure.layout)
    setRoot(p.structure.projectsRoot)
    setRows(toRows(p.structure))
  }

  const structure: ExtensionStructure = useMemo(
    () => ({
      version: 1,
      name: name.trim(),
      layout,
      projectsRoot: normalizeRepoPath(root),
      folders: rows.map((r, i) => ({
        id: folderIdFromLabel(r.label) || `folder-${i + 1}`,
        label: r.label.trim(),
        path: normalizeRepoPath(r.path),
        ...(r.hint ? { hint: r.hint } : {}),
      })),
    }),
    [name, layout, root, rows],
  )
  // ids must be unique even if two labels slugify the same
  const ids = structure.folders.map((f) => f.id)
  const error = validateStructure(structure) ?? (new Set(ids).size !== ids.length ? 'Two folders have the same name.' : null)
  // None of these folders exist in the repository: uploads would create brand-new folders
  const mismatch = Boolean(dirs && dirs.length > 0 && !error && structureMatches(structure, dirs) === 0)

  const update = (i: number, patch: Partial<Row>) =>
    setRows((rs) =>
      rs.map((r, j) => {
        if (j !== i) return r
        const next = { ...r, ...patch }
        if (patch.label !== undefined && r.autoPath) next.path = folderIdFromLabel(patch.label)
        return next
      }),
    )

  return (
    <div className="space-y-6">
      {/* Presets */}
      <div className={cn('grid gap-2.5 sm:grid-cols-2', presets.length > 3 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
        {presets.map((p) => (
          <button
            key={p.id}
            onClick={() => pick(p.id)}
            className={cn(
              'relative rounded-2xl border p-4 text-left transition-all',
              preset === p.id ? 'border-accent bg-accent-soft/50 shadow-[0_0_0_3px_rgb(var(--accent)/0.12)]' : 'border-border hover:border-border-strong',
            )}
          >
            {preset === p.id && (
              <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-fg">
                <Check className="h-3 w-3" />
              </span>
            )}
            <p className="flex items-center gap-1.5 pr-6 text-sm font-semibold">
              {p.id === 'detected' && <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />}
              {p.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{p.description}</p>
          </button>
        ))}
      </div>

      <div className="space-y-5">
        {/* Editor */}
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="st-name">
                Structure name
              </label>
              <input id="st-name" className="input h-10" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="st-root">
                {layout === 'projects' ? 'Projects live in folder' : 'Folders start in'}
              </label>
              <input
                id="st-root"
                className="input mono h-10"
                placeholder="(repository root)"
                value={root}
                onChange={(e) => setRoot(e.target.value)}
              />
            </div>
          </div>
          <div>
            <p className="label">This repository holds…</p>
            <Segmented
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'projects', label: 'Many projects (one folder each)' },
                { value: 'single', label: 'One project' },
              ]}
            />
          </div>

          <div>
            <p className="label">Folders in every project</p>
            <p className="-mt-1 mb-2 text-xs text-subtle">
              For a folder inside a folder, use a slash, e.g. <code className="mono">widgets/app</code>. Folders inside what you upload are
              always kept as they are.
            </p>
            <ul className="space-y-2">
              {rows.map((r, i) => {
                const st = folderStyle(structure.folders[i], i)
                return (
                  <li key={i} className="flex items-center gap-2 rounded-xl border border-border bg-surface p-2">
                    <GripVertical className="hidden h-4 w-4 shrink-0 text-subtle sm:block" />
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', st.tile)}>
                      <st.icon className="h-4 w-4" />
                    </span>
                    <input
                      className="input h-9 min-w-0 flex-1"
                      placeholder="Name, e.g. Extension widget"
                      value={r.label}
                      maxLength={60}
                      onChange={(e) => update(i, { label: e.target.value })}
                      aria-label="Folder name"
                    />
                    <input
                      className="input mono h-9 w-28 shrink-0 sm:w-36"
                      placeholder="e.g. widgets/app"
                      value={r.path}
                      onChange={(e) => update(i, { path: e.target.value, autoPath: false })}
                      aria-label="Folder path"
                    />
                    <button
                      onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                      disabled={rows.length === 1}
                      className="rounded-lg p-2 text-subtle hover:bg-deleted-soft hover:text-deleted disabled:opacity-30"
                      aria-label="Remove folder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                )
              })}
            </ul>
            <Button
              size="sm"
              variant="ghost"
              className="mt-2"
              icon={<Plus className="h-4 w-4" />}
              disabled={rows.length >= 12}
              onClick={() => setRows((rs) => [...rs, { id: '', label: '', path: '', autoPath: true }])}
            >
              Add folder
            </Button>
          </div>
        </div>

        {/* Preview */}
        <div>
          <p className="label flex items-center gap-1.5">
            <FolderTree className="h-3.5 w-3.5" /> Preview
          </p>
          <StructurePreview s={structure} />
        </div>

        {mismatch && (
          <div className="flex items-start gap-3 rounded-xl border border-warn/30 bg-warn-soft p-3.5 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-warn">These folders don’t exist in this repository</p>
              <p className="mt-0.5 text-muted">
                Uploads would go into new folders instead of updating the files you already have.
                {detected && preset !== 'detected' && ' This is how the repository is actually organised:'}
              </p>
              {detected && preset !== 'detected' && (
                <div className="mt-2.5 space-y-2.5">
                  <StructurePreview s={detected} />
                  <Button size="sm" variant="primary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => pick('detected')}>
                    Use the repository’s layout
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Where to keep it */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {(
          [
            ['repo', Users, 'Save it in the repository', `Recommended. Adds ${STRUCTURE_FILE} to your feature branch, so the whole team gets the same folders once it’s merged.`],
            ['local', HardDrive, 'Only on this browser', 'Nothing is added to the repository. Teammates won’t see it.'],
          ] as const
        ).map(([v, Icon, title, text]) => (
          <label
            key={v}
            className={cn(
              'flex cursor-pointer gap-3 rounded-2xl border p-4 transition-colors',
              target === v ? 'border-accent bg-accent-soft/40' : 'border-border hover:border-border-strong',
            )}
          >
            <input type="radio" name="st-target" className="mt-1 accent-[rgb(var(--accent))]" checked={target === v} onChange={() => setTarget(v)} />
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <Icon className="h-4 w-4 text-muted" /> {title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
            </div>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="lg" disabled={Boolean(error)} loading={busy} onClick={() => onDone(structure, target)}>
          {doneLabel}
        </Button>
        {onCancel && (
          <Button variant="secondary" size="lg" icon={<X className="h-4 w-4" />} onClick={onCancel}>
            Cancel
          </Button>
        )}
        {error && <p className="text-xs text-deleted">{error}</p>}
      </div>
    </div>
  )
}
