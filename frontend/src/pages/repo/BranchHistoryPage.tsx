import { useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, GitBranch, Lock, UploadCloud } from 'lucide-react'
import type { CommitSummary } from '@shared/types'
import { Avatar, Badge, Button, EmptyState, Skeleton } from '@/components/ui'
import { useBranchOverview, useCommits, useMe } from '@/lib/queries'
import { StatusText, firstLine } from '@/lib/status'
import { shortSha, timeAgo } from '@/lib/utils'
import { featureHref } from '../HomePage'

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date(today)
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
}

/** Timeline of every save on one branch. */
export function BranchHistoryPage() {
  const { owner = '', repo = '', branch = '' } = useParams()
  const me = useMe()
  const overview = useBranchOverview(owner, repo)
  const commits = useCommits(owner, repo, branch)
  const info = overview.data?.branches.find((b) => b.name === branch)
  const login = me.data?.user.login
  const repoUrl = overview.data?.repo.htmlUrl

  const groups = useMemo(() => {
    const out: { day: string; items: CommitSummary[] }[] = []
    for (const c of commits.data ?? []) {
      const day = dayLabel(c.date)
      if (out.at(-1)?.day === day) out.at(-1)!.items.push(c)
      else out.push({ day, items: [c] })
    }
    return out
  }, [commits.data])

  const last = commits.data?.[0]
  const authors = new Set(commits.data?.map((c) => c.authorLogin ?? c.authorName))

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-8">
      <Link to={`/repo/${owner}/${repo}/branches`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> All branches
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight">
            {info?.protected ? <Lock className="h-6 w-6 text-warn" /> : <GitBranch className="h-6 w-6 text-accent" />}
            <code className="mono truncate text-[22px]">{branch}</code>
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {info?.isDefault && <Badge tone="accent">default</Badge>}
            {info?.protected && <Badge tone="warn">protected: changes go through review</Badge>}
            {info?.pull && <StatusText pull={info.pull} />}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {info && !info.protected && (
            <Link to={featureHref(owner, repo, branch, info.pull ? { base: info.pull.base } : undefined)}>
              <Button variant="primary" icon={<UploadCloud className="h-4 w-4" />}>
                Upload to this branch
              </Button>
            </Link>
          )}
          {repoUrl && repoUrl !== '#' && (
            <a href={`${repoUrl}/commits/${encodeURIComponent(branch)}`} target="_blank" rel="noreferrer">
              <Button variant="ghost" icon={<ExternalLink className="h-4 w-4" />}>
                GitHub
              </Button>
            </a>
          )}
        </div>
      </div>

      {/* Summary */}
      {last && (
        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-gradient-to-br from-accent-soft/60 to-transparent p-5">
          <Avatar src={last.authorAvatar} name={last.authorLogin ?? last.authorName} size={44} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wider text-subtle">Last change</p>
            <p className="mt-0.5 truncate font-semibold">“{firstLine(last.message)}”</p>
            <p className="text-sm text-muted">
              by <span className="font-medium text-fg">{last.authorLogin === login ? 'you' : (last.authorLogin ?? last.authorName)}</span>,{' '}
              {timeAgo(last.date)}
            </p>
          </div>
          <div className="hidden shrink-0 text-right text-sm text-muted sm:block">
            <p>
              <span className="text-lg font-semibold text-fg">
                {commits.data!.length}
                {commits.data!.length >= 30 ? '+' : ''}
              </span>{' '}
              saves
            </p>
            <p>
              {authors.size} {authors.size === 1 ? 'person' : 'people'}
            </p>
          </div>
        </div>
      )}

      {/* Timeline */}
      <div className="mt-8">
        {commits.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : commits.isError ? (
          <EmptyState title="Could not load the history" description={(commits.error as Error).message} />
        ) : groups.length === 0 ? (
          <EmptyState title="No saves yet" description="This branch has no history." />
        ) : (
          groups.map((g) => (
            <section key={g.day} className="mb-6">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">{g.day}</h2>
              <ol className="relative ml-4 border-l-2 border-border">
                {g.items.map((c) => {
                  const who = c.authorLogin === login ? 'You' : (c.authorLogin ?? c.authorName)
                  const body = c.message.split('\n').slice(1).join('\n').trim()
                  return (
                    <li key={c.sha} className="relative pb-4 pl-7 last:pb-0">
                      <span className="absolute -left-[15px] top-1.5">
                        <Avatar src={c.authorAvatar} name={who} size={28} />
                      </span>
                      <div className="rounded-xl border border-border bg-surface px-4 py-3 shadow-card">
                        <div className="flex items-start justify-between gap-3">
                          <p className="font-medium leading-snug">{firstLine(c.message)}</p>
                          {c.htmlUrl && c.htmlUrl !== '#' ? (
                            <a href={c.htmlUrl} target="_blank" rel="noreferrer" className="mono shrink-0 text-xs text-subtle hover:text-accent" title="Open this save on GitHub">
                              {shortSha(c.sha)}
                            </a>
                          ) : (
                            <code className="mono shrink-0 text-xs text-subtle">{shortSha(c.sha)}</code>
                          )}
                        </div>
                        {body && <p className="mt-1 line-clamp-3 whitespace-pre-line text-[13px] text-muted">{body}</p>}
                        <p className="mt-1.5 text-xs text-muted">
                          <span className="font-medium text-fg">{who}</span> ·{' '}
                          {new Date(c.date).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })} · {timeAgo(c.date)}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))
        )}
        {(commits.data?.length ?? 0) >= 30 && repoUrl && repoUrl !== '#' && (
          <a href={`${repoUrl}/commits/${encodeURIComponent(branch)}`} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
            Older saves are on GitHub →
          </a>
        )}
      </div>
    </div>
  )
}
