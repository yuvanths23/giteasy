import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useMatch } from 'react-router-dom'
import { Activity, BookOpen, ExternalLink, LayoutDashboard, LifeBuoy, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import type { User } from '@shared/types'
import { useLogout } from '@/lib/queries'
import { LOOKS, useTheme, type Look, type ThemePref } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { Avatar, Badge } from './ui'

/** The Git-easy logo: the dark-text version on light themes, the light-text version on dark ones. */
export function Logo({ className, size = 'md' }: { className?: string; size?: 'md' | 'lg' }) {
  const h = size === 'lg' ? 'h-10' : 'h-7'
  return (
    <span className={cn('flex items-center', className)}>
      <img src="/brand/logo-light.png" alt="Git-easy" className={cn(h, 'w-auto dark:hidden')} />
      <img src="/brand/logo-dark.png" alt="Git-easy" className={cn(h, 'hidden w-auto dark:block')} />
    </span>
  )
}

const nav = [
  { to: '/', label: 'Workspace', icon: LayoutDashboard, end: false },
  { to: '/activity', label: 'My activity', icon: Activity, end: true },
]

/** On small screens there is no left rail, so the guide and help sit in the top menu there. */
const mobileNav = [
  ...nav,
  { to: '/guide', label: 'User guide', icon: BookOpen, end: true },
  { to: '/help', label: 'Help', icon: LifeBuoy, end: true },
]

/** "Workspace" stays highlighted while inside a repository or feature. */
const isRepoArea = (path: string) => path === '/' || path.startsWith('/repo/')

function ThemeSwitch() {
  const { pref, setPref } = useTheme()
  const opts: { v: ThemePref; icon: typeof Sun; label: string }[] = [
    { v: 'light', icon: Sun, label: 'Light' },
    { v: 'system', icon: Monitor, label: 'System' },
    { v: 'dark', icon: Moon, label: 'Dark' },
  ]
  return (
    <div className="pressed flex rounded-lg border border-border bg-surface-2 p-0.5" role="radiogroup" aria-label="Theme">
      {opts.map(({ v, icon: Icon, label }) => (
        <button
          key={v}
          role="radio"
          aria-checked={pref === v}
          title={label}
          onClick={() => setPref(v)}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors',
            pref === v ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </button>
      ))}
    </div>
  )
}

const LOOK_LABELS: Record<Look, string> = { classic: 'Classic', flat: 'Flat', tonal: 'Tonal', glass: 'Glass', bold: 'Bold' }

/** Try-out switch for the visual style. Each look restyles the whole app through CSS variables. */
function LookSwitch() {
  const { look, setLook } = useTheme()
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-subtle">Look</p>
      <div className="grid grid-cols-5 gap-1" role="radiogroup" aria-label="Look">
        {LOOKS.map((l) => (
          <button
            key={l}
            role="radio"
            aria-checked={look === l}
            onClick={() => setLook(l)}
            className={cn(
              'rounded-md border px-1 py-1 text-[11px] font-medium transition-colors',
              look === l ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted hover:bg-surface-2 hover:text-fg',
            )}
          >
            {LOOK_LABELS[l]}
          </button>
        ))}
      </div>
    </div>
  )
}

function UserMenu({ user, provider }: { user: User; provider: 'github' | 'demo' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const logout = useLogout()

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-surface-2"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Avatar src={user.avatarUrl} name={user.login} size={28} />
        <span className="hidden text-sm font-medium sm:inline">{user.login}</span>
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 top-full z-40 mt-2 w-72 animate-scale-in p-1.5 shadow-pop">
          <div className="flex items-center gap-3 px-2.5 py-2">
            <Avatar src={user.avatarUrl} name={user.login} size={36} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name ?? user.login}</p>
              <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                @{user.login}
                <Badge tone={provider === 'demo' ? 'warn' : 'neutral'}>{provider === 'demo' ? 'Demo' : 'GitHub'}</Badge>
              </p>
            </div>
          </div>
          <div className="space-y-3 px-2.5 pb-2 pt-1">
            <ThemeSwitch />
            <LookSwitch />
          </div>
          <div className="my-1 h-px bg-border" />
          <Link
            role="menuitem"
            to="/guide"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg"
          >
            <BookOpen className="h-4 w-4" /> User guide
          </Link>
          <Link
            role="menuitem"
            to="/help"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg"
          >
            <LifeBuoy className="h-4 w-4" /> Help & questions
          </Link>
          <div className="my-1 h-px bg-border" />
          <button
            role="menuitem"
            onClick={() => logout.mutate()}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-deleted hover:bg-deleted-soft"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}

/** "Open on GitHub" for the repository you are in, shown next to your profile. */
function RepoOnGitHub({ provider }: { provider: 'github' | 'demo' }) {
  const m = useMatch('/repo/:owner/:repo/*')
  if (!m || provider === 'demo') return null
  const { owner = '', repo = '' } = m.params
  return (
    <a
      href={`https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg"
      title={`Open ${owner}/${repo} on GitHub`}
    >
      <ExternalLink className="h-4 w-4" />
      <span className="hidden lg:inline">Open on GitHub</span>
    </a>
  )
}

export function AppShell({ user, provider, children }: { user: User; provider: 'github' | 'demo'; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      {provider === 'demo' && (
        <div className="border-b border-warn/25 bg-warn-soft px-4 py-1.5 text-center text-xs text-warn">
          Demo mode: you are working with sample repositories that live in memory. Nothing is sent to GitHub.
        </div>
      )}
      <header className="app-header z-30 shrink-0 border-b border-border bg-surface/80 backdrop-blur-md">
        <div className="flex h-14 items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="Home">
            <Logo />
          </Link>
          <nav className="ml-auto hidden items-center gap-0.5 md:flex">
            {nav.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm transition-colors',
                    (to === '/' ? isRepoArea(window.location.pathname) : isActive)
                      ? 'bg-accent-soft font-medium text-accent'
                      : 'text-muted hover:text-fg',
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:ml-0 md:border-l md:border-border md:pl-3">
            <RepoOnGitHub provider={provider} />
            <UserMenu user={user} provider={provider} />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-border px-3 py-1.5 md:hidden">
          {mobileNav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px]',
                  isActive ? 'bg-surface-2 font-medium text-fg' : 'text-muted',
                )
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</main>
    </div>
  )
}
