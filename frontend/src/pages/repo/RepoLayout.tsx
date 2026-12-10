import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useParams, Link } from 'react-router-dom'
import { BookOpen, ChevronDown, FilePen, GitBranch, GitPullRequest, LayoutDashboard, LifeBuoy, Plus, UploadCloud, type LucideIcon } from 'lucide-react'
import { RepoRailSection } from '@/components/RepoRail'
import { RepoSwitcher } from '@/components/RepoSwitcher'
import { ApiError } from '@/lib/api'
import { forgetRepo, rememberRepo } from '@/lib/local'
import { useBranches, useConfig, useFeatures, usePulls } from '@/lib/queries'
import { featureStatus } from '@/lib/status'
import { cn } from '@/lib/utils'
import { featureHref, humanizeBranch } from '@/lib/links'
import { ShaAvatar } from '@/sha/ShaAvatar'
import { useSha } from '@/sha/ShaProvider'

interface Item {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
  badge?: number
}

function SideLink({ to, label, icon: Icon, end, badge, active }: Item & { active?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
          active || isActive ? 'bg-accent-soft font-medium text-accent' : 'text-muted hover:bg-surface-2 hover:text-fg',
        )
      }
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span className="flex-1 truncate">{label}</span>
      {badge ? <span className="rounded-full bg-added/15 px-1.5 text-[11px] font-semibold text-added">{badge}</span> : null}
    </NavLink>
  )
}

/** A rail section that opens and closes when its title is clicked; the choice is remembered. */
function Collapsible({ id, title, count, active, children }: { id: string; title: string; count?: number; active?: boolean; children: ReactNode }) {
  const key = `gewm.rail.${id}`
  const [open, setOpen] = useState(() => localStorage.getItem(key) === '1')
  const toggle = (v: boolean) => {
    setOpen(v)
    localStorage.setItem(key, v ? '1' : '0')
  }
  // Opening a page inside the section shows the section
  useEffect(() => {
    if (active) setOpen(true)
  }, [active])
  return (
    <div className="space-y-0.5">
      <button
        onClick={() => toggle(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle transition-colors hover:bg-surface-2 hover:text-fg"
      >
        <span className="flex-1 text-left">{title}</span>
        {count ? <span className="rounded-full bg-surface-2 px-1.5 text-[10px] normal-case tracking-normal text-muted">{count}</span> : null}
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', !open && '-rotate-90')} />
      </button>
      {open && <div className="animate-fade-in space-y-0.5">{children}</div>}
    </div>
  )
}

/**
 * Inside a repository: a project-management style workspace with a left menu
 * (overview, new feature, upload, branches & history, reviews, my features).
 */
export function RepoLayout() {
  const { owner = '', repo = '' } = useParams()
  const location = useLocation()
  const sha = useSha()
  const { dock } = sha
  useEffect(() => dock(), [dock])
  const config = useConfig()
  const branches = useBranches(owner, repo)
  const features = useFeatures(owner, repo)
  const pulls = usePulls(owner, repo)
  const base = `/repo/${owner}/${repo}`
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const openReviews = pulls.data?.filter((p) => p.state === 'open').length ?? 0
  const mine = (features.data ?? []).filter((f) => f.mine && featureStatus(f.pull).stage !== 'done').slice(0, 15)
  const inFeature = location.pathname.startsWith(`${base}/feature/`)
  const currentBranch = inFeature ? decodeURIComponent(location.pathname.slice(`${base}/feature/`.length)) : null
  // Arriving from "/" with no repository remembered yet: show the picker straight away
  const pickRepo = Boolean((location.state as { pickRepo?: boolean } | null)?.pickRepo)

  // "/" opens the repository used last; one that can't be opened any more is forgotten
  useEffect(() => {
    if (branches.data) rememberRepo(owner, repo)
    else if (branches.error instanceof ApiError && branches.error.status === 404) forgetRepo(owner, repo)
  }, [branches.data, branches.error, owner, repo])
  const inHelp = location.pathname === `${base}/guide` || location.pathname === `${base}/help`

  const main: Item[] = [
    { to: base, label: 'Overview', icon: LayoutDashboard, end: true },
    { to: `${base}/new`, label: 'Start a new feature', icon: Plus },
    { to: `${base}/upload`, label: 'Upload new files', icon: UploadCloud },
    { to: `${base}/update`, label: 'Update existing files', icon: FilePen },
  ]
  const track: Item[] = [
    { to: `${base}/branches`, label: 'Branches & history', icon: GitBranch },
    { to: `${base}/reviews`, label: 'Reviews', icon: GitPullRequest, badge: openReviews },
  ]
  const help: Item[] = [
    { to: `${base}/guide`, label: 'User guide', icon: BookOpen },
    { to: `${base}/help`, label: 'Help & questions', icon: LifeBuoy },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      {/* Left pane */}
      <aside className="app-rail hidden w-72 shrink-0 flex-col overflow-y-auto border-r border-border bg-surface/50 md:flex">
        <nav className="space-y-5 p-3">
          <div className="border-b border-border pb-4">
            <RepoRailSection owner={owner} repo={repo} autoOpen={pickRepo} />
          </div>
          <div className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">Work</p>
            {main.map((i) => (
              <SideLink key={i.to} {...i} />
            ))}
          </div>
          <div className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">Track</p>
            {track.map((i) => (
              <SideLink key={i.to} {...i} />
            ))}
          </div>
          <Collapsible id="mine" title="My features" count={mine.length} active={Boolean(currentBranch && mine.some((f) => f.branch === currentBranch))}>
            {features.isLoading ? (
              <p className="px-3 py-1 text-xs text-subtle">Loading…</p>
            ) : mine.length === 0 ? (
              <p className="px-3 py-1 text-xs text-subtle">None open yet.</p>
            ) : (
              mine.map((f) => {
                const st = featureStatus(f.pull)
                const on = currentBranch === f.branch
                return (
                  <Link
                    key={f.branch}
                    to={featureHref(owner, repo, f.branch)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] transition-colors',
                      on ? 'bg-surface-2 font-medium text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
                    )}
                    title={`${f.branch} · ${st.label}`}
                  >
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', st.dot)} />
                    <span className="truncate">{humanizeBranch(f.branch, prefix)}</span>
                  </Link>
                )
              })
            )}
          </Collapsible>
          <Collapsible id="help" title="Help" active={inHelp}>
            {help.map((i) => (
              <SideLink key={i.to} {...i} />
            ))}
          </Collapsible>
        </nav>

        {/* Riyu lives here on wide screens, always one click away */}
        <div className="sticky bottom-0 mt-auto border-t border-border bg-surface/90 p-3 backdrop-blur">
          <button
            onClick={() => sha.setOpen(true)}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
              sha.open ? 'border-accent/50 bg-accent-soft' : 'border-border bg-surface hover:border-accent/40 hover:bg-surface-2',
            )}
          >
            <ShaAvatar size={34} blink />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Ask Riyu</span>
              <span className="block truncate text-xs text-muted">Your guide, for any question</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile menu */}
      <div className="shrink-0 border-b border-border bg-surface/60 px-3 pt-3 md:hidden">
        <RepoSwitcher owner={owner} repo={repo} autoOpen={pickRepo} />
      </div>
      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface/60 px-3 py-2 md:hidden">
        {[...main, ...track, ...help].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn('flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px]', isActive ? 'bg-accent-soft font-medium text-accent' : 'text-muted')
            }
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
      </div>
    </div>
  )
}
