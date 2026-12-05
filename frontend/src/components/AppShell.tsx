import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Activity, FolderGit2, LifeBuoy, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import type { User } from '@shared/types'
import { useLogout } from '@/lib/queries'
import { useTheme, type ThemePref } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { Avatar, Badge } from './ui'

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-[#9b5cf6] text-white shadow-sm">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <circle cx="10" cy="9" r="2.6" />
          <circle cx="10" cy="23" r="2.6" />
          <circle cx="22" cy="12" r="2.6" />
          <path d="M10 11.6v8.8M22 14.6c0 4-4 5-9.6 6.4" />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-tight">
        Extension<span className="text-accent"> Flow</span>
      </span>
    </span>
  )
}

const nav = [
  { to: '/', label: 'Repositories', icon: FolderGit2, end: false },
  { to: '/activity', label: 'My activity', icon: Activity, end: true },
  { to: '/guide', label: 'Help', icon: LifeBuoy, end: true },
]

/** "Repositories" stays highlighted while inside a repository or feature. */
const isRepoArea = (path: string) => path === '/' || path.startsWith('/repo/')

function ThemeSwitch() {
  const { pref, setPref } = useTheme()
  const opts: { v: ThemePref; icon: typeof Sun; label: string }[] = [
    { v: 'light', icon: Sun, label: 'Light' },
    { v: 'system', icon: Monitor, label: 'System' },
    { v: 'dark', icon: Moon, label: 'Dark' },
  ]
  return (
    <div className="flex rounded-lg border border-border bg-surface-2 p-0.5" role="radiogroup" aria-label="Theme">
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
        <div role="menu" className="card absolute right-0 top-full z-40 mt-2 w-64 animate-scale-in p-1.5 shadow-pop">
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
          <div className="px-2.5 pb-2 pt-1">
            <ThemeSwitch />
          </div>
          <div className="my-1 h-px bg-border" />
          <button
            role="menuitem"
            onClick={() => logout.mutate()}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-muted hover:bg-surface-2 hover:text-fg"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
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
      <header className="z-30 shrink-0 border-b border-border bg-surface/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="Home">
            <Logo />
          </Link>
          <nav className="ml-2 hidden items-center gap-0.5 md:flex">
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
          <div className="ml-auto flex items-center gap-2">
            <UserMenu user={user} provider={provider} />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-border px-3 py-1.5 md:hidden">
          {nav.map(({ to, label, icon: Icon, end }) => (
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
