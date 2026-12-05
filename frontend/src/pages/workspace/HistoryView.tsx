import { ArrowDown, ArrowUp, ExternalLink, GitCommitHorizontal, History } from 'lucide-react'
import type { CommitSummary } from '@shared/types'
import { Avatar, BranchPill, Callout, EmptyState, Skeleton } from '@/components/ui'
import { useHistory, type FeatureCtx } from '@/lib/queries'
import { shortSha, timeAgo } from '@/lib/utils'

function CommitRow({ c, highlight }: { c: CommitSummary; highlight?: boolean }) {
  const [subject, ...rest] = c.message.split('\n')
  const body = rest.join('\n').trim()
  const external = c.htmlUrl && c.htmlUrl !== '#'
  return (
    <li className="flex gap-3 px-4 py-3">
      <Avatar src={c.authorAvatar} name={c.authorLogin ?? c.authorName} size={28} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={c.message}>
          {subject}
        </p>
        {body && <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-xs text-muted">{body}</p>}
        <p className="mt-1 text-xs text-muted">
          <span className="font-medium text-fg/80">{c.authorLogin ?? c.authorName}</span> committed {timeAgo(c.date)}
        </p>
      </div>
      <a
        href={external ? c.htmlUrl : undefined}
        target="_blank"
        rel="noreferrer"
        className={
          'mono flex h-fit items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-[11px] ' +
          (highlight ? 'bg-accent-soft text-accent' : 'text-muted') +
          (external ? ' hover:border-accent hover:text-accent' : '')
        }
      >
        {shortSha(c.sha)}
        {external && <ExternalLink className="h-3 w-3" />}
      </a>
    </li>
  )
}

export function HistoryView({ feature }: { feature: FeatureCtx }) {
  const history = useHistory(feature)

  if (history.isLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-3 p-6">
        <Skeleton className="h-20" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (history.isError) {
    return <Callout tone="deleted" className="m-6">{(history.error as Error).message}</Callout>
  }

  const { comparison, recent } = history.data!
  const ahead = comparison?.commits ?? []

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
        {comparison && (
          <div className="card grid grid-cols-2 divide-x divide-border">
            <div className="p-4">
              <p className="flex items-center gap-1.5 text-2xl font-semibold tabular-nums">
                <ArrowUp className="h-5 w-5 text-added" /> {comparison.aheadBy}
              </p>
              <p className="mt-1 text-xs text-muted">
                commit{comparison.aheadBy === 1 ? '' : 's'} on <BranchPill name={feature.branch} /> not yet in{' '}
                <BranchPill name={feature.baseBranch} />
              </p>
            </div>
            <div className="p-4">
              <p className="flex items-center gap-1.5 text-2xl font-semibold tabular-nums">
                <ArrowDown className={comparison.behindBy ? 'h-5 w-5 text-warn' : 'h-5 w-5 text-subtle'} /> {comparison.behindBy}
              </p>
              <p className="mt-1 text-xs text-muted">
                new commit{comparison.behindBy === 1 ? '' : 's'} on <BranchPill name={feature.baseBranch} /> since you branched
              </p>
            </div>
          </div>
        )}
        {comparison && comparison.behindBy > 0 && (
          <Callout tone="warn" title={`${feature.baseBranch} has moved on`}>
            Others have merged work into {feature.baseBranch}. That&apos;s normal — your Pull Request will show whether it
            can still merge cleanly.
          </Callout>
        )}

        <section>
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <GitCommitHorizontal className="h-4 w-4 text-muted" /> Saves in this feature
          </h2>
          {ahead.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<History className="h-6 w-6" />}
                title="No commits yet"
                description="Every time you save to GitHub, it appears here."
              />
            </div>
          ) : (
            <ol className="card divide-y divide-border">
              {ahead.map((c, i) => (
                <CommitRow key={c.sha} c={c} highlight={i === 0} />
              ))}
            </ol>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">Recent history on the branch</h2>
          <ol className="card divide-y divide-border">
            {recent.slice(0, 15).map((c) => (
              <CommitRow key={c.sha} c={c} />
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
