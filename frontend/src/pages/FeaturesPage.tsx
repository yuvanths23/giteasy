import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Plus, Search, X } from 'lucide-react'
import { Avatar, Button, Callout, EmptyState, Segmented, Skeleton } from '@/components/ui'
import { featureHref, humanizeBranch } from '@/lib/links'
import { useConfig, useFeatures, useMe } from '@/lib/queries'
import { BOARD_COLUMNS, byLatest, featureStatus, firstLine, type FeatureStage } from '@/lib/status'
import { cn, timeAgo } from '@/lib/utils'

const PAGE = 30

/** Every feature of a repository in one stage: the "View all" behind each board column. */
export function FeaturesPage() {
  const { owner = '', repo = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const features = useFeatures(owner, repo)
  const me = useMe()
  const config = useConfig()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)

  const stage: FeatureStage = (['progress', 'review', 'done'] as const).find((s) => s === params.get('stage')) ?? 'progress'
  const who: 'mine' | 'all' = params.get('who') === 'all' ? 'all' : 'mine'
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const login = me.data?.user.login

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next, { replace: true })
    setShown(PAGE)
  }

  const scoped = useMemo(() => (features.data ?? []).filter((f) => who === 'all' || f.mine), [features.data, who])
  const counts = useMemo(() => {
    const c: Record<FeatureStage, number> = { progress: 0, review: 0, done: 0 }
    for (const f of scoped) c[featureStatus(f.pull).stage]++
    return c
  }, [scoped])
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return scoped
      .filter((f) => featureStatus(f.pull).stage === stage)
      .filter(
        (f) =>
          !q ||
          f.branch.toLowerCase().includes(q) ||
          (f.pull?.title ?? '').toLowerCase().includes(q) ||
          (f.lastCommit?.message ?? '').toLowerCase().includes(q) ||
          (f.lastCommit?.authorLogin ?? '').toLowerCase().includes(q) ||
          (f.pull ? `#${f.pull.number}`.includes(q) : false),
      )
      .sort(byLatest)
  }, [scoped, stage, query])

  const column = BOARD_COLUMNS.find((c) => c.stage === stage)!

  return (
    <div className="w-full px-4 pb-16 pt-8 sm:px-8">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(`/repo/${owner}/${repo}`)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition hover:border-accent hover:text-accent"
          title="Back to the overview"
          aria-label="Back to the overview"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <p className="text-sm text-muted">
          <Link to={`/repo/${owner}/${repo}`} className="hover:text-accent">
            {repo}
          </Link>{' '}
          · Feature board
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight">
            <span className={cn('h-3 w-3 rounded-full', column.bar)} />
            {column.title}
          </h1>
          <p className="mt-1 text-[15px] text-muted">{column.hint}. Newest work first.</p>
        </div>
        <Segmented
          value={who}
          onChange={(v) => set('who', v)}
          options={[
            { value: 'mine', label: 'Mine' },
            { value: 'all', label: 'Everyone' },
          ]}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 overflow-x-auto" role="tablist">
          {BOARD_COLUMNS.map((c) => (
            <button
              key={c.stage}
              role="tab"
              aria-selected={stage === c.stage}
              onClick={() => set('stage', c.stage)}
              className={cn(
                'flex items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] transition-colors',
                stage === c.stage ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border bg-surface text-muted hover:text-fg',
              )}
            >
              <span className={cn('h-2 w-2 rounded-full', c.bar)} />
              {c.title}
              <span className="opacity-70">{features.data ? counts[c.stage] : '…'}</span>
            </button>
          ))}
        </div>
        <label className="flex h-9 w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm focus-within:border-accent sm:w-72">
          <Search className="h-4 w-4 shrink-0 text-subtle" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setShown(PAGE)
            }}
            placeholder="Search name, review # or person"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-subtle"
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search" className="text-subtle hover:text-fg">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      </div>

      <div className="card mt-4 overflow-hidden">
        {features.isLoading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 rounded-xl" />
            ))}
          </div>
        ) : features.isError ? (
          <Callout tone="deleted" title="Could not load features" className="m-4">
            {(features.error as Error).message}
          </Callout>
        ) : rows.length === 0 ? (
          <EmptyState
            title={query ? 'Nothing matches your search' : `No features ${column.title.toLowerCase()}`}
            description={who === 'mine' && !query ? 'Switch to Everyone to see your teammates’ work.' : undefined}
            action={
              stage === 'progress' && !query ? (
                <Link to={`/repo/${owner}/${repo}/new`}>
                  <Button variant="primary" icon={<Plus className="h-4 w-4" />}>
                    Start a new feature
                  </Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-surface-2/60 text-[11px] uppercase tracking-wider text-subtle">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Feature</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="hidden px-3 py-2.5 font-semibold lg:table-cell">Latest save</th>
                  <th className="px-3 py-2.5 font-semibold">By</th>
                  <th className="px-5 py-2.5 text-right font-semibold">When</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((f) => {
                  const st = featureStatus(f.pull)
                  const by = f.lastCommit ? (f.lastCommit.authorLogin === login ? 'You' : (f.lastCommit.authorLogin ?? f.lastCommit.authorName)) : null
                  const href = featureHref(owner, repo, f.branch, f.pull ? { base: f.pull.base } : undefined)
                  return (
                    <tr
                      key={f.branch}
                      onClick={() => navigate(href)}
                      className="cursor-pointer border-t border-border/70 align-top transition-colors hover:bg-surface-2/50"
                    >
                      <td className="px-5 py-3">
                        <Link to={href} className="font-semibold hover:text-accent" onClick={(e) => e.stopPropagation()}>
                          {humanizeBranch(f.branch, prefix)}
                        </Link>
                        <code className="mono mt-0.5 block text-[11px] text-subtle">{f.branch}</code>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', st.cls)}>
                          <st.icon className="h-3.5 w-3.5" /> {st.label}
                        </span>
                        {f.pull && (
                          <a
                            href={f.pull.htmlUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5 block text-[12px] text-subtle hover:text-accent"
                            title="Open this review (pull request) on GitHub"
                          >
                            Review #{f.pull.number}
                          </a>
                        )}
                      </td>
                      <td className="hidden max-w-[420px] px-3 py-3 text-muted lg:table-cell">
                        <span className="line-clamp-2">{f.lastCommit ? firstLine(f.lastCommit.message) : '—'}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {f.lastCommit && (
                          <span className="flex items-center gap-2">
                            <Avatar src={f.lastCommit.authorAvatar} name={by ?? '?'} size={22} />
                            {by}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right text-subtle">
                        {f.lastCommit ? (
                          <time dateTime={f.lastCommit.date} title={new Date(f.lastCommit.date).toLocaleString()}>
                            {timeAgo(f.lastCommit.date)}
                          </time>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {rows.length > shown && (
              <button
                onClick={() => setShown((n) => n + PAGE)}
                className="w-full border-t border-border py-3 text-[13px] font-medium text-accent hover:bg-surface-2"
              >
                Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
