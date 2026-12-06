import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, CloudUpload, FileSearch, FolderTree, MessageCircleHeart, Send, Sparkles } from 'lucide-react'
import { Logo } from '@/components/AppShell'
import { Button, Callout, Spinner } from '@/components/ui'
import { api } from '@/lib/api'
import { qk, useConfig, useMe } from '@/lib/queries'

const ERRORS: Record<string, string> = {
  access_denied: 'You cancelled the GitHub authorization.',
  invalid_state: 'The sign-in request expired or was tampered with. Please try again.',
  token_exchange_failed: 'GitHub did not issue an access token. Check the OAuth app configuration.',
  github_unreachable: 'Could not reach GitHub. Check your connection and try again.',
  github_not_configured: 'GitHub sign-in is not configured on this server yet.',
  session_expired: 'Your session expired. Please sign in again.',
  oauth_error: 'GitHub returned an error during sign-in.',
}

const GitHubMark = () => (
  <svg viewBox="0 0 16 16" className="h-[18px] w-[18px] fill-current" aria-hidden>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>
)

const features = [
  { icon: Sparkles, title: 'Start a feature in seconds', text: 'Pick the project and a name. Your feature branch is created the way your team expects.' },
  { icon: FolderTree, title: 'An upload box for every folder', text: 'Widget, docs, Deluge callback… choose the folder and it lands in the right place. Zips are unpacked.' },
  { icon: FileSearch, title: 'Check before you save', text: 'See exactly what is new, updated or removed, line by line.' },
  { icon: CloudUpload, title: 'Save to GitHub in one click', text: 'No commands to type and nothing to install.' },
  { icon: Send, title: 'Ask teammates to review', text: 'Pick reviewers from the repository’s collaborators and follow the review status.' },
  { icon: MessageCircleHeart, title: 'Sha guides you all the way', text: 'Stuck or unsure? Ask Sha, the built-in guide, in your own words.' },
]

export function LoginPage() {
  const me = useMe()
  const config = useConfig()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoError, setDemoError] = useState<string | null>(null)
  const errorKey = params.get('error')

  if (me.data) return <Navigate to="/" replace />

  const startDemo = async () => {
    setDemoLoading(true)
    setDemoError(null)
    try {
      await api('/auth/demo', { method: 'POST' })
      await qc.invalidateQueries({ queryKey: qk.me })
      navigate('/')
    } catch (e) {
      setDemoError((e as Error).message)
      setDemoLoading(false)
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-[1.1fr_1fr]">
      {/* Left: product story */}
      <section className="relative hidden overflow-hidden border-r border-border bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.5] dark:opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 10%, rgb(var(--accent) / 0.12), transparent 40%), radial-gradient(circle at 90% 80%, rgb(var(--added) / 0.08), transparent 40%)',
          }}
        />
        <Logo className="relative" size="lg" />
        <div className="relative max-w-lg">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Ship your extension,
            <br />
            <span className="bg-gradient-to-r from-accent to-[#9b5cf6] bg-clip-text text-transparent">not Git commands.</span>
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Choose a repository, start a feature, drop in your folders and send it for review, all in one simple
            guided screen that follows your team&apos;s branch rules.
          </p>
          <ul className="mt-10 space-y-5">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-accent">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="text-sm font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-subtle">No database: everything lives in Git. Reviews are never bypassed.</p>
      </section>

      {/* Right: sign in */}
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1.5 text-sm text-muted">Use your GitHub account. There’s no separate password to remember.</p>

          {errorKey && (
            <Callout tone="deleted" icon={<AlertCircle />} className="mt-6">
              {ERRORS[errorKey] ?? 'Sign-in failed. Please try again.'}
            </Callout>
          )}

          <div className="mt-8 space-y-3">
            {config.isLoading ? (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            ) : (
              <>
                <a
                  href={config.data?.githubConfigured ? '/api/auth/github/login' : undefined}
                  aria-disabled={!config.data?.githubConfigured}
                  className={
                    config.data?.githubConfigured
                      ? 'flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-[#1f2328] text-[15px] font-medium text-white shadow-sm transition hover:bg-[#32383f] active:scale-[.99] dark:bg-white dark:text-[#1f2328] dark:hover:bg-white/90'
                      : 'flex h-11 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-lg border border-border bg-surface-2 text-[15px] font-medium text-subtle'
                  }
                >
                  <GitHubMark />
                  Continue with GitHub
                </a>
                {!config.data?.githubConfigured && (
                  <div className="rounded-xl border border-warn/30 bg-warn-soft/40 p-4 text-xs leading-relaxed text-muted">
                    <p className="flex items-center gap-1.5 text-sm font-medium text-fg">
                      <AlertCircle className="h-4 w-4 text-warn" /> GitHub sign-in isn’t switched on yet
                    </p>
                    <p className="mt-1">The server owner needs to connect a GitHub OAuth App once:</p>
                    <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                      <li>
                        On GitHub: <span className="font-medium text-fg">Settings → Developer settings → OAuth Apps → New OAuth App</span>.
                      </li>
                      <li>
                        Callback URL:
                        <code className="mono mt-1 block break-all rounded bg-surface-2 px-1.5 py-1 text-[11px] text-fg">
                          {window.location.origin}/api/auth/github/callback
                        </code>
                      </li>
                      <li>
                        Put the Client ID and a new Client secret in <code className="mono">GITHUB_CLIENT_ID</code> and{' '}
                        <code className="mono">GITHUB_CLIENT_SECRET</code> (<code className="mono">backend/.env</code>, or the
                        host’s environment settings), then restart.
                      </li>
                    </ol>
                  </div>
                )}

                {config.data?.demoMode && (
                  <>
                    <div className="flex items-center gap-3 py-2 text-xs text-subtle">
                      <span className="h-px flex-1 bg-border" />
                      or
                      <span className="h-px flex-1 bg-border" />
                    </div>
                    <Button variant="secondary" size="lg" className="w-full" loading={demoLoading} onClick={startDemo}>
                      Try the demo workspace
                    </Button>
                    <p className="text-center text-xs text-subtle">Uses sample repositories in memory. Nothing is sent to GitHub.</p>
                    {demoError && <p className="text-center text-xs text-deleted">{demoError}</p>}
                  </>
                )}
              </>
            )}
          </div>

          <ul className="mt-10 space-y-2 border-t border-border pt-6 text-xs text-muted">
            {[
              'You sign in on GitHub itself. We never see or store your password.',
              'Your access is kept in an encrypted cookie that scripts can’t read, and it is revoked when you sign out.',
              'Every action runs with your own GitHub permissions.',
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0 text-added" />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
