import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ChevronRight, Globe, Lock, Search, X } from 'lucide-react'
import { Badge, EmptyState, Skeleton, Spinner } from '@/components/ui'
import { forgetFeature, recentFeatures } from '@/lib/local'
import { useMe, useRepos } from '@/lib/queries'
import { timeAgo } from '@/lib/utils'

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export const featureHref = (owner: string, repo: string, branch: string, params?: Record<string, string | null | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v)
  const qs = q.toString()
  return `/repo/${owner}/${repo}/feature/${encodeURIComponent(branch)}${qs ? `?${qs}` : ''}`
}

/** "feature-ticket-sync-v2" -> "Ticket sync v2" */
export function humanizeBranch(branch: string, prefix = 'feature-'): string {
  const s = (branch.startsWith(prefix) ? branch.slice(prefix.length) : branch).replace(/[-_/]+/g, ' ').trim()
  return s ? s[0].toUpperCase() + s.slice(1) : branch
}

const JOURNEY = ['Choose a repository', 'Start a feature', 'Upload your folders', 'Ask for review']

export function HomePage() {
  const me = useMe()
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const repos = useRepos(dq)
  const [recent, setRecent] = useState(recentFeatures)
  const firstName = (me.data?.user.name ?? me.data?.user.login ?? '').split(' ')[0]
  const list = useMemo(() => repos.data ?? [], [repos.data])

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
      {/* Hero */}
      <section className="pb-8 pt-14 text-center sm:pt-20">
        <p className="text-sm font-medium text-accent">
          {greeting()}, {firstName}
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
          What are you{' '}
          <span className="bg-gradient-to-r from-accent via-[#9b5cf6] to-[#ec4899] bg-clip-text text-transparent">shipping</span> today?
        </h1>
        <ol className="mx-auto mt-6 flex max-w-xl flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted">
          {JOURNEY.map((s, i) => (
            <li key={s} className="flex items-center gap-2">
              <span className={i === 0 ? 'font-medium text-fg' : undefined}>
                <span className="mr-1 text-subtle">{i + 1}.</span>
                {s}
              </span>
              {i < JOURNEY.length - 1 && <ChevronRight className="h-3.5 w-3.5 text-subtle" />}
            </li>
          ))}
        </ol>

        <div className="relative mx-auto mt-9 max-w-xl">
          <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-subtle" />
          <input
            autoFocus
            className="h-14 w-full rounded-2xl border border-border bg-surface pl-14 pr-12 text-base shadow-pop outline-none transition placeholder:text-subtle focus:border-accent focus:ring-4 focus:ring-accent/15"
            placeholder="Find a repository…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search repositories"
          />
          {repos.isFetching && <Spinner className="absolute right-5 top-1/2 -translate-y-1/2" />}
        </div>
      </section>

      {/* Continue */}
      {recent.length > 0 && !q && (
        <section className="mb-10">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">Continue where you left off</h2>
          <div className="flex flex-wrap gap-2">
            {recent.slice(0, 4).map((r) => (
              <span key={`${r.owner}/${r.repo}/${r.branch}`} className="group inline-flex items-center rounded-full border border-border bg-surface shadow-card transition hover:border-accent/50">
                <Link
                  to={featureHref(r.owner, r.repo, r.branch, { project: r.project })}
                  className="flex items-center gap-2 py-1.5 pl-3.5 pr-1 text-sm"
                >
                  <span className="h-2 w-2 rounded-full bg-accent" />
                  <span className="font-medium">{humanizeBranch(r.branch)}</span>
                  <span className="text-xs text-subtle">{r.repo}</span>
                </Link>
                <button
                  onClick={() => {
                    forgetFeature(r.owner, r.repo, r.branch)
                    setRecent(recentFeatures())
                  }}
                  className="mr-1.5 rounded-full p-1 text-subtle opacity-0 transition hover:bg-surface-2 hover:text-fg group-hover:opacity-100"
                  aria-label="Remove from this list"
                  title="Remove from this list (the branch is not touched)"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Repositories */}
      <section>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">
          {q ? `Results for “${q}”` : 'Your repositories'}
        </h2>
        {repos.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : repos.isError ? (
          <EmptyState title="Could not load repositories" description={(repos.error as Error).message} />
        ) : list.length === 0 ? (
          <EmptyState title="No repositories found" description={dq ? `Nothing matches “${dq}”.` : 'Your account has no repositories you can access.'} />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {list.map((r) => (
              <li key={r.id}>
                <Link to={`/repo/${r.owner}/${r.name}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-accent-soft/40">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent to-[#9b5cf6] text-sm font-semibold uppercase text-white">
                    {r.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate">
                      <span className="text-muted">{r.owner} /</span>
                      <span className="font-semibold">{r.name}</span>
                      {r.private ? <Lock className="h-3.5 w-3.5 text-subtle" /> : <Globe className="h-3.5 w-3.5 text-subtle" />}
                      {!r.permissions.push && <Badge tone="warn">read-only</Badge>}
                    </p>
                    {r.description && <p className="mt-0.5 truncate text-sm text-muted">{r.description}</p>}
                  </div>
                  <span className="hidden shrink-0 text-xs text-subtle sm:block">{timeAgo(r.updatedAt)}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-1 group-hover:text-accent" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
