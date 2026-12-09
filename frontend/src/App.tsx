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
import { HelpPage } from './pages/HelpPage'
import { UserGuidePage } from './pages/UserGuidePage'
import { RepoLayout } from './pages/repo/RepoLayout'
import { UploadPickerPage } from './pages/repo/UploadPickerPage'
import { BranchesPage } from './pages/repo/BranchesPage'
import { BranchHistoryPage } from './pages/repo/BranchHistoryPage'
import { ReviewsPage } from './pages/repo/ReviewsPage'
import { FeaturesPage } from './pages/FeaturesPage'
import { ShaProvider } from './sha/ShaProvider'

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
    <ShaProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/repo/:owner/:repo" element={<RepoLayout />}>
            <Route index element={<RepoPage />} />
            <Route path="new" element={<NewFeaturePage />} />
            <Route path="upload" element={<UploadPickerPage key="add" />} />
            <Route path="update" element={<UploadPickerPage mode="update" key="update" />} />
            <Route path="branches" element={<BranchesPage />} />
            <Route path="branches/:branch" element={<BranchHistoryPage />} />
            <Route path="reviews" element={<ReviewsPage />} />
            <Route path="features" element={<FeaturesPage />} />
            <Route path="feature/:branch" element={<FeaturePage />} />
            <Route path="guide" element={<UserGuidePage />} />
            <Route path="help" element={<HelpPage />} />
          </Route>
          <Route path="/activity" element={<ActivityPage />} />
          <Route path="/guide" element={<UserGuidePage />} />
          <Route path="/help" element={<HelpPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ShaProvider>
  )
}
