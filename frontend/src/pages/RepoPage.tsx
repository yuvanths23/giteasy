import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, FilePen, GitBranch, Plus, UploadCloud } from 'lucide-react'
import type { FeatureSummary } from '@shared/types'
import { Avatar, Callout, Segmented, Skeleton, Term } from '@/components/ui'
import { folderStyle } from '@/lib/folderStyle'
import { GLOSSARY } from '@/lib/glossary'
import { useBranchOverview, useBranches, useConfig, useFeatures, useMe, useRepoTree } from '@/lib/queries'
import { BOARD_COLUMNS as COLUMNS, byLatest, featureStatus, firstLine } from '@/lib/status'
import { useStructure } from '@/lib/useStructure'
import { cn, timeAgo } from '@/lib/utils'
import { featureHref, humanizeBranch } from '@/lib/links'

/** Cards per column on the overview. The rest are on the full list. */
const BOARD_LIMIT = 5

function FeatureCard({ f, owner, repo, prefix, me }: { f: FeatureSummary; owner: string; repo: string; prefix: string; me?: string }) {
  const st = featureStatus(f.pull)
  const who = f.lastCommit ? (f.lastCommit.authorLogin === me ? 'You' : (f.lastCommit.authorLogin ?? f.lastCommit.authorName)) : null
  return (
    <Link
      to={featureHref(owner, repo, f.branch, f.pull ? { base: f.pull.base } : undefined)}
      className="group block rounded-xl border border-border bg-surface p-3.5 shadow-card transition hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-pop"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold leading-snug">{humanizeBranch(f.branch, prefix)}</p>
        {f.pull && (
          <span
            className={cn('shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium', st.cls)}
            title={`Review number ${f.pull.number} on GitHub (its pull request number)`}
          >
            Review #{f.pull.number}
          </span>
        )}
      </div>
      <code className="mono mt-0.5 block truncate text-[11px] text-subtle">{f.branch}</code>
      {f.lastCommit && (
        <>
          <p className="mt-2.5 line-clamp-2 text-[13px] text-muted">{firstLine(f.lastCommit.message)}</p>
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-subtle">
            <Avatar src={f.lastCommit.authorAvatar} name={who ?? '?'} size={18} />
            <span className="truncate">
              {who} · {timeAgo(f.lastCommit.date)}
            </span>
          </p>
        </>
      )}
    </Link>
  )
}

export function RepoPage() {
  const { owner = '', repo = '' } = useParams()
  const me = useMe()
  const config = useConfig()
  const branches = useBranches(owner, repo)
  const features = useFeatures(owner, repo)
  const overview = useBranchOverview(owner, repo)
  const [who, setWho] = useState<'mine' | 'all'>('mine')

  const meta = branches.data?.repo
  const names = new Set(branches.data?.branches.map((b) => b.name))
  const preferred = config.data?.defaultBaseBranch ?? 'release'
  const baseRef = branches.data ? (names.has(preferred) ? preferred : meta?.defaultBranch) : undefined
  const baseTree = useRepoTree(owner, repo, baseRef)
  const { structure, source } = useStructure(owner, repo, baseTree.data)
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const login = me.data?.user.login

  const list = useMemo(() => (features.data ?? []).filter((f) => who === 'all' || f.mine), [features.data, who])
  const mineCount = features.data?.filter((f) => f.mine).length ?? 0
  const columns = COLUMNS.map((c) => ({ ...c, items: list.filter((f) => featureStatus(f.pull).stage === c.stage).sort(byLatest) }))
  const recent = (overview.data?.branches ?? []).filter((b) => b.lastCommit).slice(0, 5)

  if (branches.isError) {
    return (
      <div className="p-6">
        <Callout tone="deleted" title="Could not open this repository">
          {(branches.error as Error).message}
        </Callout>
      </div>
    )
  }

  return (
    <div className="w-full px-4 pb-16 pt-8 sm:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{repo}</h1>
          {meta?.description && <p className="mt-1 text-[15px] text-muted">{meta.description}</p>}
          <div className="mt-3 flex min-h-[24px] flex-wrap items-center gap-1.5 text-xs text-muted">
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
        </div>
      </div>

      {/* What do you want to do? */}
      <section className="mt-8">
        <h2 className="text-lg font-semibold">What would you like to do?</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Link
            to={`/repo/${owner}/${repo}/new`}
            className="group flex items-center gap-3.5 rounded-xl bg-gradient-to-br from-[#059669] to-[#0f766e] px-4 py-3.5 text-white shadow-card transition hover:-translate-y-0.5"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/20">
              <Plus className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Start a new feature</span>
              <span className="block truncate text-[13px] text-white/80">A fresh branch of your own to work in</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 opacity-70 transition group-hover:translate-x-1" />
          </Link>
          <Link
            to={`/repo/${owner}/${repo}/upload`}
            className="group flex items-center gap-3.5 rounded-xl border border-border bg-surface px-4 py-3.5 shadow-card transition hover:-translate-y-0.5 hover:border-accent/50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <UploadCloud className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Upload new files</span>
              <span className="block truncate text-[13px] text-muted">Add files to a branch you already have</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-1 group-hover:text-accent" />
          </Link>
          <Link
            to={`/repo/${owner}/${repo}/update`}
            className="group flex items-center gap-3.5 rounded-xl border border-border bg-surface px-4 py-3.5 shadow-card transition hover:-translate-y-0.5 hover:border-modified/50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-modified-soft text-modified">
              <FilePen className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Update existing files</span>
              <span className="block truncate text-[13px] text-muted">Swap in newer versions of files</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:translate-x-1 group-hover:text-modified" />
          </Link>
        </div>
      </section>

      {/* Board */}
      <section className="mt-10">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            <Term tip={GLOSSARY.feature}>Feature board</Term>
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
        <div className="grid gap-4 md:grid-cols-3">
          {columns.map((c) => (
            <div key={c.stage} className="flex min-h-[180px] flex-col rounded-2xl bg-surface-2/60 p-3">
              <div className="mb-3 flex items-center gap-2 px-1">
                <span className={cn('h-2.5 w-2.5 rounded-full', c.bar)} />
                <p className="text-sm font-semibold">{c.title}</p>
                <span className="rounded-full bg-surface px-2 text-xs text-muted">{features.data ? c.items.length : '…'}</span>
                <span className="ml-auto hidden text-[11px] text-subtle lg:block">{c.hint}</span>
              </div>
              <div className="space-y-2.5">
                {features.isLoading ? (
                  <Skeleton className="h-24 rounded-xl" />
                ) : c.items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border-strong px-3 py-6 text-center text-xs text-subtle">
                    {c.stage === 'progress' ? (
                      <>
                        Nothing here.{' '}
                        <Link to={`/repo/${owner}/${repo}/new`} className="text-accent hover:underline">
                          Start a feature
                        </Link>
                      </>
                    ) : (
                      'Nothing here yet'
                    )}
                  </p>
                ) : (
                  c.items
                    .slice(0, BOARD_LIMIT)
                    .map((f) => <FeatureCard key={f.branch} f={f} owner={owner} repo={repo} prefix={prefix} me={login} />)
                )}
              </div>
              {c.items.length > BOARD_LIMIT && (
                <Link
                  to={`/repo/${owner}/${repo}/features?stage=${c.stage}&who=${who}`}
                  className="mt-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] font-medium text-accent transition hover:border-accent/50"
                >
                  View all {c.items.length} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Latest saves */}
      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Latest saves</h2>
          <Link to={`/repo/${owner}/${repo}/branches`} className="flex items-center gap-1 text-sm text-accent hover:underline">
            All branches & history <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {overview.isLoading ? (
          <Skeleton className="h-40 rounded-2xl" />
        ) : recent.length === 0 ? (
          <p className="text-sm text-muted">No saves yet.</p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {recent.map((b) => (
              <li key={b.name}>
                <Link
                  to={`/repo/${owner}/${repo}/branches/${encodeURIComponent(b.name)}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2/60"
                >
                  <Avatar src={b.lastCommit!.authorAvatar} name={b.lastCommit!.authorLogin ?? b.lastCommit!.authorName} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">
                      <span className="font-medium">{b.lastCommit!.authorLogin === login ? 'You' : (b.lastCommit!.authorLogin ?? b.lastCommit!.authorName)}</span>
                      <span className="text-muted"> saved “{firstLine(b.lastCommit!.message)}”</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-subtle">
                      <GitBranch className="h-3 w-3" />
                      <code className="mono truncate">{b.name}</code>
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-subtle">{timeAgo(b.lastCommit!.date)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
