import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AccountNav } from './components/AccountNav'
import { AuthProvider } from './components/AuthProvider'
import { Layout } from './components/Layout'
import { RequireAuth } from './components/RequireAuth'
import { Loading } from './components/Status'
import HomePage from './pages/HomePage'

const SearchPage = lazy(() => import('./pages/SearchPage'))
const WorkerProfilePage = lazy(() => import('./pages/WorkerProfilePage'))
const BookingRequestPage = lazy(() => import('./pages/BookingRequestPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const ComplaintsPage = lazy(() => import('./pages/ComplaintsPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const LegalPage = lazy(() => import('./pages/LegalPage'))
const SignInPage = lazy(() => import('./pages/SignInPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout accountNav={<AccountNav />}>
          <Suspense fallback={<div className="container page"><Loading /></div>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/workers/:id" element={<WorkerProfilePage />} />
              <Route path="/book/:workerId" element={<BookingRequestPage />} />
              <Route
                path="/dashboard"
                element={
                  <RequireAuth>
                    <DashboardPage />
                  </RequireAuth>
                }
              />
              <Route path="/complaints" element={<ComplaintsPage />} />
              <Route
                path="/admin"
                element={
                  <RequireAuth roles={['admin']}>
                    <AdminPage />
                  </RequireAuth>
                }
              />
              <Route path="/privacy" element={<LegalPage kind="privacy" />} />
              <Route path="/terms" element={<LegalPage kind="terms" />} />
              <Route path="/signin" element={<SignInPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  )
}
