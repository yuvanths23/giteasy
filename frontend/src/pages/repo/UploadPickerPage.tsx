import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, FilePen, Lock, Plus, Search, UploadCloud } from 'lucide-react'
import { Avatar, Button, EmptyState, Skeleton } from '@/components/ui'
import { useBranchOverview, useConfig, useMe } from '@/lib/queries'
import { StatusText, firstLine } from '@/lib/status'
import { cn, timeAgo } from '@/lib/utils'
import { featureHref, humanizeBranch } from '@/lib/links'

/** "Continue on a branch": pick an existing branch and upload into it. */
/** The two ways of changing an existing branch, kept clearly apart (like `git add` of new files vs. editing tracked ones). */
const MODES = {
  add: {
    icon: UploadCloud,
    tone: 'bg-accent-soft text-accent',
    task: 'Upload new files',
    title: 'Which branch should the new files go to?',
    help: 'Pick the branch you worked on before. Next you add your files to its folders. Any open review updates automatically.',
    go: 'Upload here',
  },
  update: {
    icon: FilePen,
    tone: 'bg-modified-soft text-modified',
    task: 'Update existing files',
    title: 'Which branch has the files you want to update?',
    help: 'Pick the branch. Next you open the folder that holds the files and replace them with your new versions. Git keeps every old version in the history, and any open review updates automatically.',
    go: 'Choose files',
  },
} as const

/**
 * Pick an existing branch, then either add new files to it ("upload") or
 * replace files it already has ("update").
 */
export function UploadPickerPage({ mode = 'add' }: { mode?: 'add' | 'update' }) {
  const update = mode === 'update'
  const text = MODES[mode]
  const { owner = '', repo = '' } = useParams()
  const me = useMe()
  const config = useConfig()
  const overview = useBranchOverview(owner, repo)
  const [q, setQ] = useState('')
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const login = me.data?.user.login

  const { writable, locked } = useMemo(() => {
    const all = (overview.data?.branches ?? []).filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()))
    const writable = all
      .filter((b) => !b.protected && !(b.pull?.merged ?? false))
      .sort((a, b) => {
        // mine first, then feature branches, then newest
        const score = (x: typeof a) => (x.lastCommit?.authorLogin === login ? 2 : 0) + (x.name.startsWith(prefix) ? 1 : 0)
        return score(b) - score(a) || (b.lastCommit?.date ?? '').localeCompare(a.lastCommit?.date ?? '')
      })
    return { writable, locked: all.filter((b) => b.protected) }
  }, [overview.data, q, login, prefix])

  return (
    <div className="w-full px-4 pb-16 pt-8 sm:px-8">
      <p className="flex items-center gap-2 text-sm font-medium text-muted">
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl', text.tone)}>
          <text.icon className="h-4 w-4" />
        </span>
        {text.task}
        <span className="text-subtle">· Step 1 of 2: choose the branch</span>
      </p>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{text.title}</h1>
      <p className="mt-2 max-w-3xl text-[15px] text-muted">{text.help}</p>
      <p className="mt-2 text-sm text-subtle">
        {update ? 'Adding brand-new files instead? ' : 'Changing files that are already on the branch? '}
        <Link to={`/repo/${owner}/${repo}/${update ? 'upload' : 'update'}`} className="font-medium text-accent hover:underline">
          {update ? 'Upload new files' : 'Update existing files'}
        </Link>
      </p>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
        <input className="input h-12 rounded-2xl pl-11 text-base" placeholder="Search branches…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="mt-5">
        {overview.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[72px] rounded-xl" />
            ))}
          </div>
        ) : overview.isError ? (
          <EmptyState title="Could not load branches" description={(overview.error as Error).message} />
        ) : writable.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong px-6 py-12 text-center">
            <p className="font-medium">{q ? `No branch matches “${q}”` : 'No branches to continue yet'}</p>
            <p className="mt-1 text-sm text-muted">Start a new feature to get a branch of your own.</p>
            <Link to={`/repo/${owner}/${repo}/new`} className="mt-4 inline-block">
              <Button variant="primary" icon={<Plus className="h-4 w-4" />}>
                Start a new feature
              </Button>
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {writable.map((b) => {
              const c = b.lastCommit
              const who = c ? (c.authorLogin === login ? 'You' : (c.authorLogin ?? c.authorName)) : null
              return (
                <li key={b.name}>
                  <Link
                    to={featureHref(owner, repo, b.name, { base: b.pull?.base, mode: update ? 'update' : null })}
                    className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-accent-soft/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                        <p className="font-semibold">{humanizeBranch(b.name, prefix)}</p>
                        <StatusText pull={b.pull} />
                      </div>
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted">
                        <code className="mono shrink-0 text-[11.5px]">{b.name}</code>
                        {c && (
                          <>
                            <span className="text-subtle">·</span>
                            <Avatar src={c.authorAvatar} name={who ?? '?'} size={16} />
                            <span className="truncate">
                              {who}, {timeAgo(c.date)}: “{firstLine(c.message)}”
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="hidden shrink-0 items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg opacity-0 transition group-hover:opacity-100 sm:flex">
                      {text.go} <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}

        {locked.length > 0 && (
          <div className="mt-6 rounded-2xl border border-border bg-surface-2/50 px-5 py-4 text-sm text-muted">
            <p className="flex items-center gap-2 font-medium text-fg">
              <Lock className="h-4 w-4" /> Protected: {locked.map((b) => b.name).join(', ')}
            </p>
            <p className="mt-1">
              These can’t be uploaded to directly. Changes reach them through a review, so{' '}
              <Link to={`/repo/${owner}/${repo}/new`} className="text-accent hover:underline">
                start a feature
              </Link>{' '}
              instead.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
