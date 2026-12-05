import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useMe } from './lib/queries'
import { AppShell } from './components/AppShell'
import { Spinner } from './components/ui'
import { LoginPage } from './pages/LoginPage'
import { HomePage } from './pages/HomePage'
import { RepoPage } from './pages/RepoPage'
import { NewFeaturePage } from './pages/NewFeaturePage'
import { FeaturePage } from './pages/workspace/WorkspacePage'
import { ActivityPage } from './pages/ActivityPage'
import { GuidePage } from './pages/GuidePage'

function RequireAuth() {
  const me = useMe()
  const location = useLocation()
  if (me.isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="h-6 w-6" />
      </div>
    )
  }
  if (!me.data) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return (
    <AppShell user={me.data.user} provider={me.data.provider}>
      <Outlet />
    </AppShell>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/repo/:owner/:repo" element={<RepoPage />} />
        <Route path="/repo/:owner/:repo/new" element={<NewFeaturePage />} />
        <Route path="/repo/:owner/:repo/feature/:branch" element={<FeaturePage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/guide" element={<GuidePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
