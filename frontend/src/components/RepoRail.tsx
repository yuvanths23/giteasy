import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, Globe, Lock, Search, Star, X } from 'lucide-react'
import type { Repo } from '@shared/types'
import { pinnedRepos, togglePinnedRepo } from '@/lib/local'
import { OPEN_REPO_PICKER, repoHref } from '@/lib/links'
import { useRepos } from '@/lib/queries'
import { cn } from '@/lib/utils'
import { RepoMark } from './RepoSwitcher'

const OPEN_KEY = 'gewm.rail.repos'
/** How many repositories show before "Show all". */
const LIMIT = 8

/**
 * "Repositories" section of the left rail. Open: every repository (pinned first,
 * then most recently updated), with a filter box when the list is long.
 * Closed: just the repository you are in, so you always know where you are.
 * Ctrl/⌘ K or openRepoPicker() opens it and puts the cursor in the filter box.
 */
export function RepoRailSection({ owner, repo, autoOpen = false }: { owner: string; repo: string; autoOpen?: boolean }) {
  const navigate = useNavigate()
  const repos = useRepos('')
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) !== '0')
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [pins, setPins] = useState(pinnedRepos)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const current = `${owner}/${repo}`.toLowerCase()

  const toggle = (v: boolean) => {
    setOpen(v)
    localStorage.setItem(OPEN_KEY, v ? '1' : '0')
    if (!v) {
      setQ('')
      setShowAll(false)
    }
  }
  const reveal = () => {
    toggle(true)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  // First visit: open the list so the user picks where to work
  useEffect(() => {
    if (autoOpen) reveal()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen])

  // Ctrl/⌘ K and Riyu's "choose a repository" open the list (only while the rail is on screen)
  useEffect(() => {
    const onScreen = () => Boolean(rootRef.current?.offsetParent)
    const show = () => onScreen() && reveal()
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && onScreen()) {
        e.preventDefault()
        reveal()
      }
    }
    window.addEventListener(OPEN_REPO_PICKER, show)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(OPEN_REPO_PICKER, show)
      window.removeEventListener('keydown', onKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const all = useMemo(() => {
    const sorted = [...(repos.data ?? [])].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    const isPinned = (r: Repo) => pins.includes(r.fullName.toLowerCase())
    return [...sorted.filter(isPinned), ...sorted.filter((r) => !isPinned(r))]
  }, [repos.data, pins])

  // The owner is only worth showing when the repositories come from more than one account
  const manyOwners = new Set(all.map((r) => r.owner)).size > 1
  const needle = q.trim().toLowerCase()
  const matches = needle ? all.filter((r) => r.fullName.toLowerCase().includes(needle) || r.description?.toLowerCase().includes(needle)) : all
  const currentRepo = all.find((r) => r.fullName.toLowerCase() === current)
  let shown = needle || showAll ? matches : matches.slice(0, LIMIT)
  // The repository you are in always stays visible
  if (!needle && currentRepo && !shown.includes(currentRepo)) shown = [...shown, currentRepo]

  const choose = (r: Repo) => {
    setQ('')
    if (r.fullName.toLowerCase() !== current) navigate(repoHref(r.owner, r.name))
  }

  const row = (r: Repo | null) => {
    const name = r?.name ?? repo
    const own = r?.owner ?? owner
    const isCurrent = `${own}/${name}`.toLowerCase() === current
    const pinned = r ? pins.includes(r.fullName.toLowerCase()) : false
    return (
      <div key={`${own}/${name}`} className="group relative">
        <Link
          to={repoHref(own, name)}
          onClick={(e) => {
            if (r) {
              e.preventDefault()
              choose(r)
            }
          }}
          title={`${own}/${name}`}
          aria-current={isCurrent ? 'page' : undefined}
          className={cn(
            'flex items-center gap-2.5 rounded-xl py-2 pl-2.5 pr-9 text-sm transition-colors',
            isCurrent ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg',
          )}
        >
          <RepoMark name={name} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 leading-snug [overflow-wrap:anywhere]">{name}</span>
            {manyOwners && (
              <span className={cn('flex items-center gap-1 text-[11px] font-normal', isCurrent ? 'text-accent/70' : 'text-subtle')}>
                <span className="truncate">{own}</span>
                {r && (r.private ? <Lock className="h-2.5 w-2.5 shrink-0" /> : <Globe className="h-2.5 w-2.5 shrink-0" />)}
              </span>
            )}
          </span>
        </Link>
        {r && (
          <button
            onClick={() => setPins(togglePinnedRepo(r.fullName))}
            className={cn(
              'absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 transition',
              pinned ? 'text-warn' : 'text-subtle opacity-0 hover:text-fg focus:opacity-100 group-hover:opacity-100',
            )}
            title={pinned ? 'Unpin' : 'Pin to the top'}
            aria-label={pinned ? `Unpin ${r.name}` : `Pin ${r.name}`}
            aria-pressed={pinned}
          >
            <Star className={cn('h-3.5 w-3.5', pinned && 'fill-current')} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div ref={rootRef} className="space-y-0.5">
      <button
        onClick={() => toggle(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
        title={open ? 'Hide the list' : 'Show all repositories (Ctrl K)'}
      >
        <span className="flex-1 text-left">Repositories</span>
        {repos.data ? (
          <span className="rounded-full bg-surface-2 px-1.5 text-[10px] normal-case tracking-normal text-muted">{repos.data.length}</span>
        ) : null}
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', !open && '-rotate-90')} />
      </button>

      {!open ? (
        row(currentRepo ?? null)
      ) : (
        <div className="animate-fade-in space-y-0.5">
          {all.length > 5 && (
            <div className="relative px-1 pb-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-[60%] text-subtle" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matches[0]) choose(matches[0])
                  if (e.key === 'Escape') setQ('')
                }}
                placeholder="Find a repository…"
                aria-label="Find a repository"
                className="h-8 w-full rounded-lg border border-border bg-surface pl-8 pr-7 text-[13px] outline-none transition placeholder:text-subtle focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              {q && (
                <button onClick={() => setQ('')} className="absolute right-2.5 top-1/2 -translate-y-[60%] text-subtle hover:text-fg" aria-label="Clear">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {repos.isLoading ? (
            <>
              {row(null)}
              <p className="px-3 py-1 text-xs text-subtle">Loading repositories…</p>
            </>
          ) : repos.isError ? (
            <p className="px-3 py-1 text-xs text-deleted">{(repos.error as Error).message}</p>
          ) : shown.length === 0 ? (
            <p className="px-3 py-1 text-xs text-subtle">{needle ? `Nothing matches “${q}”.` : 'No repositories.'}</p>
          ) : (
            shown.map((r) => row(r))
          )}

          {!needle && matches.length > LIMIT && (
            <button onClick={() => setShowAll((s) => !s)} className="w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium text-accent hover:bg-surface-2">
              {showAll ? 'Show fewer' : `Show all ${matches.length} repositories`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
