import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FilePen, Lock, Plus, Search, UploadCloud } from 'lucide-react'
import { Avatar, Button, EmptyState, IconButton, PageHeader, PagerCompact, SearchRow, Skeleton } from '@/components/ui'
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

const PAGE_SIZE = 10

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
  const [searching, setSearching] = useState(false)
  const [page, setPage] = useState(1)
  // Branches whose review was merged are finished work: hidden unless asked for
  const [showFinished, setShowFinished] = useState(false)
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const login = me.data?.user.login

  const { writable, locked, finished } = useMemo(() => {
    const all = (overview.data?.branches ?? []).filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()))
    const open = all.filter((b) => !b.protected)
    const finished = open.filter((b) => b.pull?.merged).length
    const writable = open
      .filter((b) => showFinished || !b.pull?.merged)
      // Newest work first
      .sort((a, b) => (b.lastCommit?.date ?? '').localeCompare(a.lastCommit?.date ?? ''))
    return { writable, locked: all.filter((b) => b.protected), finished }
  }, [overview.data, q, showFinished])
  const pageRows = writable.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="w-full px-4 pb-16 pt-8 sm:px-8">
      <PageHeader
        title={text.task}
        icon={
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', text.tone)}>
            <text.icon className="h-5 w-5" />
          </span>
        }
        info={
          <>
            <span className="block font-semibold">{text.title}</span>
            <span className="mt-1 block text-muted">{text.help}</span>
          </>
        }
        actions={
          <>
            <PagerCompact
              page={page}
              pageSize={PAGE_SIZE}
              total={writable.length}
              onPage={(p) => {
                setPage(p)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            />
            <IconButton label="Search branches" active={searching || Boolean(q)} onClick={() => setSearching((s) => !s)}>
              <Search />
            </IconButton>
          </>
        }
      />

      <div className="mt-6">
        {overview.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[72px] rounded-xl" />
            ))}
          </div>
        ) : overview.isError ? (
          <EmptyState title="Could not load branches" description={(overview.error as Error).message} />
        ) : writable.length === 0 && !q && !searching ? (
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
          <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
          {(searching || q) && (
            <SearchRow
              value={q}
              onChange={(v) => {
                setQ(v)
                setPage(1)
              }}
              onClose={() => setSearching(false)}
              placeholder="Search branches…"
            />
          )}
          {writable.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No branch matches “{q}”.</p>}
          <ul className="divide-y divide-border">
            {pageRows.map((b) => {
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
                    <span className="hidden h-9 shrink-0 items-center rounded-xl border border-accent/60 px-4 text-[13px] font-medium text-accent transition group-hover:border-accent group-hover:bg-accent-soft sm:flex">
                      {text.go}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          </div>
        )}

        {finished > 0 && (
          <p className="mt-4 text-[13px] text-muted">
            {showFinished
              ? `Showing ${finished} finished ${finished === 1 ? 'branch' : 'branches'} (review already merged). `
              : `${finished} finished ${finished === 1 ? 'branch is' : 'branches are'} hidden because ${finished === 1 ? 'its review was' : 'their reviews were'} already merged. `}
            <button
              className="font-medium text-accent hover:underline"
              onClick={() => {
                setShowFinished((v) => !v)
                setPage(1)
              }}
            >
              {showFinished ? 'Hide them' : 'Show them'}
            </button>
          </p>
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
