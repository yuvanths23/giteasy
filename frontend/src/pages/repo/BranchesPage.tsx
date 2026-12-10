import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, GitBranch, ListFilter, Lock, Search, Star } from 'lucide-react'
import {
  Avatar,
  Badge,
  EmptyState,
  IconButton,
  PageHeader,
  PagerCompact,
  Popover,
  PopoverOption,
  SearchRow,
  Skeleton,
} from '@/components/ui'
import { isFeatureBranch } from '@shared/rules'
import { useBranchOverview, useConfig, useMe } from '@/lib/queries'
import { StatusText, firstLine } from '@/lib/status'
import { cn, timeAgo } from '@/lib/utils'

type Filter = 'all' | 'features' | 'protected'
type Density = 'comfortable' | 'compact'

const PAGE_SIZE = 10
const DENSITY_KEY = 'gewm.branches.density'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All branches' },
  { value: 'features', label: 'Feature branches' },
  { value: 'protected', label: 'Protected branches' },
]

const readDensity = (): Density => {
  try {
    return localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

/** Every branch with who saved last and when; click through to its history. */
export function BranchesPage() {
  const { owner = '', repo = '' } = useParams()
  const me = useMe()
  const config = useConfig()
  const overview = useBranchOverview(owner, repo)
  const [q, setQ] = useState('')
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [density, setDensityState] = useState<Density>(readDensity)
  const [page, setPage] = useState(1)
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const login = me.data?.user.login
  const compact = density === 'compact'

  const setDensity = (d: Density) => {
    setDensityState(d)
    try {
      localStorage.setItem(DENSITY_KEY, d)
    } catch {
      /* ignore */
    }
  }

  const rows = useMemo(
    () =>
      (overview.data?.branches ?? [])
        .filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()))
        .filter((b) => (filter === 'features' ? isFeatureBranch(b.name, prefix) : filter === 'protected' ? b.protected : true)),
    [overview.data, q, filter, prefix],
  )
  // Back to the first page whenever the list changes
  const [seen, setSeen] = useState(rows)
  if (seen !== rows) {
    setSeen(rows)
    setPage(1)
  }
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const filtered = filter !== 'all' || compact

  return (
    <div className="w-full px-4 pb-16 pt-8 sm:px-8">
      <PageHeader
        title="Branches & history"
        info="Every branch, who saved to it last and when. Click a branch to see its full timeline."
        actions={
          <>
            <PagerCompact page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} />
            <IconButton label="Search branches" active={searching || Boolean(q)} onClick={() => setSearching((s) => !s)}>
              <Search />
            </IconButton>
            <Popover
              button={({ open, toggle }) => (
                <IconButton label="Filter and view" active={open || filtered} onClick={toggle}>
                  <ListFilter />
                  {filtered && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />}
                </IconButton>
              )}
            >
              <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">Show</p>
              {FILTERS.map((f) => (
                <PopoverOption key={f.value} selected={filter === f.value} onClick={() => setFilter(f.value)}>
                  {f.label}
                </PopoverOption>
              ))}
              <div className="my-1.5 h-px bg-border" />
              <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">View</p>
              <PopoverOption selected={!compact} onClick={() => setDensity('comfortable')}>
                Comfortable
              </PopoverOption>
              <PopoverOption selected={compact} onClick={() => setDensity('compact')}>
                Compact
              </PopoverOption>
            </Popover>
          </>
        }
      />

      <div className="mt-6">
        {overview.isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : overview.isError ? (
          <EmptyState title="Could not load branches" description={(overview.error as Error).message} />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
            {(searching || q) && (
              <SearchRow value={q} onChange={setQ} onClose={() => setSearching(false)} placeholder="Search branches…" />
            )}
            <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_160px_24px] gap-4 border-b border-border bg-surface-2/50 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-subtle md:grid">
              <span>Branch</span>
              <span>Last save</span>
              <span>By</span>
              <span />
            </div>
            {rows.length === 0 ? (
              <EmptyState title="No branches found" description={q ? `Nothing matches “${q}”.` : 'This view is empty.'} />
            ) : (
              <ul className="divide-y divide-border">
                {pageRows.map((b) => {
                  const c = b.lastCommit
                  const who = c ? (c.authorLogin === login ? 'You' : (c.authorLogin ?? c.authorName)) : '—'
                  return (
                    <li key={b.name}>
                      <Link
                        to={`/repo/${owner}/${repo}/branches/${encodeURIComponent(b.name)}`}
                        className={cn(
                          'group grid gap-x-4 gap-y-1 px-5 transition-colors hover:bg-surface-2/60 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_160px_24px] md:items-center',
                          compact ? 'py-2' : 'py-3.5',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-2">
                            {b.protected ? <Lock className="h-4 w-4 shrink-0 text-warn" /> : <GitBranch className="h-4 w-4 shrink-0 text-subtle" />}
                            <code className="mono truncate text-[13px] font-medium">{b.name}</code>
                            {compact && b.pull && <StatusText pull={b.pull} className="shrink-0" />}
                          </p>
                          {!compact && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-6">
                              {b.isDefault && (
                                <Badge tone="accent">
                                  <Star className="h-3 w-3" /> default
                                </Badge>
                              )}
                              {b.protected && <Badge tone="warn">protected</Badge>}
                              {b.pull && <StatusText pull={b.pull} />}
                            </div>
                          )}
                        </div>
                        <p className={cn('truncate pl-6 text-sm md:pl-0', c ? 'text-muted' : 'text-subtle')}>{c ? firstLine(c.message) : 'No saves'}</p>
                        <div className="flex items-center gap-2 pl-6 text-xs text-muted md:pl-0">
                          {c && <Avatar src={c.authorAvatar} name={who} size={compact ? 18 : 22} />}
                          <span className={cn('min-w-0', compact && 'flex items-baseline gap-1.5')}>
                            <span className="block truncate font-medium text-fg">{who}</span>
                            {c && <span className="block truncate text-subtle">{timeAgo(c.date)}</span>}
                          </span>
                        </div>
                        <ChevronRight className="hidden h-4 w-4 text-subtle transition group-hover:translate-x-0.5 group-hover:text-accent md:block" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
        {overview.data?.truncated && <p className="mt-3 text-xs text-subtle">Showing the first 150 branches.</p>}
      </div>
    </div>
  )
}
