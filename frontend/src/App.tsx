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
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminReports = lazy(() => import('./pages/admin/AdminReports'))
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews'))
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'))
const AdminBookings = lazy(() => import('./pages/admin/AdminBookings'))
const AdminActivity = lazy(() => import('./pages/admin/AdminActivity'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'))
const AdminWorkers = lazy(() => import('./pages/admin/AdminWorkers'))
const AdminSampleData = lazy(() => import('./pages/admin/AdminSampleData'))
const LegalPage = lazy(() => import('./pages/LegalPage'))
const HelpPage = lazy(() => import('./pages/HelpPage'))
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
              <Route
                path="/worker/requests"
                element={
                  <RequireAuth roles={['worker']}>
                    <DashboardPage />
                  </RequireAuth>
                }
              />
              <Route path="/complaints" element={<ComplaintsPage />} />
              <Route
                path="/admin"
                element={
                  <RequireAuth roles={['admin']}>
                    <AdminLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="moderation" element={<AdminReports />} />
                <Route path="reviews" element={<AdminReviews />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="bookings" element={<AdminBookings />} />
                <Route path="activity" element={<AdminActivity />} />
                <Route path="workers" element={<AdminWorkers />} />
                <Route path="categories" element={<AdminSettings />} />
                <Route path="sample-data" element={<AdminSampleData />} />
                {/* Older link: the page is now "Categories and areas". */}
                <Route path="settings" element={<AdminSettings />} />
              </Route>
              <Route path="/help" element={<HelpPage />} />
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
