import { useMemo, useState } from 'react'
import { ExternalLink, History } from 'lucide-react'
import type { ActivityAction } from '@shared/types'
import { ActivityIcon, activityLabel } from '@/components/activity'
import { BranchPill, Callout, EmptyState, Skeleton } from '@/components/ui'
import { useActivity, useMe } from '@/lib/queries'
import { cn, timeAgo } from '@/lib/utils'

const FILTERS: { label: string; actions: ActivityAction[] | null }[] = [
  { label: 'Everything', actions: null },
  { label: 'Saves', actions: ['commit.push'] },
  { label: 'Features', actions: ['branch.create', 'branch.delete'] },
  { label: 'Reviews', actions: ['pr.open', 'pr.merge', 'pr.close', 'pr.review', 'pr.reviewers'] },
]

function dayLabel(iso: string) {
  const d = new Date(iso)
  if (d.toDateString() === new Date().toDateString()) return 'Today'
  if (d.toDateString() === new Date(Date.now() - 86400000).toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
}

export function ActivityPage() {
  const me = useMe()
  const activity = useActivity()
  const [filter, setFilter] = useState(0)

  const groups = useMemo(() => {
    const actions = FILTERS[filter].actions
    const items = (activity.data ?? []).filter((a) => !actions || actions.includes(a.action))
    const map = new Map<string, typeof items>()
    for (const a of items) {
      const k = dayLabel(a.at)
      map.set(k, [...(map.get(k) ?? []), a])
    }
    return [...map.entries()]
  }, [activity.data, filter])

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">My activity</h1>
      <p className="mt-1.5 text-[15px] text-muted">
        Your recent Git work, read live from {me.data?.provider === 'demo' ? 'the demo repositories' : 'GitHub'}. This app
        doesn’t keep its own records.
      </p>

      <div className="mt-6 flex gap-1.5 overflow-x-auto pb-1">
        {FILTERS.map((f, i) => (
          <button
            key={f.label}
            onClick={() => setFilter(i)}
            className={cn(
              'whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13px] transition-colors',
              filter === i ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border bg-surface text-muted hover:text-fg',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {activity.isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-2xl" />
            ))}
          </div>
        ) : activity.isError ? (
          <Callout tone="deleted" title="Could not load activity">
            {(activity.error as Error).message}
          </Callout>
        ) : groups.length === 0 ? (
          <div className="card">
            <EmptyState icon={<History className="h-6 w-6" />} title="Nothing here yet" description="Start a feature and save some files. Your work shows up here." />
          </div>
        ) : (
          groups.map(([day, items]) => (
            <section key={day} className="mb-8">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-subtle">{day}</h2>
              <ol className="card divide-y divide-border">
                {items.map((a) => (
                  <li key={a.id} className="flex items-start gap-3 px-4 py-3.5">
                    <ActivityIcon action={a.action} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-medium">{activityLabel[a.action]}</span>
                        {a.repo && <span className="text-xs text-muted">{a.repo}</span>}
                        {a.branch && <BranchPill name={a.branch} />}
                      </div>
                      <p className="mt-0.5 break-words text-[13px] text-muted">{a.detail}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <time className="text-xs text-subtle" dateTime={a.at} title={new Date(a.at).toLocaleString()}>
                        {timeAgo(a.at)}
                      </time>
                      {a.url && (
                        <a href={a.url} target="_blank" rel="noreferrer" className="text-subtle hover:text-accent" aria-label="Open on GitHub">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
