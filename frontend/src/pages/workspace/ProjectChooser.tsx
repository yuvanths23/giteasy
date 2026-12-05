import { useState } from 'react'
import { CheckCircle2, Folder, FolderPlus } from 'lucide-react'
import type { ExtensionStructure } from '@shared/types'
import { listProjects, projectSlug } from '@shared/structure'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'

/** Pick an existing project folder or name a new one. */
export function ProjectChooser({
  structure,
  dirs,
  value,
  onPick,
}: {
  structure: ExtensionStructure
  dirs: Iterable<string>
  value: string | null
  onPick: (project: string) => void
}) {
  const projects = listProjects(structure, dirs)
  const [selected, setSelected] = useState(value ?? '')
  const [newName, setNewName] = useState('')
  const slug = projectSlug(newName)
  const chosen = newName.trim() ? slug : selected

  return (
    <div className="space-y-4">
      {projects.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const on = !newName.trim() && selected === p
            return (
              <button
                key={p}
                onClick={() => {
                  setNewName('')
                  setSelected(p)
                }}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all',
                  on ? 'border-accent bg-accent-soft/50 shadow-[0_0_0_3px_rgb(var(--accent)/0.12)]' : 'border-border hover:border-border-strong',
                )}
              >
                <Folder className={cn('h-5 w-5 shrink-0', on ? 'text-accent' : 'text-subtle')} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p}</span>
                {on && <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />}
              </button>
            )
          })}
        </div>
      )}
      <div className={cn('rounded-xl border p-3.5', newName.trim() ? 'border-accent bg-accent-soft/30' : 'border-dashed border-border-strong')}>
        <label className="flex items-center gap-2 text-sm font-medium" htmlFor="pc-new">
          <FolderPlus className="h-4 w-4 text-accent" /> New project
        </label>
        <input
          id="pc-new"
          className="input mt-2 h-10"
          placeholder="e.g. Ticket Sync"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        {newName.trim() && (
          <p className="mt-1.5 text-xs text-muted">
            {slug ? (
              <>
                Folder: <code className="mono">{structure.projectsRoot ? `${structure.projectsRoot}/` : ''}{slug}/</code>
              </>
            ) : (
              'Use letters or numbers.'
            )}
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <Button variant="primary" disabled={!chosen} onClick={() => onPick(chosen)}>
          Use {chosen ? <code className="mono">{chosen}</code> : 'this project'}
        </Button>
      </div>
    </div>
  )
}
