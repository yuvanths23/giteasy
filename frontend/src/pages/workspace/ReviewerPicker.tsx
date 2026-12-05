import { useMemo, useState } from 'react'
import { Check, Search, Users, X } from 'lucide-react'
import { Avatar, Skeleton } from '@/components/ui'
import { usePeople } from '@/lib/queries'
import { cn } from '@/lib/utils'

/**
 * Choose reviewers from the people who have access to the repository
 * (its collaborators, read live from GitHub).
 */
export function ReviewerPicker({
  owner,
  repo,
  value,
  onChange,
  exclude = [],
  alreadyRequested = [],
}: {
  owner: string
  repo: string
  value: string[]
  onChange: (v: string[]) => void
  /** people who cannot review (e.g. the author) */
  exclude?: string[]
  alreadyRequested?: string[]
}) {
  const people = usePeople(owner, repo)
  const [q, setQ] = useState('')
  const candidates = useMemo(
    () =>
      (people.data ?? [])
        .filter((p) => !exclude.includes(p.login))
        .filter((p) => !q || `${p.login} ${p.name ?? ''}`.toLowerCase().includes(q.toLowerCase())),
    [people.data, exclude, q],
  )
  const toggle = (login: string) => onChange(value.includes(login) ? value.filter((l) => l !== login) : [...value, login])
  const byLogin = new Map((people.data ?? []).map((p) => [p.login, p]))

  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft py-0.5 pl-0.5 pr-2 text-xs font-medium text-accent">
              <Avatar src={byLogin.get(l)?.avatarUrl} name={l} size={20} />
              {byLogin.get(l)?.name ?? l}
              <button onClick={() => toggle(l)} aria-label={`Remove ${l}`} className="rounded-full hover:text-fg">
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="relative border-b border-border">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
          <input
            className="h-10 w-full bg-surface pl-9 pr-3 text-sm outline-none placeholder:text-subtle"
            placeholder="Search people…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search reviewers"
          />
        </div>
        <ul className="max-h-56 overflow-y-auto">
          {people.isLoading ? (
            <li className="space-y-2 p-3">
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
            </li>
          ) : people.isError ? (
            <li className="p-4 text-center text-xs text-muted">Could not load people: {(people.error as Error).message}</li>
          ) : candidates.length === 0 ? (
            <li className="flex flex-col items-center gap-1 p-5 text-center text-xs text-muted">
              <Users className="h-5 w-5 text-subtle" />
              {q ? `Nobody matches “${q}”.` : 'No other collaborators on this repository.'}
            </li>
          ) : (
            candidates.map((p) => {
              const on = value.includes(p.login)
              const requested = alreadyRequested.includes(p.login)
              return (
                <li key={p.login}>
                  <button
                    disabled={requested}
                    onClick={() => toggle(p.login)}
                    className={cn(
                      'flex w-full items-center gap-3 px-3 py-2 text-left transition-colors disabled:opacity-50',
                      on ? 'bg-accent-soft/60' : 'hover:bg-surface-2',
                    )}
                  >
                    <Avatar src={p.avatarUrl} name={p.login} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{p.name ?? p.login}</span>
                      <span className="block truncate text-xs text-muted">
                        @{p.login}
                        {p.role ? ` · ${p.role}` : ''}
                        {requested ? ' · already asked' : ''}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                        on ? 'border-accent bg-accent text-accent-fg' : 'border-border-strong',
                      )}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                </li>
              )
            })
          )}
        </ul>
      </div>
    </div>
  )
}
