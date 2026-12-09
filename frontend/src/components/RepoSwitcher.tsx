import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronsUpDown, Globe, Lock, Search, Star } from 'lucide-react'
import type { Repo } from '@shared/types'
import { pinnedRepos, recentRepos, togglePinnedRepo } from '@/lib/local'
import { OPEN_REPO_PICKER, repoHref } from '@/lib/links'
import { useRepos } from '@/lib/queries'
import { cn, timeAgo } from '@/lib/utils'
import { Badge, Spinner } from './ui'

/** Each repository gets its own colour, worked out from its name so it never changes. */
const MARK_COLORS = [
  'from-[#059669] to-[#0d9488]',
  'from-[#2563eb] to-[#0891b2]',
  'from-[#7c3aed] to-[#c026d3]',
  'from-[#ea580c] to-[#d97706]',
  'from-[#e11d48] to-[#db2777]',
  'from-[#0891b2] to-[#059669]',
  'from-[#4f46e5] to-[#7c3aed]',
]

export function RepoMark({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  let h = 0
  for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center bg-gradient-to-br font-semibold uppercase text-white shadow-sm',
        MARK_COLORS[h % MARK_COLORS.length],
        size === 'sm' ? 'h-7 w-7 rounded-lg text-xs' : 'h-10 w-10 rounded-xl text-base',
      )}
    >
      {name.slice(0, 1)}
    </span>
  )
}

interface Row {
  key: string
  repo: Repo
}

/**
 * The repository picker at the top of the left rail: search, pinned and recently
 * opened repositories, then all of them. Opens with Ctrl/⌘ K, or from anywhere
 * via openRepoPicker().
 */
export function RepoSwitcher({ owner, repo, autoOpen = false }: { owner: string; repo: string; autoOpen?: boolean }) {
  const navigate = useNavigate()
  const repos = useRepos('')
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [pins, setPins] = useState(pinnedRepos)
  const [pos, setPos] = useState<CSSProperties>({})
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const current = `${owner}/${repo}`.toLowerCase()
  const meta = repos.data?.find((r) => r.fullName.toLowerCase() === current)

  // The rail (desktop) and the top menu (phones) each have a picker; only the one on screen reacts.
  const visible = () => Boolean(triggerRef.current?.offsetParent)

  useEffect(() => {
    if (autoOpen && visible()) setOpen(true)
  }, [autoOpen])

  // Open from Riyu (or anywhere else), and with Ctrl/⌘ K
  useEffect(() => {
    const show = () => visible() && setOpen(true)
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && visible()) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener(OPEN_REPO_PICKER, show)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(OPEN_REPO_PICKER, show)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // The panel floats over the page, so the rail's scrolling never cuts it off
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect()
      if (!r || (r.width === 0 && r.height === 0)) return
      const width = Math.min(Math.max(r.width, 380), window.innerWidth - r.left - 12)
      setPos({ top: r.bottom + 6, left: r.left, width, maxHeight: Math.max(240, window.innerHeight - r.bottom - 24) })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open])

  useEffect(() => {
    if (!open) {
      setQ('')
      return
    }
    setPins(pinnedRepos())
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panelRef.current?.contains(t) && !triggerRef.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const sections = useMemo(() => {
    const all = [...(repos.data ?? [])].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    const byName = new Map(all.map((r) => [r.fullName.toLowerCase(), r]))
    const needle = q.trim().toLowerCase()
    if (needle) {
      const hits = all.filter((r) => r.fullName.toLowerCase().includes(needle) || r.description?.toLowerCase().includes(needle))
      return [{ title: `${hits.length} ${hits.length === 1 ? 'match' : 'matches'}`, rows: hits.map((r) => ({ key: `q:${r.id}`, repo: r })) }]
    }
    const pinned = pins.map((p) => byName.get(p)).filter((r): r is Repo => Boolean(r))
    const recent = recentRepos()
      .map((p) => byName.get(p.toLowerCase()))
      .filter((r): r is Repo => Boolean(r) && !pins.includes(r!.fullName.toLowerCase()))
      .slice(0, 4)
    return [
      { title: 'Pinned', rows: pinned.map((r) => ({ key: `p:${r.id}`, repo: r })) },
      { title: 'Recently opened', rows: recent.map((r) => ({ key: `r:${r.id}`, repo: r })) },
      { title: `All repositories · ${all.length}`, rows: all.map((r) => ({ key: `a:${r.id}`, repo: r })) },
    ].filter((s) => s.rows.length > 0)
  }, [repos.data, q, pins])
  const flat: Row[] = useMemo(() => sections.flatMap((s) => s.rows), [sections])

  useEffect(() => setActive(0), [q, open])
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const choose = (r: Repo) => {
    setOpen(false)
    if (r.fullName.toLowerCase() !== current) navigate(repoHref(r.owner, r.name))
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, flat.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && flat[active]) {
      e.preventDefault()
      choose(flat[active].repo)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (q) setQ('')
      else {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
  }

  let idx = -1
  return (
    <>
      <button
        ref={triggerRef}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'group flex w-full items-center gap-3 rounded-xl border bg-surface p-2.5 text-left shadow-card transition',
          open ? 'border-accent ring-2 ring-accent/20' : 'border-border hover:border-accent/50',
        )}
        title="Choose a repository (Ctrl K)"
      >
        <RepoMark name={repo} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-muted">{owner}</span>
          <span className="flex items-center gap-1 font-semibold leading-snug">
            <span className="truncate">{repo}</span>
            {meta?.private && <Lock className="h-3 w-3 shrink-0 text-subtle" />}
          </span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-subtle transition group-hover:text-fg" />
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            style={pos}
            className="card fixed z-50 flex animate-scale-in flex-col overflow-hidden shadow-pop"
            role="dialog"
            aria-label="Choose a repository"
          >
            <div className="relative border-b border-border">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Find a repository…"
                className="h-12 w-full bg-transparent pl-10 pr-10 text-sm outline-none placeholder:text-subtle"
                aria-label="Find a repository"
                role="combobox"
                aria-expanded="true"
                aria-controls="repo-switcher-list"
              />
              {repos.isFetching && <Spinner className="absolute right-3.5 top-1/2 -translate-y-1/2" />}
            </div>

            <div ref={listRef} id="repo-switcher-list" role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {repos.isLoading ? (
                <p className="px-3 py-6 text-center text-sm text-subtle">Loading your repositories…</p>
              ) : repos.isError ? (
                <p className="px-3 py-6 text-center text-sm text-deleted">{(repos.error as Error).message}</p>
              ) : flat.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-subtle">
                  {q ? `Nothing matches “${q}”.` : 'Your account has no repositories you can access.'}
                </p>
              ) : (
                sections.map((s) => (
                  <div key={s.title} className="pb-1">
                    <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">{s.title}</p>
                    {s.rows.map(({ key, repo: r }) => {
                      const i = ++idx
                      const isCurrent = r.fullName.toLowerCase() === current
                      const pinned = pins.includes(r.fullName.toLowerCase())
                      return (
                        <div
                          key={key}
                          data-idx={i}
                          role="option"
                          aria-selected={i === active}
                          onMouseMove={() => setActive(i)}
                          onClick={() => choose(r)}
                          className={cn(
                            'group flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2',
                            i === active ? 'bg-accent-soft/70' : '',
                          )}
                        >
                          <RepoMark name={r.name} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 truncate text-sm">
                              <span className={cn('truncate', isCurrent ? 'font-semibold text-accent' : 'font-medium')}>{r.name}</span>
                              {r.private ? <Lock className="h-3 w-3 shrink-0 text-subtle" /> : <Globe className="h-3 w-3 shrink-0 text-subtle" />}
                              {!r.permissions.push && <Badge tone="warn">read-only</Badge>}
                            </p>
                            <p className="truncate text-xs text-subtle">
                              {r.owner}
                              {r.updatedAt && ` · ${timeAgo(r.updatedAt)}`}
                            </p>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setPins(togglePinnedRepo(r.fullName))
                            }}
                            className={cn(
                              'rounded-md p-1 transition',
                              pinned ? 'text-warn' : 'text-subtle opacity-0 hover:text-fg group-hover:opacity-100',
                            )}
                            title={pinned ? 'Unpin' : 'Pin to the top of this list'}
                            aria-label={pinned ? `Unpin ${r.name}` : `Pin ${r.name}`}
                            aria-pressed={pinned}
                          >
                            <Star className={cn('h-3.5 w-3.5', pinned && 'fill-current')} />
                          </button>
                          {isCurrent && <Check className="h-4 w-4 shrink-0 text-accent" />}
                        </div>
                      )
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="hidden items-center gap-3 border-t border-border bg-surface-2/50 px-3 py-2 text-[11px] text-subtle sm:flex">
              <span>
                <kbd className="rounded border border-border bg-surface px-1 font-mono">↑</kbd>{' '}
                <kbd className="rounded border border-border bg-surface px-1 font-mono">↓</kbd> to move
              </span>
              <span>
                <kbd className="rounded border border-border bg-surface px-1 font-mono">Enter</kbd> to open
              </span>
              <span className="ml-auto">
                <kbd className="rounded border border-border bg-surface px-1 font-mono">Ctrl K</kbd> anywhere
              </span>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
