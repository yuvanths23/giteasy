import { Navigate, useLocation } from 'react-router-dom'
import { FolderGit2 } from 'lucide-react'
import { Callout, EmptyState, Spinner } from '@/components/ui'
import { recentRepos } from '@/lib/local'
import { repoHref } from '@/lib/links'
import { useRepos } from '@/lib/queries'

/**
 * There is no separate home screen: "/" opens the repository used last. The very
 * first time, it opens the most recently updated one with the repository picker
 * already open, so the user chooses where to work right in the left rail.
 */
export function HomePage() {
  const location = useLocation()
  const askToPick = Boolean((location.state as { pickRepo?: boolean } | null)?.pickRepo)
  const last = recentRepos()[0]
  const repos = useRepos('')

  if (last) {
    const [owner, repo] = last.split('/')
    return <Navigate to={repoHref(owner, repo)} replace state={askToPick ? { pickRepo: true } : undefined} />
  }
  if (repos.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center gap-3 text-sm text-muted">
        <Spinner className="h-5 w-5" /> Loading your repositories…
      </div>
    )
  }
  if (repos.isError) {
    return (
      <div className="mx-auto w-full max-w-xl p-6">
        <Callout tone="deleted" title="Could not load your repositories">
          {(repos.error as Error).message}
        </Callout>
      </div>
    )
  }
  const first = [...(repos.data ?? [])].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0]
  if (!first) {
    return (
      <EmptyState
        className="flex-1"
        icon={<FolderGit2 />}
        title="No repositories yet"
        description="Your GitHub account can’t see any repositories. Ask your team lead to add you to the team’s repository on GitHub, then refresh this page."
      />
    )
  }
  return <Navigate to={repoHref(first.owner, first.name)} replace state={{ pickRepo: true }} />
}
