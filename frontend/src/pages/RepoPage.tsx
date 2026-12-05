import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ExternalLink, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, Plus } from 'lucide-react'
import type { FeatureSummary } from '@shared/types'
import { Avatar, Button, Callout, EmptyState, Segmented, Skeleton, Term } from '@/components/ui'
import { folderStyle } from '@/lib/folderStyle'
import { GLOSSARY } from '@/lib/glossary'
import { useBranches, useConfig, useFeatures, useMe, useRepoTree } from '@/lib/queries'
import { useStructure } from '@/lib/useStructure'
import { cn, timeAgo } from '@/lib/utils'
import { featureHref, humanizeBranch } from './HomePage'

function Status({ f }: { f: FeatureSummary }) {
  const p = f.pull
  const m = !p
    ? { icon: null, label: 'In progress', cls: 'text-muted' }
    : p.merged
      ? { icon: GitMerge, label: 'Merged', cls: 'text-[#8250df]' }
      : p.state === 'closed'
        ? { icon: GitPullRequestClosed, label: 'Closed', cls: 'text-deleted' }
        : p.draft
          ? { icon: GitPullRequestDraft, label: 'Draft review', cls: 'text-muted' }
          : { icon: GitPullRequest, label: 'In review', cls: 'text-added' }
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', m.cls)}>
      {m.icon && <m.icon className="h-3.5 w-3.5" />}
      {m.label}
      {p && <span className="font-normal text-subtle">#{p.number}</span>}
    </span>
  )
}

export function RepoPage() {
  const { owner = '', repo = '' } = useParams()
  const me = useMe()
  const config = useConfig()
  const branches = useBranches(owner, repo)
  const features = useFeatures(owner, repo)
  const [who, setWho] = useState<'mine' | 'all'>('mine')

  const meta = branches.data?.repo
  const names = new Set(branches.data?.branches.map((b) => b.name))
  const preferred = config.data?.defaultBaseBranch ?? 'release'
  const baseRef = branches.data ? (names.has(preferred) ? preferred : meta?.defaultBranch) : undefined
  const baseTree = useRepoTree(owner, repo, baseRef)
  const { structure, source } = useStructure(owner, repo, baseTree.data)

  const list = useMemo(() => (features.data ?? []).filter((f) => who === 'all' || f.mine), [features.data, who])
  const mineCount = features.data?.filter((f) => f.mine).length ?? 0
  const prefix = config.data?.branchPrefix ?? 'feature-'

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
      <Link to="/" className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" /> Repositories
      </Link>

      {branches.isError ? (
        <Callout tone="deleted" className="mt-6" title="Could not open this repository">
          {(branches.error as Error).message}
        </Callout>
      ) : (
        <>
          {/* Hero */}
          <section className="py-10 text-center">
            <p className="text-sm text-muted">{owner}</p>
            <h1 className="mt-1 text-4xl font-semibold tracking-tight">{repo}</h1>
            {meta?.description && <p className="mx-auto mt-2 max-w-xl text-[15px] text-muted">{meta.description}</p>}

            <div className="mt-7 flex flex-wrap justify-center gap-2">
              <Link to={`/repo/${owner}/${repo}/new`}>
                <Button variant="primary" size="lg" className="h-12 px-6 text-base shadow-pop" icon={<Plus className="h-5 w-5" />}>
                  Start a new feature
                </Button>
              </Link>
              {meta && meta.htmlUrl !== '#' && (
                <a href={meta.htmlUrl} target="_blank" rel="noreferrer">
                  <Button variant="ghost" size="lg" className="h-12" icon={<ExternalLink className="h-4 w-4" />}>
                    Open on GitHub
                  </Button>
                </a>
              )}
            </div>

            {/* Structure, in one line */}
            <div className="mt-6 flex min-h-[28px] flex-wrap items-center justify-center gap-1.5 text-xs text-muted">
              {baseTree.isLoading || !baseRef ? (
                <Skeleton className="h-6 w-64" />
              ) : structure ? (
                <>
                  <Term tip={GLOSSARY.structure}>Every project has</Term>
                  {structure.folders.map((f, i) => {
                    const st = folderStyle(f, i)
                    return (
                      <span key={f.id} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium', st.tile)}>
                        <st.icon className="h-3 w-3" /> {f.label}
                      </span>
                    )
                  })}
                  {source === 'local' && <span className="text-subtle">(this browser)</span>}
                </>
              ) : (
                <span>
                  No <Term tip={GLOSSARY.structure}>folder structure</Term> yet. You’ll choose one when you start a feature.
                </span>
              )}
            </div>
          </section>

          {/* Features */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">
                <Term tip={GLOSSARY.feature}>Features</Term>
              </h2>
              <Segmented
                value={who}
                onChange={setWho}
                options={[
                  { value: 'mine', label: `Mine${features.data ? ` · ${mineCount}` : ''}` },
                  { value: 'all', label: `Everyone${features.data ? ` · ${features.data.length}` : ''}` },
                ]}
              />
            </div>

            {features.isLoading ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 rounded-xl" />
                ))}
              </div>
            ) : features.isError ? (
              <EmptyState title="Could not load features" description={(features.error as Error).message} />
            ) : list.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border-strong px-6 py-12 text-center">
                <p className="font-medium">{who === 'mine' ? 'You have no features here yet' : 'No features yet'}</p>
                <p className="mt-1 text-sm text-muted">
                  Start one and you’ll get your own <code className="mono">{prefix}…</code> branch to work in, for as many days as you need.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
                {list.map((f) => (
                  <li key={f.branch}>
                    <Link to={featureHref(owner, repo, f.branch)} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-accent-soft/40">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <p className="truncate font-semibold">{humanizeBranch(f.branch, prefix)}</p>
                          <Status f={f} />
                        </div>
                        <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted">
                          <code className="mono truncate text-[11.5px]">{f.branch}</code>
                          {f.lastCommit && (
                            <>
                              <span className="text-subtle">·</span>
                              <Avatar src={f.lastCommit.authorAvatar} name={f.lastCommit.authorLogin ?? f.lastCommit.authorName} size={16} />
                              <span className="shrink-0">
                                {f.lastCommit.authorLogin === me.data?.user.login ? 'You' : (f.lastCommit.authorLogin ?? f.lastCommit.authorName)},{' '}
                                {timeAgo(f.lastCommit.date)}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-1 group-hover:text-accent" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
