import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { BranchPill, EmptyState, Segmented, Skeleton, Term } from '@/components/ui'
import { GLOSSARY } from '@/lib/glossary'
import { useBranches, useMe, usePulls } from '@/lib/queries'
import { featureStatus } from '@/lib/status'
import { cn, timeAgo } from '@/lib/utils'
import { featureHref } from '../HomePage'

/** Every review (pull request) in the repository and where it stands. */
export function ReviewsPage() {
  const { owner = '', repo = '' } = useParams()
  const me = useMe()
  const pulls = usePulls(owner, repo)
  const branches = useBranches(owner, repo)
  const [view, setView] = useState<'open' | 'closed'>('open')
  const [mineOnly, setMineOnly] = useState(false)
  const login = me.data?.user.login
  const existing = new Set(branches.data?.branches.map((b) => b.name))

  const list = useMemo(
    () =>
      (pulls.data ?? [])
        .filter((p) => (view === 'open' ? p.state === 'open' : p.state === 'closed'))
        .filter((p) => !mineOnly || p.author === login),
    [pulls.data, view, mineOnly, login],
  )
  const openCount = pulls.data?.filter((p) => p.state === 'open').length ?? 0

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-16 pt-8 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight">Reviews</h1>
      <p className="mt-2 text-[15px] text-muted">
        Work waiting for a teammate’s check (<Term tip={GLOSSARY.review}>pull requests</Term>), and what was finished recently.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'open', label: `Waiting${pulls.data ? ` · ${openCount}` : ''}` },
            { value: 'closed', label: 'Finished' },
          ]}
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input type="checkbox" className="accent-[rgb(var(--accent))]" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} />
          Only mine
        </label>
      </div>

      <div className="mt-4">
        {pulls.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
        ) : pulls.isError ? (
          <EmptyState title="Could not load reviews" description={(pulls.error as Error).message} />
        ) : list.length === 0 ? (
          <EmptyState
            title={view === 'open' ? 'Nothing is waiting for review 🎉' : 'No finished reviews yet'}
            description={view === 'open' ? 'When someone asks for a review, it shows up here.' : undefined}
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {list.map((p) => {
              const st = featureStatus(p)
              const inApp = existing.has(p.head)
              const inner = (
                <>
                  <span className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2', st.cls)}>
                    <st.icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">
                      {p.title} <span className="font-normal text-subtle">#{p.number}</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      <span className={cn('font-medium', st.cls)}>{st.label}</span>
                      <span className="text-subtle">·</span>
                      <BranchPill name={p.head} />
                      <ArrowRight className="h-3 w-3 text-subtle" />
                      <BranchPill name={p.base} />
                      <span className="text-subtle">·</span>
                      <span>
                        by <span className="font-medium text-fg">{p.author === login ? 'you' : p.author}</span>, updated {timeAgo(p.updatedAt)}
                      </span>
                    </div>
                  </div>
                  {inApp ? (
                    <ArrowRight className="mt-2 h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-1 group-hover:text-accent" />
                  ) : (
                    <ExternalLink className="mt-2 h-4 w-4 shrink-0 text-subtle" />
                  )}
                </>
              )
              const cls = 'group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-surface-2/60'
              return (
                <li key={p.number}>
                  {inApp ? (
                    <Link to={featureHref(owner, repo, p.head, { base: p.base, tab: 'pr' })} className={cls}>
                      {inner}
                    </Link>
                  ) : (
                    <a href={p.htmlUrl} target="_blank" rel="noreferrer" className={cls}>
                      {inner}
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
